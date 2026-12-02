import type { Permission, RoleId } from "../types";

export interface RoleDef {
  id: RoleId;
  label: string;
  description: string;
  permissions: ReadonlySet<Permission>;
}

const ALL: Permission[] = [
  "overview.view",
  "users.view",
  "users.restrict",
  "users.entitlements",
  "kyc.view",
  "kyc.decide",
  "sessions.view",
  "sessions.revoke",
  "frontend.view",
  "frontend.edit",
  "navigation.view",
  "navigation.edit",
  "localization.view",
  "localization.edit",
  "flags.view",
  "flags.edit",
  "assets.view",
  "assets.edit",
  "networks.view",
  "networks.edit",
  "deposit_wallet.edit",
  "feeds.view",
  "feeds.edit",
  "spot.view",
  "spot.edit",
  "spot.pause",
  "spot.cancel_order",
  "binary.view",
  "binary.edit",
  "binary.settle",
  "settlements.view",
  "exposure.view",
  "wallets.view",
  "ledger.view",
  "ledger.adjust",
  "ledger.freeze",
  "deposits.view",
  "deposits.confirm",
  "withdrawals.view",
  "withdrawals.approve",
  "reconciliation.view",
  "reconciliation.resolve",
  "mining.view",
  "mining.edit",
  "loans.view",
  "loans.edit",
  "support.view",
  "support.reply",
  "messages.view",
  "messages.send",
  "announcements.view",
  "announcements.publish",
  "learn.view",
  "learn.publish",
  "notifications.view",
  "notifications.send",
  "operator_alerts.view",
  "admins.view",

  "roles.view",

  "approvals.view",
  "approvals.decide",
  "audit.view",
  "health.view",
  "health.acknowledge",
  "maintenance.view",
  "maintenance.edit",
  "sandbox.view",
  "sandbox.force",
];

export const ROLES: Record<RoleId, RoleDef> = {
  ADMIN: { id: "ADMIN", label: "Admin", description: "Operational access; deposit wallet settings are read-only.", permissions: new Set(ALL.filter(p => p !== "deposit_wallet.edit")) },
  SUPER_ADMIN: { id: "SUPER_ADMIN", label: "Super Admin", description: "Operational access and deposit wallet configuration.", permissions: new Set(ALL) },
};

export const ROLE_LIST: RoleDef[] = Object.values(ROLES);

export function hasPermission(role: RoleId, perm: Permission): boolean {
  return Object.hasOwn(ROLES, role) && ROLES[role].permissions.has(perm);
}

export const PERMISSION_GROUPS: { label: string; perms: Permission[] }[] = [
  { label: "Overview", perms: ["overview.view"] },
  {
    label: "Identity",
    perms: [
      "users.view",
      "users.restrict",
      "users.entitlements",
      "kyc.view",
      "kyc.decide",
      "sessions.view",
      "sessions.revoke",
    ],
  },
  {
    label: "Platform",
    perms: [
      "frontend.view",
      "frontend.edit",
      "navigation.view",
      "navigation.edit",
      "localization.view",
      "localization.edit",
      "flags.view",
      "flags.edit",
    ],
  },
  {
    label: "Markets",
    perms: [
      "assets.view",
      "assets.edit",
      "networks.view",
      "networks.edit",
      "feeds.view",
      "feeds.edit",
      "spot.view",
      "spot.edit",
      "spot.pause",
      "spot.cancel_order",
      "binary.view",
      "binary.edit",
      "binary.settle",
      "operator_alerts.view",
      "settlements.view",
      "exposure.view",
    ],
  },
  {
    label: "Finance",
    perms: [
      "wallets.view",
      "deposit_wallet.edit",
      "ledger.view",
      "deposits.view",
      "deposits.confirm",
      "withdrawals.view",
      "withdrawals.approve",
      "operator_alerts.view",
      "reconciliation.view",
      "reconciliation.resolve",
    ],
  },
  { label: "Products", perms: ["mining.view", "mining.edit", "loans.view", "loans.edit"] },
  {
    label: "Communication",
    perms: [
      "support.view",
      "support.reply",
      "messages.view",
      "messages.send",
      "announcements.view",
      "announcements.publish",
      "learn.view",
      "learn.publish",
      "notifications.view",
      "notifications.send",
  "operator_alerts.view",
    ],
  },
  {
    label: "Governance",
    perms: [
      "admins.view",

      "roles.view",

      "approvals.view",
      "approvals.decide",
      "audit.view",
      "health.view",
      "health.acknowledge",
      "maintenance.view",
      "maintenance.edit",
    ],
  },
  { label: "Sandbox", perms: ["sandbox.view", "sandbox.force"] },
];
