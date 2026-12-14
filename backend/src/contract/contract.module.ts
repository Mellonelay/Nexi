import { Module } from '@nestjs/common';
import { ContractService } from './contract.service';
import { ContractController } from './contract.controller';
import { WalletModule } from '../wallet/wallet.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule, SqlitePrismaModule, WalletModule],
  controllers: [ContractController],
  providers: [ContractService],
})
export class ContractModule {}
