/** Canonical Admin vocabulary shared with the live Admin UI contract. */
export const ADMIN_PERMISSION_KEYS = [
  'overview.view', 'users.view', 'users.restrict', 'users.entitlements',
  'kyc.view', 'kyc.decide', 'sessions.view', 'sessions.revoke',
  'frontend.view', 'frontend.edit', 'navigation.view', 'navigation.edit',
  'localization.view', 'localization.edit', 'flags.view', 'flags.edit',
  'assets.view', 'assets.edit', 'deposit_wallet.edit', 'networks.view', 'networks.edit',
  'feeds.view', 'feeds.edit', 'spot.view', 'spot.edit', 'spot.pause',
  'spot.cancel_order', 'binary.view', 'binary.edit', 'binary.settle',
  'settlements.view', 'exposure.view', 'wallets.view', 'ledger.view', 'ledger.adjust', 'ledger.freeze',
  'deposits.view', 'deposits.confirm', 'withdrawals.view', 'withdrawals.approve',
  'reconciliation.view', 'reconciliation.resolve', 'mining.view', 'mining.edit',
  'loans.view', 'loans.edit', 'support.view', 'support.reply', 'messages.view', 'messages.send',
  'announcements.view', 'announcements.publish', 'learn.view', 'learn.publish',
  'notifications.view', 'notifications.send', 'operator_alerts.view', 'admins.view',
  'roles.view', 'approvals.view', 'approvals.decide', 'audit.view',
  'health.view', 'health.acknowledge', 'maintenance.view', 'maintenance.edit',
  'sandbox.view', 'sandbox.force',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSION_KEYS)[number];
export type ActiveAdminRole = 'ADMIN' | 'SUPER_ADMIN';

export const ADMIN_ROLE_DEFINITIONS: Record<ActiveAdminRole, {
  label: string; description: string; permissions: readonly AdminPermission[];
}> = {
  ADMIN: {
    label: 'Normal Admin',
    description: 'Approved operations; Deposit Wallet Settings are read-only.',
    permissions: ADMIN_PERMISSION_KEYS.filter(permission => permission !== 'deposit_wallet.edit'),
  },
  SUPER_ADMIN: {
    label: 'Super Admin',
    description: 'Approved operations including governed Deposit Wallet Settings mutations.',
    permissions: ADMIN_PERMISSION_KEYS,
  },
};

/** Legacy assignments remain persisted for provenance, never as active authority. */
export function isActiveAdminRole(role: unknown): role is ActiveAdminRole {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function hasAdminPermission(role: unknown, permission: AdminPermission): boolean {
  return isActiveAdminRole(role) && ADMIN_ROLE_DEFINITIONS[role].permissions.includes(permission);
}
