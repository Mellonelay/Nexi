import { Module } from '@nestjs/common';
import { LoanService } from './loans.service';
import { LoansController } from './loans.controller';
import { LedgerModule } from '../ledger/ledger.module';
import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [LedgerModule, AuthModule, RedisModule, SqlitePrismaModule],
  providers: [LoanService],
  controllers: [LoansController],
  exports: [LoanService],
})
export class LoansModule {}
