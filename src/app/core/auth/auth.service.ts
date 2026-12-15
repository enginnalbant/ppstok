import { Injectable, computed, signal } from '@angular/core';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { firebaseApp, firestore } from '../database/firebase.config';
import { hasRolePermission, type AppUserProfile, type AppUserRole, type PermissionAction } from '../../models/auth.models';

const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'inventory_manager', 'operator', 'viewer', 'restricted']);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = getAuth(firebaseApp);
  private unsubscribeAuth: (() => void) | null = null;

  readonly user = signal<AppUserProfile | null>(null);
  readonly loading = signal<boolean>(true);
  readonly error = signal<string | null>(null);

  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly role = computed<AppUserRole>(() => this.user()?.role ?? 'restricted');

  init(onAuthenticated?: () => void, onSignedOut?: () => void): void {
    if (this.unsubscribeAuth) return;
    this.unsubscribeAuth = onAuthStateChanged(this.auth, async (fbUser) => {
      if (!fbUser) {
        this.user.set(null);
        this.loading.set(false);
        onSignedOut?.();
        return;
      }
      const profile = await this.resolveUserProfile(fbUser);
      this.user.set(profile);
      this.loading.set(false);
      onAuthenticated?.();
    });
  }

  async signIn(email: string, password: string): Promise<boolean> {
    this.error.set(null);
    if (!email.trim() || !password) {
      this.error.set('E-posta ve şifre zorunludur.');
      return false;
    }
    try {
      await signInWithEmailAndPassword(this.auth, email.trim(), password);
      return true;
    } catch {
      this.error.set('Giriş başarısız. E-posta veya şifrenizi kontrol edin.');
      return false;
    }
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
    this.user.set(null);
  }

  can(action: PermissionAction): boolean {
    const u = this.user();
    if (!u) return false;
    return hasRolePermission(u.role, action, u.assignedPermissions);
  }

  destroy(): void {
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
  }

  private async resolveUserProfile(fbUser: User): Promise<AppUserProfile> {
    let role: AppUserRole = 'viewer';
    let assignedPermissions: string[] | undefined;
    try {
      const token = await fbUser.getIdTokenResult();
      const claimRole = String(token.claims['role'] ?? '');
      if (VALID_ROLES.has(claimRole)) {
        role = claimRole as AppUserRole;
      } else {
        const snap = await getDoc(doc(firestore, 'users', fbUser.uid));
        const docRole = String(snap.data()?.['role'] ?? '');
        if (VALID_ROLES.has(docRole)) role = docRole as AppUserRole;
        if (Array.isArray(snap.data()?.['permissions'])) assignedPermissions = snap.data()?.['permissions'];
      }
    } catch {
      role = 'viewer';
    }
    return {
      uid: fbUser.uid,
      email: fbUser.email ?? '',
      displayName: fbUser.displayName ?? fbUser.email ?? 'Kullanıcı',
      role,
      assignedPermissions,
    };
  }
}
