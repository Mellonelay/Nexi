import { Module } from '@nestjs/common';
import { BinaryService } from './binary.service';
import { BinaryController } from './binary.controller';
import { BinaryGateway } from './binary.gateway';
import { WalletModule } from '../wallet/wallet.module';
import { LedgerModule } from '../ledger/ledger.module';
import { AuthModule } from '../auth/auth.module';
import { SandboxModule } from '../sandbox/sandbox.module';
import { RedisModule } from '../redis/redis.module';
import { BinarySettlementScheduler } from './binary-settlement.scheduler';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [
      WalletModule,
      LedgerModule,
      AuthModule,
      SandboxModule,
      RedisModule,
      SqlitePrismaModule
  ],
  providers: [BinaryService, BinaryGateway, BinarySettlementScheduler],
  controllers: [BinaryController],
  exports: [BinaryService, BinaryGateway],
})
export class BinaryModule {}
