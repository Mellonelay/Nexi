import { AdminPermissionGuard } from "../../../backend/src/admin/admin-permission.guard";
import { ADMIN_PERMISSION_KEY } from "../../../backend/src/admin/admin-permission.decorator";
import { MiningController } from "../../../backend/src/mining/mining.controller";
import { LoansController } from "../../../backend/src/loans/loans.controller";
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { FinancialOperationsController } from "../../../backend/src/financial/financial-operations.controller";
import { JwtAuthGuard } from "../../../backend/src/auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../../../backend/src/auth/auth-surface.guard";
import { RolesGuard } from "../../../backend/src/auth/roles.guard";
import { AUTH_SURFACE_METADATA } from "../../../backend/src/auth/auth-surface.decorator";

describe('Financial HTTP authentication surfaces', () => {
  const publicMethods = [
    'requestWithdrawal', 'transferBetweenAccounts', 'transfer', 'quote',
    'accept', 'deposits', 'createDepositProofIntent',
    'authorizeDepositProofUpload', 'submitDepositClaim', 'getDepositClaims',
    'withdrawals', 'transfers',
  ] as const;
  const adminMethods = ['approve', 'reject'] as const;

  it('does not expose the retired automated settlement handler', () => {
    expect(Reflect.has(FinancialOperationsController.prototype, 'settle')).toBe(false);
  });

  it.each(publicMethods)('%s requires public JWT and surface guards', (method) => {
    const handler = FinancialOperationsController.prototype[method];
    expect(Reflect.getMetadata(AUTH_SURFACE_METADATA, handler)).toBe('PUBLIC');
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(AuthSurfaceGuard);
  });

  it.each(adminMethods)('%s preserves Admin JWT, surface and role guards', (method) => {
    const handler = FinancialOperationsController.prototype[method];
    expect(Reflect.getMetadata(AUTH_SURFACE_METADATA, handler)).toBe('ADMIN');
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(AuthSurfaceGuard);
    expect(guards).toContain(RolesGuard);
  });

  it.each([
    ['PUBLIC', true, null],
    ['ADMIN', false, 'Authentication surface is not authorized'],
    [undefined, false, 'Authentication surface is missing'],
  ] as const)('enforces public transfer surface against %s identity', (surface, shouldAllow, errorMessage) => {
    const guard = new AuthSurfaceGuard(new Reflector());
    const context = {
      getHandler: () => FinancialOperationsController.prototype.transfer,
      getClass: () => FinancialOperationsController,
      switchToHttp: () => ({getRequest: () => ({user: {userId: 'account-1', surface}})}),
    } as unknown as ExecutionContext;
    if (shouldAllow) expect(guard.canActivate(context)).toBe(true);
    else expect(() => guard.canActivate(context)).toThrow(errorMessage!);
  });

  it('retains public deposit-destination discovery with no route guard', () => {
    const handler = FinancialOperationsController.prototype.getDepositDestinations;
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toBeUndefined();
  });
});

describe('Legacy operational Admin routes enforce persisted permissions', () => {
  const routes = [
    [FinancialOperationsController, 'approve', 'withdrawals.approve'],
    [FinancialOperationsController, 'reject', 'withdrawals.approve'],
    [MiningController, 'createPlan', 'mining.edit'],
    [MiningController, 'forceDistribute', 'mining.edit'],
    [LoansController, 'getAllLoans', 'loans.view'],
    [LoansController, 'approve', 'loans.edit'],
    [LoansController, 'reject', 'loans.edit'],
  ] as const;

  it.each(routes)('%s %s requires %s from the persisted assignment', async (controller, method, permission) => {
    const handler = (controller.prototype as unknown as Record<string, Function>)[method];
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
    expect(guards).toContain(AdminPermissionGuard);
    expect(guards.indexOf(RolesGuard)).toBeLessThan(guards.indexOf(AdminPermissionGuard));
    expect(Reflect.getMetadata(ADMIN_PERMISSION_KEY, handler)).toBe(permission);
    const context = {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ user: { userId: 'fixture-admin', role: 'ADMIN', surface: 'ADMIN' } }) }),
    } as unknown as ExecutionContext;
    expect(new RolesGuard(new Reflector()).canActivate(context)).toBe(true);
    expect(new AuthSurfaceGuard(new Reflector()).canActivate(context)).toBe(true);
    for (const roleId of [null, 'FINANCE', 'ADMIN', 'SUPER_ADMIN']) {
      const gateway = { isEnabled: () => true, getAdminIdentity: async () => ({ id: 'fixture-admin', roleId }) };
      const guard = new AdminPermissionGuard(new Reflector(), {} as never, gateway as never);
      await expect(guard.canActivate(context)).resolves.toBe(roleId === 'ADMIN' || roleId === 'SUPER_ADMIN');
    }
  });
});
