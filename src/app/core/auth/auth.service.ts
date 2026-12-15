import { Injectable, computed, signal } from '@angular/core';
import {
  GoogleAuthProvider, RecaptchaVerifier, createUserWithEmailAndPassword, getAuth, onAuthStateChanged,
  signInAnonymously, signInWithEmailAndPassword, signInWithPhoneNumber, signInWithPopup, signOut, updateProfile,
  type ConfirmationResult, type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firebaseApp, firestore } from '../database/firebase.config';
import {
  buildUserDbRecord, hasRolePermission, normalizePhoneE164,
  type AppUserProfile, type AppUserRole, type AuthProviderKind, type PermissionAction,
} from '../../models/auth.models';

const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'inventory_manager', 'operator', 'viewer', 'restricted']);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = getAuth(firebaseApp);
  private unsubscribeAuth: (() => void) | null = null;
  private recaptchaVerifier: RecaptchaVerifier | null = null;
  private phoneConfirmation: ConfirmationResult | null = null;
  private pendingDisplayName = '';

  readonly user = signal<AppUserProfile | null>(null); readonly loading = signal<boolean>(true);
  readonly error = signal<string | null>(null); readonly phoneStep = signal<'input' | 'otp'>('input');
  readonly pendingPhone = signal<string>('');
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly role = computed<AppUserRole>(() => this.user()?.role ?? 'restricted');

  init(onAuthenticated?: () => void, onSignedOut?: () => void): void {
    if (this.unsubscribeAuth) return;
    this.unsubscribeAuth = onAuthStateChanged(this.auth, async (fbUser) => {
      if (!fbUser) {
        if (!this.user()?.isGuest) {
          this.user.set(null);
          onSignedOut?.();
        }
        this.loading.set(false);
        return;
      }
      const profile = await this.syncAndResolveUser(fbUser);
      this.user.set(profile);
      this.loading.set(false);
      onAuthenticated?.();
    });
  }

  async signIn(email: string, password: string): Promise<boolean> {
    this.error.set(null);
    if (!email.trim() || !password) { this.error.set('E-posta ve şifre zorunludur.'); return false; }
    try {
      await signInWithEmailAndPassword(this.auth, email.trim(), password);
      return true;
    } catch {
      this.error.set('Giriş başarısız. E-posta veya şifrenizi kontrol edin.');
      return false;
    }
  }

  async signUpWithEmail(email: string, password: string, displayName: string): Promise<boolean> {
    this.error.set(null);
    if (!email.trim() || password.length < 6) { this.error.set('Geçerli bir e-posta ve en az 6 karakterli şifre girin.'); return false; }
    try {
      this.pendingDisplayName = displayName.trim();
      const cred = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
      if (this.pendingDisplayName) await updateProfile(cred.user, { displayName: this.pendingDisplayName }).catch(() => undefined);
      await this.syncAndResolveUser(cred.user, 'password', this.pendingDisplayName);
      return true;
    } catch {
      this.error.set('Hesap oluşturulamadı. Bu e-posta zaten kayıtlı olabilir.');
      return false;
    }
  }

  async signInWithGoogle(displayNameHint?: string): Promise<boolean> {
    this.error.set(null);
    try {
      this.pendingDisplayName = displayNameHint?.trim() ?? '';
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(this.auth, provider);
      await this.syncAndResolveUser(cred.user, 'google', this.pendingDisplayName || undefined);
      return true;
    } catch {
      this.error.set('Google ile giriş iptal edildi veya tamamlanamadı.');
      return false;
    }
  }

  async sendPhoneOtp(rawPhone: string, recaptchaContainerId: string, displayNameHint?: string): Promise<boolean> {
    this.error.set(null);
    const e164 = normalizePhoneE164(rawPhone);
    if (!e164) { this.error.set('Geçerli bir telefon numarası girin (örn: 05XX XXX XX XX).'); return false; }
    try {
      this.pendingDisplayName = displayNameHint?.trim() ?? '';
      this.clearRecaptcha();
      this.recaptchaVerifier = new RecaptchaVerifier(this.auth, recaptchaContainerId, { size: 'invisible' });
      this.phoneConfirmation = await signInWithPhoneNumber(this.auth, e164, this.recaptchaVerifier);
      this.pendingPhone.set(e164);
      this.phoneStep.set('otp');
      return true;
    } catch {
      this.clearRecaptcha();
      this.error.set('SMS doğrulama kodu gönderilemedi. Telefon girişinin Firebase Console üzerinde aktif olduğundan emin olun.');
      return false;
    }
  }

  async verifyPhoneOtp(code: string): Promise<boolean> {
    this.error.set(null);
    if (!this.phoneConfirmation || code.trim().length < 6) { this.error.set('6 haneli SMS doğrulama kodunu girin.'); return false; }
    try {
      const cred = await this.phoneConfirmation.confirm(code.trim());
      if (this.pendingDisplayName) await updateProfile(cred.user, { displayName: this.pendingDisplayName }).catch(() => undefined);
      await this.syncAndResolveUser(cred.user, 'phone', this.pendingDisplayName || undefined);
      this.resetPhoneFlow();
      return true;
    } catch {
      this.error.set('Doğrulama kodu geçersiz veya süresi dolmuş.');
      return false;
    }
  }

  async signInAsGuest(): Promise<boolean> {
    this.error.set(null);
    try {
      const cred = await signInAnonymously(this.auth);
      const guest = buildUserDbRecord({ uid: cred.user.uid, provider: 'guest', role: 'viewer' });
      this.user.set(guest);
      return true;
    } catch {
      // Fallback read-only local guest session if anonymous auth is disabled in Firebase Console
      this.user.set(buildUserDbRecord({ uid: `guest-${Date.now()}`, provider: 'guest', role: 'viewer' }));
      return true;
    }
  }

  resetPhoneFlow(): void {
    this.phoneStep.set('input');
    this.pendingPhone.set('');
    this.phoneConfirmation = null;
    this.clearRecaptcha();
  }

  async logout(): Promise<void> {
    this.resetPhoneFlow();
    await signOut(this.auth).catch(() => undefined);
    this.user.set(null);
  }

  can(action: PermissionAction): boolean {
    const u = this.user();
    return u ? hasRolePermission(u.role, action, u.assignedPermissions) : false;
  }

  destroy(): void {
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.clearRecaptcha();
  }

  private clearRecaptcha(): void {
    try { this.recaptchaVerifier?.clear(); } catch { /* ignore */ }
    this.recaptchaVerifier = null;
  }

  private detectProvider(fbUser: User, explicit?: AuthProviderKind): AuthProviderKind {
    if (explicit) return explicit;
    if (fbUser.isAnonymous) return 'guest';
    const pid = fbUser.providerData[0]?.providerId;
    if (pid === 'google.com') return 'google';
    if (pid === 'phone') return 'phone';
    return 'password';
  }

  private async syncAndResolveUser(fbUser: User, explicitProvider?: AuthProviderKind, nameHint?: string): Promise<AppUserProfile> {
    const provider = this.detectProvider(fbUser, explicitProvider);
    let role: AppUserRole = 'viewer';
    let assignedPermissions: string[] | undefined;
    let existingCreatedAt: string | undefined;

    try {
      const token = await fbUser.getIdTokenResult();
      const claimRole = String(token.claims['role'] ?? '');
      if (VALID_ROLES.has(claimRole)) role = claimRole as AppUserRole;
      const userRef = doc(firestore, 'users', fbUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data();
        const docRole = String(d['role'] ?? '');
        if (!VALID_ROLES.has(claimRole) && VALID_ROLES.has(docRole)) role = docRole as AppUserRole;
        if (Array.isArray(d['permissions'])) assignedPermissions = d['permissions'];
        if (typeof d['createdAt'] === 'string') existingCreatedAt = d['createdAt'];
      }
      const record = buildUserDbRecord({
        uid: fbUser.uid, email: fbUser.email, phoneNumber: fbUser.phoneNumber,
        displayName: nameHint || fbUser.displayName, photoURL: fbUser.photoURL,
        provider, role, existingCreatedAt,
      });
      if (provider !== 'guest') {
        await setDoc(userRef, record, { merge: true }).catch(() => undefined);
      }
      return { ...record, assignedPermissions };
    } catch {
      return buildUserDbRecord({ uid: fbUser.uid, email: fbUser.email, phoneNumber: fbUser.phoneNumber, displayName: nameHint || fbUser.displayName, provider, role });
    }
  }
}
