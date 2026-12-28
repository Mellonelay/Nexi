import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { SqliteFinancialCommandGateway } from "../sqlite/sqlite-financial-command.gateway";
import { SqlitePrismaService } from "../sqlite/sqlite-prisma.service";

@Injectable()
export class AdminWalletConfigurationService {
  constructor(
    @Inject(SqlitePrismaService) private readonly prisma: any,
    private readonly d1: SqliteFinancialCommandGateway,
  ) {}

  async createCurrency(data: any, adminId: string) {
    const { reason, idempotencyKey, ...currency } = data;
    if (!this.d1?.isEnabled()) throw new ServiceUnavailableException("Canonical wallet configuration is unavailable");
    return this.d1.createAdminCurrency({ ...currency, adminId, reason, idempotencyKey });
  }

  async getWalletNetworks() {
    if (this.d1?.isEnabled()) return this.d1.listAdminWalletNetworks();
    return this.prisma.walletNetwork.findMany({
      include: { currency: true },
      orderBy: [{ currencyId: "asc" }, { code: "asc" }],
    });
  }

  async createWalletNetwork(input: {
    currencyId: number; code: string; name: string; notice?: string; instructions?: string; reason: string; idempotencyKey: string;
  }, adminId: string) {
    if (!this.d1?.isEnabled()) throw new ServiceUnavailableException("Canonical wallet configuration is unavailable");
    return this.d1.createAdminWalletNetwork({ ...input, adminId });
  }

  async updateWalletNetwork(id: string, input: {
    name?: string; isActive?: boolean; depositEnabled?: boolean; withdrawEnabled?: boolean; notice?: string; instructions?: string;
    reason: string; idempotencyKey: string; expectedConfiguration?: string;
  }, adminId: string) {
    const { reason, idempotencyKey, expectedConfiguration, ...patch } = input;
    if (!this.d1?.isEnabled()) throw new ServiceUnavailableException("Canonical wallet configuration is unavailable");
    return this.d1.updateAdminWalletNetwork({id,patch,adminId,reason,idempotencyKey,expectedConfiguration});
  }

  async setDepositAddressState(id: string, input: {
    isActive: boolean; reason:string; idempotencyKey:string; expectedConfiguration?:string;
  }, adminId:string) {
    if (!this.d1?.isEnabled()) throw new ServiceUnavailableException("Canonical wallet configuration is unavailable");
    return this.d1.updateAdminDepositAddressState({id,...input,adminId});
  }
}
