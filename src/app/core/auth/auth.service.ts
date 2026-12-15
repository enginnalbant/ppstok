import { Injectable, computed, signal } from '@angular/core';
import {
  GoogleAuthProvider, RecaptchaVerifier, createUserWithEmailAndPassword, getAuth, getRedirectResult,
  onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signInWithPhoneNumber,
  signInWithPopup, signInWithRedirect, signOut, updateProfile, type ConfirmationResult, type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firebaseApp, firestore } from '../database/firebase.config';
import {
  buildUserDbRecord, hasRolePermission, normalizePhoneE164,
  type AppUserProfile, type AppUserRole, type AuthProviderKind, type PermissionAction,
} from '../../models/auth.models';
import { authenticateWithFirestoreDb, loadPersistedSession, mapFirebaseAuthError, phoneToAccountEmail, savePersistedSession } from './auth-db.utils';

const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'inventory_manager', 'operator', 'viewer', 'restricted']);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = getAuth(firebaseApp);
  private unsubscribeAuth: (() => void) | null = null;
  private recaptchaVerifier: RecaptchaVerifier | null = null;
  private phoneConfirmation: ConfirmationResult | null = null;
  private onAuthCb?: () => void;
  private onSignOutCb?: () => void;
  private pendingDisplayName = '';

  readonly user = signal<AppUserProfile | null>(null); readonly loading = signal<boolean>(true);
  readonly error = signal<string | null>(null); readonly phoneStep = signal<'input' | 'otp'>('input');
  readonly pendingPhone = signal<string>('');
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly role = computed<AppUserRole>(() => this.user()?.role ?? 'restricted');

  init(onAuthenticated?: () => void, onSignedOut?: () => void): void {
    if (this.unsubscribeAuth) return;
    this.onAuthCb = onAuthenticated; this.onSignOutCb = onSignedOut;
    void getRedirectResult(this.auth).then(async (res) => {
      if (res?.user) this.activateSession(await this.syncAndResolveUser(res.user, 'google'));
    }).catch((err) => this.error.set(mapFirebaseAuthError(err, 'google')));

    this.unsubscribeAuth = onAuthStateChanged(this.auth, async (fbUser) => {
      if (fbUser) {
        this.activateSession(await this.syncAndResolveUser(fbUser));
        return;
      }
      const persisted = loadPersistedSession();
      if (persisted) { this.activateSession(persisted); return; }
      this.user.set(null); this.loading.set(false); onSignedOut?.();
    });
  }

  async signIn(email: string, password: string): Promise<boolean> {
    this.error.set(null);
    if (!email.trim() || !password) { this.error.set('E-posta ve şifre zorunludur.'); return false; }
    try {
      const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
      this.activateSession(await this.syncAndResolveUser(cred.user, 'password'));
      return true;
    } catch (err) {
      return this.tryFirestoreAccountFallback(email.trim().toLowerCase(), password, 'login', 'password', '', err, 'email');
    }
  }

  async signUpWithEmail(email: string, password: string, displayName: string): Promise<boolean> {
    this.error.set(null);
    if (!email.trim() || password.length < 6) { this.error.set('Geçerli bir e-posta ve en az 6 karakterli şifre girin.'); return false; }
    try {
      this.pendingDisplayName = displayName.trim();
      const cred = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
      if (this.pendingDisplayName) await updateProfile(cred.user, { displayName: this.pendingDisplayName }).catch(() => undefined);
      this.activateSession(await this.syncAndResolveUser(cred.user, 'password', this.pendingDisplayName));
      return true;
    } catch (err) {
      return this.tryFirestoreAccountFallback(email.trim().toLowerCase(), password, 'signup', 'password', displayName.trim(), err, 'email');
    }
  }

  async signInWithGoogle(displayNameHint?: string): Promise<boolean> {
    this.error.set(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    this.pendingDisplayName = displayNameHint?.trim() ?? '';
    try {
      const cred = await signInWithPopup(this.auth, provider);
      this.activateSession(await this.syncAndResolveUser(cred.user, 'google', this.pendingDisplayName || undefined));
      return true;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? '';
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(this.auth, provider).catch((e) => this.error.set(mapFirebaseAuthError(e, 'google')));
        return false;
      }
      this.error.set(mapFirebaseAuthError(err, 'google'));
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
      this.pendingPhone.set(e164); this.phoneStep.set('otp');
      return true;
    } catch (err) {
      this.clearRecaptcha();
      this.error.set(mapFirebaseAuthError(err, 'phone'));
      return false;
    }
  }

  async verifyPhoneOtp(code: string): Promise<boolean> {
    this.error.set(null);
    if (!this.phoneConfirmation || code.trim().length < 6) { this.error.set('6 haneli SMS doğrulama kodunu girin.'); return false; }
    try {
      const cred = await this.phoneConfirmation.confirm(code.trim());
      if (this.pendingDisplayName) await updateProfile(cred.user, { displayName: this.pendingDisplayName }).catch(() => undefined);
      this.activateSession(await this.syncAndResolveUser(cred.user, 'phone', this.pendingDisplayName || undefined));
      this.resetPhoneFlow();
      return true;
    } catch (err) { this.error.set(mapFirebaseAuthError(err, 'phone')); return false; }
  }

  /** Smart Phone + Password auth (works seamlessly even without Firebase SMS/Blaze plan). */
  async signInOrUpWithPhonePassword(rawPhone: string, password: string, mode: 'login' | 'signup', displayName = ''): Promise<boolean> {
    this.error.set(null);
    const e164 = normalizePhoneE164(rawPhone);
    const syntheticEmail = phoneToAccountEmail(rawPhone);
    if (!e164 || !syntheticEmail) { this.error.set('Geçerli bir telefon numarası girin (örn: 05XX XXX XX XX).'); return false; }
    if (password.length < 6) { this.error.set('Şifre en az 6 karakter olmalıdır.'); return false; }
    try {
      const cred = mode === 'signup'
        ? await createUserWithEmailAndPassword(this.auth, syntheticEmail, password)
        : await signInWithEmailAndPassword(this.auth, syntheticEmail, password);
      this.activateSession(await this.syncAndResolveUser(cred.user, 'phone', displayName.trim() || e164, e164));
      return true;
    } catch (err) {
      return this.tryFirestoreAccountFallback(e164, password, mode, 'phone', displayName.trim() || e164, err, 'phone');
    }
  }

  async signInAsGuest(): Promise<boolean> {
    this.error.set(null);
    try {
      const cred = await signInAnonymously(this.auth);
      this.activateSession(buildUserDbRecord({ uid: cred.user.uid, provider: 'guest', role: 'viewer' }));
    } catch {
      this.activateSession(buildUserDbRecord({ uid: `guest-${Date.now()}`, provider: 'guest', role: 'viewer' }));
    }
    return true;
  }

  resetPhoneFlow(): void { this.phoneStep.set('input'); this.pendingPhone.set(''); this.phoneConfirmation = null; this.clearRecaptcha(); }

  async logout(): Promise<void> {
    this.resetPhoneFlow(); savePersistedSession(null);
    await signOut(this.auth).catch(() => undefined);
    this.user.set(null); this.onSignOutCb?.();
  }

  can(action: PermissionAction): boolean { const u = this.user(); return u ? hasRolePermission(u.role, action, u.assignedPermissions) : false; }
  destroy(): void { this.unsubscribeAuth?.(); this.unsubscribeAuth = null; this.clearRecaptcha(); }

  private activateSession(profile: AppUserProfile): void {
    this.user.set(profile); this.loading.set(false); savePersistedSession(profile); this.onAuthCb?.();
  }

  private clearRecaptcha(): void { try { this.recaptchaVerifier?.clear(); } catch { /* ignore */ } this.recaptchaVerifier = null; }

  private async tryFirestoreAccountFallback(
    identifier: string, password: string, mode: 'login' | 'signup', provider: AuthProviderKind,
    displayName: string, origErr: unknown, ctx: 'phone' | 'email'
  ): Promise<boolean> {
    const code = (origErr as { code?: string } | null)?.code ?? '';
    if (code !== 'auth/operation-not-allowed' && code !== 'auth/configuration-not-found') {
      this.error.set(mapFirebaseAuthError(origErr, ctx)); return false;
    }
    try {
      const res = await authenticateWithFirestoreDb(firestore, identifier, password, mode, provider, displayName);
      if (!res.ok) { this.error.set(res.error); return false; }
      this.activateSession(res.profile); return true;
    } catch { this.error.set(mapFirebaseAuthError(origErr, ctx)); return false; }
  }

  private async syncAndResolveUser(fbUser: User, explicitProvider?: AuthProviderKind, nameHint?: string, phoneHint?: string): Promise<AppUserProfile> {
    const pid = fbUser.providerData[0]?.providerId;
    const provider: AuthProviderKind = explicitProvider ?? (fbUser.isAnonymous ? 'guest' : pid === 'google.com' ? 'google' : pid === 'phone' ? 'phone' : 'password');
    let role: AppUserRole = 'viewer'; let assignedPermissions: string[] | undefined; let existingCreatedAt: string | undefined;
    try {
      const token = await fbUser.getIdTokenResult();
      const claimRole = String(token.claims['role'] ?? '');
      if (VALID_ROLES.has(claimRole)) role = claimRole as AppUserRole;
      const userRef = doc(firestore, 'users', fbUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data();
        if (!VALID_ROLES.has(claimRole) && VALID_ROLES.has(String(d['role'] ?? ''))) role = d['role'] as AppUserRole;
        if (Array.isArray(d['permissions'])) assignedPermissions = d['permissions'];
        if (typeof d['createdAt'] === 'string') existingCreatedAt = d['createdAt'];
      }
      const record = buildUserDbRecord({
        uid: fbUser.uid, email: fbUser.email, phoneNumber: phoneHint || fbUser.phoneNumber,
        displayName: nameHint || fbUser.displayName, photoURL: fbUser.photoURL, provider, role, existingCreatedAt,
      });
      if (provider !== 'guest') await setDoc(userRef, record, { merge: true }).catch(() => undefined);
      return { ...record, assignedPermissions };
    } catch {
      return buildUserDbRecord({ uid: fbUser.uid, email: fbUser.email, phoneNumber: phoneHint || fbUser.phoneNumber, displayName: nameHint || fbUser.displayName, provider, role });
    }
  }
}
