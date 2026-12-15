export type AppUserRole = 'admin' | 'inventory_manager' | 'operator' | 'viewer' | 'restricted';
export type AuthProviderKind = 'google' | 'phone' | 'password' | 'guest';

export interface AppUserProfile {
  readonly uid: string;
  readonly email: string;
  readonly phoneNumber?: string;
  readonly displayName: string;
  readonly photoURL?: string;
  readonly provider: AuthProviderKind;
  readonly role: AppUserRole;
  readonly isGuest?: boolean;
  readonly createdAt?: string;
  readonly lastLoginAt?: string;
  readonly assignedPermissions?: readonly string[];
}

export type PermissionAction =
  | 'inventory:read'
  | 'inventory:write'
  | 'inventory:delete'
  | 'settings:manage'
  | 'users:manage'
  | 'reconciliation:approve';

const ROLE_PERMISSIONS: Readonly<Record<AppUserRole, readonly PermissionAction[]>> = {
  admin: ['inventory:read', 'inventory:write', 'inventory:delete', 'settings:manage', 'users:manage', 'reconciliation:approve'],
  inventory_manager: ['inventory:read', 'inventory:write', 'inventory:delete', 'reconciliation:approve'],
  operator: ['inventory:read', 'inventory:write'],
  viewer: ['inventory:read'],
  restricted: [],
};

export function hasRolePermission(
  role: AppUserRole,
  action: PermissionAction,
  assignedPermissions?: readonly string[]
): boolean {
  if (ROLE_PERMISSIONS[role]?.includes(action)) return true;
  return role === 'restricted' && (assignedPermissions?.includes(action) ?? false);
}

/** Normalizes Turkish/international phone numbers to E.164 format (+905XXXXXXXXX). */
export function normalizePhoneE164(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return null;
  if (digits.startsWith('+')) {
    const clean = '+' + digits.slice(1).replace(/\D/g, '');
    return clean.length >= 11 && clean.length <= 16 ? clean : null;
  }
  const onlyDigits = digits.replace(/\D/g, '');
  if (onlyDigits.length === 10 && onlyDigits.startsWith('5')) return `+90${onlyDigits}`;
  if (onlyDigits.length === 11 && onlyDigits.startsWith('05')) return `+90${onlyDigits.slice(1)}`;
  if (onlyDigits.length === 12 && onlyDigits.startsWith('90')) return `+${onlyDigits}`;
  return null;
}

export function buildUserDbRecord(input: {
  uid: string;
  email?: string | null;
  phoneNumber?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  provider: AuthProviderKind;
  role?: AppUserRole;
  existingCreatedAt?: string;
  nowIso?: string;
}): AppUserProfile {
  const now = input.nowIso ?? new Date().toISOString();
  const isGuest = input.provider === 'guest';
  return {
    uid: input.uid,
    email: input.email ?? '',
    phoneNumber: input.phoneNumber ?? '',
    displayName: input.displayName?.trim() || (isGuest ? 'Misafir Kullanıcı' : input.phoneNumber || input.email || 'Kullanıcı'),
    photoURL: input.photoURL ?? '',
    provider: input.provider,
    role: input.role ?? 'viewer',
    isGuest,
    createdAt: input.existingCreatedAt ?? now,
    lastLoginAt: now,
  };
}
