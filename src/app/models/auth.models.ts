export type AppUserRole = 'admin' | 'inventory_manager' | 'operator' | 'viewer' | 'restricted';

export interface AppUserProfile {
  readonly uid: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AppUserRole;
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
