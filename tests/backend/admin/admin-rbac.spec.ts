import { ADMIN_PERMISSION_KEYS, ADMIN_ROLE_DEFINITIONS, hasAdminPermission } from "../../../backend/src/admin/admin-rbac";
import { AdminController } from "../../../backend/src/admin/admin.controller";
import { ADMIN_PERMISSION_KEY } from "../../../backend/src/admin/admin-permission.decorator";

describe('Admin role authority', () => {
  it('has precisely two active roles with only the deposit configuration permission difference', () => {
    expect(Object.keys(ADMIN_ROLE_DEFINITIONS).sort()).toEqual(['ADMIN','SUPER_ADMIN']);
    for (const permission of ADMIN_PERMISSION_KEYS) {
      expect(hasAdminPermission('SUPER_ADMIN', permission)).toBe(true);
      expect(hasAdminPermission('ADMIN', permission)).toBe(permission !== 'deposit_wallet.edit');
    }
  });
  it('fails closed for legacy, unassigned and prototype names', () => {
    for (const role of [undefined, null, 'super_admin', 'readonly_operator', 'finance_operator', 'constructor', 'toString', '__proto__']) {
      expect(hasAdminPermission(role, 'audit.view')).toBe(false);
      expect(hasAdminPermission(role, 'deposit_wallet.edit')).toBe(false);
    }
  });
  it('protects all wallet configuration mutation handlers and retires role assignment', () => {
    for (const name of ['createCurrency','updateCurrency','addDepositAddress','deleteDepositAddress','createWalletNetwork','updateWalletNetwork','updateDepositAddressState'] as const) {
      expect(Reflect.getMetadata(ADMIN_PERMISSION_KEY, AdminController.prototype[name])).toBe('deposit_wallet.edit');
    }
    expect(Reflect.getMetadata(ADMIN_PERMISSION_KEY, AdminController.prototype.getWalletNetworks)).toBe('assets.view');
    expect(Object.getOwnPropertyNames(AdminController.prototype)).not.toContain('changeAdminRole');
  });
});
