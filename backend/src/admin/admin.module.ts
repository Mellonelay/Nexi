import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service";
import { AdminWalletConfigurationService } from "./admin-wallet-configuration.service";
import { AdminController } from "./admin.controller";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminDurableJobsController, AdminDurableJobsService } from "./admin-durable-jobs.controller";
import { AuthModule } from "../auth/auth.module";
import { LedgerModule } from "../ledger/ledger.module";
import { AdminPermissionGuard } from "./admin-permission.guard";
import { SpotModule } from "../spot/spot.module";
import { BinaryModule } from "../binary/binary.module";
import { FinancialOperationsModule } from "../financial/financial-operations.module";
import { SandboxModule } from "../sandbox/sandbox.module";
import { MiningModule } from "../mining/mining.module";
import { LoansModule } from "../loans/loans.module";
import { SqlitePrismaModule } from "../sqlite/sqlite-prisma.module";
import { ReferralVipModule } from "../referral-vip/referral-vip.module";
import { ReferralVipAdminController } from "../referral-vip/referral-vip-admin.controller";
import { CommunicationsModule } from "../communications/communications.module";
import { MarketModule } from "../market/market.module";
import { KycModule } from "../kyc/kyc.module";

@Module({
  imports: [
    AuthModule,
    LedgerModule,
    SpotModule,
    BinaryModule,
    FinancialOperationsModule,
    SandboxModule,
    MiningModule,
    LoansModule,
    SqlitePrismaModule,
    ReferralVipModule,
    CommunicationsModule,
    MarketModule,
    KycModule,
  ],
  controllers: [AdminController, AdminAuthController, ReferralVipAdminController, AdminDurableJobsController],
  providers: [AdminService, AdminWalletConfigurationService, AdminPermissionGuard, AdminDurableJobsService],
})
export class AdminModule {}
