import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AUTH_SURFACE_METADATA } from "../../../backend/src/auth/auth-surface.decorator";
import { JwtAuthGuard } from "../../../backend/src/auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../../../backend/src/auth/auth-surface.guard";
import { RolesGuard } from "../../../backend/src/auth/roles.guard";
import { BinaryController } from "../../../backend/src/binary/binary.controller";
import { SpotController } from "../../../backend/src/spot/spot.controller";
import { MarginController } from "../../../backend/src/spot/margin.controller";
import { MiningController } from "../../../backend/src/mining/mining.controller";
import { LoansController } from "../../../backend/src/loans/loans.controller";
import { WalletController } from "../../../backend/src/wallet/wallet.controller";
import { LocalDepositProofController } from "../../../backend/src/financial/local-deposit-proof.controller";

describe('Seven financial controller HTTP JWT surfaces', () => {
  const controllers = [
    [BinaryController, 4],
    [SpotController, 7],
    [MarginController, 10],
    [MiningController, 7],
    [LoansController, 7],
    [WalletController, 13],
    [LocalDepositProofController, 1],
  ] as const;

  it.each(controllers)('%s binds all %s protected methods to their correct auth surface', (controller, expected) => {
    const handlers = Object.getOwnPropertyNames(controller.prototype)
      .filter(name => name !== 'constructor')
      .map(name => ({name, handler: (controller.prototype as any)[name]}))
      .filter(({handler}) => typeof handler === 'function');
    const protectedRoutes = handlers.filter(({handler}) =>
      (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined)?.includes(JwtAuthGuard));
    expect(protectedRoutes).toHaveLength(expected);
    if (controller === MiningController) {
      expect(handlers.some(({name}) => name === "cancel")).toBe(false);
      expect(protectedRoutes.some(({name}) => name === "redeem")).toBe(true);
    }
    for (const {name, handler} of protectedRoutes) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[];
      expect(guards).toContain(AuthSurfaceGuard);
      expect(Reflect.getMetadata(AUTH_SURFACE_METADATA, handler))
        .toBe(guards.includes(RolesGuard) ? 'ADMIN' : 'PUBLIC');
      expect(name).toBeTruthy();
    }
  });
});
