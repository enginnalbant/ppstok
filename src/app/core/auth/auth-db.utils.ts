/** Smart Auth diagnostics, SHA-256 password hashing, and Firestore users DB helpers. */
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { buildUserDbRecord, normalizePhoneE164, type AppUserProfile, type AppUserRole, type AuthProviderKind } from '../../models/auth.models';

export const LOCAL_SESSION_KEY = 'ppstok_auth_session_v2';
const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'inventory_manager', 'operator', 'viewer', 'restricted']);

export async function authenticateWithFirestoreDb(
  db: Firestore, identifier: string, password: string, mode: 'login' | 'signup',
  provider: AuthProviderKind, displayName: string
): Promise<{ ok: true; profile: AppUserProfile } | { ok: false; error: string }> {
  const uid = `acc_${(await hashSecretSha256(identifier, 'ppstok-uid')).slice(0, 20)}`;
  const passHash = await hashSecretSha256(password, uid);
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (mode === 'signup') {
    if (snap.exists()) return { ok: false, error: 'Bu hesap zaten kayıtlı. Giriş Yap sekmesini kullanın.' };
    const profile = buildUserDbRecord({
      uid, email: provider === 'password' ? identifier : '', phoneNumber: provider === 'phone' ? identifier : '',
      displayName, provider, role: 'viewer',
    });
    await setDoc(ref, { ...profile, passwordHash: passHash });
    return { ok: true, profile };
  }
  if (!snap.exists() || snap.data()?.['passwordHash'] !== passHash) {
    return { ok: false, error: 'Hesap bulunamadı veya şifre hatalı.' };
  }
  const d = snap.data();
  const role = VALID_ROLES.has(String(d['role'])) ? (d['role'] as AppUserRole) : 'viewer';
  const profile = buildUserDbRecord({
    uid, email: String(d['email'] ?? ''), phoneNumber: String(d['phoneNumber'] ?? ''),
    displayName: String(d['displayName'] ?? displayName), provider, role, existingCreatedAt: String(d['createdAt'] ?? ''),
  });
  await setDoc(ref, { lastLoginAt: profile.lastLoginAt }, { merge: true }).catch(() => undefined);
  return { ok: true, profile };
}

export interface FirebaseAuthErrorLike {
  code?: string;
  message?: string;
}

export function mapFirebaseAuthError(err: unknown, context: 'google' | 'phone' | 'email'): string {
  const code = (err as FirebaseAuthErrorLike | null)?.code ?? '';
  switch (code) {
    case 'auth/popup-blocked':
      return 'Tarayıcı açılır pencereyi engelledi. Yönlendirme ile devam ediliyor...';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google giriş penceresi kapatıldı. Tekrar deneyin.';
    case 'auth/unauthorized-domain':
      return 'Bu alan adı Firebase Authentication > Authorized domains listesinde değil.';
    case 'auth/operation-not-allowed':
      return context === 'google'
        ? 'Google girişi Firebase Console > Authentication > Sign-in method bölümünde kapalı.'
        : context === 'phone'
          ? 'Telefon SMS girişi Firebase Console üzerinde aktif değil. "Telefon + Şifre" ile hemen giriş yapabilirsiniz.'
          : 'E-posta/şifre girişi Firebase Console üzerinde kapalı.';
    case 'auth/billing-not-enabled':
      return 'Firebase SMS için Blaze planı gerekiyor. "Telefon + Şifre" sekmesiyle SMS olmadan giriş yapabilirsiniz.';
    case 'auth/invalid-app-credential':
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA doğrulaması başarısız. Sayfayı yenileyin veya "Telefon + Şifre" kullanın.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Giriş bilgileri hatalı. Lütfen kontrol edin.';
    case 'auth/email-already-in-use':
      return 'Bu hesap zaten kayıtlı. "Giriş Yap" sekmesinden oturum açın.';
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalıdır.';
    case 'auth/network-request-failed':
      return 'Ağ bağlantısı kurulamadı. İnternetinizi kontrol edin.';
    default:
      return code ? `Kimlik doğrulama hatası (${code}).` : 'Giriş işlemi tamamlanamadı.';
  }
}

/** Deterministic synthetic email for Phone+Password accounts when SMS OTP is unavailable. */
export function phoneToAccountEmail(rawPhone: string): string | null {
  const e164 = normalizePhoneE164(rawPhone);
  if (!e164) return null;
  return `tel_${e164.replace('+', '')}@phone.ppstok.local`;
}

/** SHA-256 hex digest using Web Crypto API (browser & Node 22). */
export async function hashSecretSha256(secret: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}::${secret}`);
  const buf = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}

export function savePersistedSession(profile: AppUserProfile | null): void {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    if (!profile) globalThis.localStorage.removeItem(LOCAL_SESSION_KEY);
    else globalThis.localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(profile));
  } catch { /* ignore */ }
}

export function loadPersistedSession(): AppUserProfile | null {
  if (typeof globalThis.localStorage === 'undefined') return null;
  try {
    const raw = globalThis.localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUserProfile>;
    return parsed && typeof parsed.uid === 'string' && typeof parsed.role === 'string' ? (parsed as AppUserProfile) : null;
  } catch {
    return null;
  }
}
