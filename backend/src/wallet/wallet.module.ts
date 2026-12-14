import { forwardRef, Module } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { AuthModule } from '../auth/auth.module';
import { LedgerModule } from '../ledger/ledger.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [SqlitePrismaModule, LedgerModule, forwardRef(() => AuthModule)],
  providers: [WalletService],
  controllers: [WalletController],
  exports: [WalletService],
})
export class WalletModule {}
