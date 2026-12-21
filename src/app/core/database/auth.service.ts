import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  deriveVerifiedActor,
  resolveRuntimeEnvironment,
  shouldRequireLogin,
  type AccessContext,
  type AppRole,
  type RuntimeEnvironment
} from '../domain/access-control.utils';
import { firebaseAuth, firestore, googleAuthProvider } from './firebase.config';
import { FirestoreOperationType, handleFirestoreError, testFirestoreConnection } from './firestore-helpers';
import { LOCAL_SESSION_UID } from './local-fallback-store.utils';
import { purgeSensitiveBrowserState } from './session-cleanup.utils';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private unsubscribeAuth: (() => void) | null = null;
  private initialized = false;

  readonly runtimeEnvironment = signal<RuntimeEnvironment>(
    typeof window !== 'undefined' ? resolveRuntimeEnvironment(window.location.hostname) : 'demo'
  );
  readonly loginRequired = signal<boolean>(shouldRequireLogin(this.runtimeEnvironment()));
  readonly user = signal<User | null>(null);
  readonly activeRole = signal<AppRole>('owner');
  readonly membershipActive = signal<boolean>(true);
  readonly authReady = signal<boolean>(false);
  readonly authError = signal<string | null>(null);
  readonly isSigningIn = signal<boolean>(false);

  readonly uid = computed(() => this.user()?.uid ?? null);
  readonly isAuthenticated = computed(() => {
    const u = this.user();
    return Boolean(u && !u.isAnonymous && (!this.loginRequired() || u.emailVerified));
  });
  readonly effectiveUid = computed(() => this.uid() ?? (this.loginRequired() ? null : LOCAL_SESSION_UID));
  readonly canEnterApp = computed(() => !this.loginRequired() || this.isAuthenticated());
  readonly displayName = computed(() => this.user()?.displayName || this.user()?.email || 'Yerel Demo Kullanıcı');
  readonly initials = computed(() => {
    const name = this.displayName().trim();
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'YD';
  });

  resolveVerifiedActor(): string {
    const u = this.user();
    return deriveVerifiedActor({
      uid: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: Boolean(u?.emailVerified),
      isAnonymous: Boolean(u?.isAnonymous),
      environment: this.runtimeEnvironment()
    });
  }

  buildAccessContext(targetBusinessScopeId: string): AccessContext {
    const u = this.user();
    const env = this.runtimeEnvironment();
    const uid = u && !u.isAnonymous ? u.uid : (shouldRequireLogin(env) ? null : LOCAL_SESSION_UID);
    return {
      uid,
      email: u?.email ?? null,
      emailVerified: Boolean(u?.emailVerified) || !shouldRequireLogin(env),
      isAnonymous: Boolean(u?.isAnonymous),
      environment: env,
      role: uid ? this.activeRole() : null,
      active: uid ? this.membershipActive() : false,
      businessScopeId: targetBusinessScopeId,
      targetBusinessScopeId
    };
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    if (!this.isBrowser) {
      this.authReady.set(true);
      return;
    }
    if (!this.loginRequired()) {
      this.authReady.set(true);
    }
    void testFirestoreConnection();
    this.unsubscribeAuth = onAuthStateChanged(
      firebaseAuth,
      user => {
        this.user.set(user && !user.isAnonymous ? user : null);
        this.authReady.set(true);
        if (user && !user.isAnonymous) {
          void this.syncUserProfile(user);
        }
      },
      err => {
        this.authError.set(err.message || 'Oturum durumu doğrulanamadı.');
        this.authReady.set(true);
      }
    );
  }

  destroy(): void {
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.initialized = false;
  }

  async signInWithGoogle(): Promise<User | null> {
    if (!this.isBrowser || this.isSigningIn()) return null;
    this.isSigningIn.set(true);
    this.authError.set(null);
    try {
      const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
      return cred.user;
    } catch (err) {
      this.authError.set(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      this.isSigningIn.set(false);
    }
  }

  async logOut(): Promise<void> {
    if (!this.isBrowser) return;
    this.authError.set(null);
    purgeSensitiveBrowserState();
    this.user.set(null);
    await signOut(firebaseAuth);
  }

  private async syncUserProfile(user: User): Promise<void> {
    const path = `users/${user.uid}`;
    try {
      await setDoc(
        doc(firestore, 'users', user.uid),
        {
          ownerId: user.uid,
          email: user.email || null,
          displayName: user.displayName || null,
          photoURL: user.photoURL || null,
          lastLoginAt: serverTimestamp()
        },
        { merge: true }
      );
    } catch (err) {
      try {
        handleFirestoreError(err, FirestoreOperationType.WRITE, path);
      } catch {
        // Non-blocking profile sync failure already logged with structured context
      }
    }
  }
}
