import { AdminRoleProvisioningService } from '../../../backend/src/admin/admin-role-provisioning.service';

describe('AdminRoleProvisioningService', () => {
  function subject(options: { superadminExists?: boolean; currentAdminRole?: string | null } = {}) {
    const calls: string[] = [];
    const admin = { id: 'admin-id', email: 'admin@nexitrading.app', role: 'ADMIN' };
    const superUser = { id: 'super-id', email: 'superadmin@nexitrading.app', role: 'ADMIN' };
    const tx: any = {
      user: {
        findUnique: jest.fn(async ({ where }: any) => {
          if (where.email === admin.email) return admin;
          if (where.email === 'superadmin@nexitrading.app') return options.superadminExists === false ? null : superUser;
          return null;
        }),
        create: jest.fn(async ({ data }: any) => ({ id: data.id, email: data.email, role: data.role })),
      },
      adminRoleAssignment: {
        findUnique: jest.fn(async ({ where }: any) => ({
          userId: where.userId,
          roleId: where.userId === 'admin-id' ? (options.currentAdminRole ?? 'super_admin') : 'ADMIN',
        })),
        upsert: jest.fn(async ({ where, create, update }: any) => { calls.push(`role:${where.userId}:${update.roleId ?? create.roleId}`); }),
      },
      authSession: { updateMany: jest.fn(async () => ({ count: 2 })) },
      adminAuditLog: { create: jest.fn(async ({ data }: any) => { calls.push(`audit:${data.action}`); }) },
    };
    const prisma: any = { $transaction: jest.fn(async (callback: any) => callback(tx)), user: tx.user };
    return { service: new AdminRoleProvisioningService(prisma), tx, prisma, calls };
  }

  it('reads persisted base roles and role assignments for the exact two target identities', async () => {
    const { service, tx } = subject();
    tx.user.findMany = jest.fn(async () => [
      { id: 'admin-id', email: 'admin@nexitrading.app', role: 'ADMIN', adminRoleAssignment: { roleId: 'super_admin' } },
    ]);
    await expect(service.inspect()).resolves.toEqual([
      { email: 'admin@nexitrading.app', id: 'admin-id', baseRole: 'ADMIN', assignedRole: 'super_admin' },
      { email: 'superadmin@nexitrading.app', id: null, baseRole: null, assignedRole: null },
    ]);
  });

  it('reports an existing account with no role assignment as unmapped', async () => {
    const { service, tx } = subject();
    tx.user.findMany = jest.fn(async () => [
      { id: 'admin-id', email: 'admin@nexitrading.app', role: 'ADMIN', adminRoleAssignment: null },
    ]);
    await expect(service.inspect()).resolves.toEqual([
      { email: 'admin@nexitrading.app', id: 'admin-id', baseRole: 'ADMIN', assignedRole: null },
      { email: 'superadmin@nexitrading.app', id: null, baseRole: null, assignedRole: null },
    ]);
  });

  it('reconciles legacy Admin mapping and assigns Superadmin in one audited transaction', async () => {
    const { service, tx, prisma, calls } = subject();
    const result = await service.reconcile({ actor: 'operator' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.adminRoleAssignment.upsert.mock.calls.map(([arg]: any[]) => [arg.where.userId, arg.update.roleId])).toEqual([
      ['admin-id', 'ADMIN'], ['super-id', 'SUPER_ADMIN'],
    ]);
    expect(tx.authSession.updateMany).toHaveBeenCalledTimes(2);
    expect(tx.adminAuditLog.create).toHaveBeenCalledTimes(2);
    expect(calls).toEqual(['role:admin-id:ADMIN', 'audit:ADMIN_ROLE_RECONCILED', 'role:super-id:SUPER_ADMIN', 'audit:ADMIN_ROLE_RECONCILED']);
    expect(result.accounts.map((account: any) => account.assignedRole)).toEqual(['ADMIN', 'SUPER_ADMIN']);
  });

  it('requires the designated Normal Admin account with base role ADMIN', async () => {
    const { service, tx } = subject();
    tx.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.reconcile({ actor: 'operator' })).rejects.toThrow('Normal Admin account must exist');
    expect(tx.adminRoleAssignment.upsert).not.toHaveBeenCalled();
  });

  it('requires a secure TTY password before creating a missing Superadmin account', async () => {
    const { service, tx } = subject({ superadminExists: false });
    await expect(service.reconcile({ actor: 'operator' })).rejects.toThrow('secure TTY password');
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it('creates a missing Superadmin with a bcrypt hash and never returns credential material', async () => {
    const { service, tx } = subject({ superadminExists: false });
    const password = 'a-secure-test-password';
    const result = await service.reconcile({ actor: 'operator', newSuperAdminPassword: password });
    expect(tx.user.create).toHaveBeenCalledTimes(1);
    expect(tx.user.create.mock.calls[0][0].data.password).not.toBe(password);
    expect(result).not.toHaveProperty('password');
    expect(JSON.stringify(result)).not.toContain(password);
  });
});
