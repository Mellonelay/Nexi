import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { FinancialOperationsService } from './financial-operations.service';
import { LocalDepositProofStore } from './local-deposit-proof.store';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [LedgerModule, SqlitePrismaModule],
  providers: [FinancialOperationsService, LocalDepositProofStore],
  exports: [FinancialOperationsService, LocalDepositProofStore],
})
export class FinancialOperationsModule {}
