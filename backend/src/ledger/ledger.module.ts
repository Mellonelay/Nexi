import { Module } from '@nestjs/common';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';
import { LedgerAuthorityService } from './ledger-authority.service';

@Module({
  imports: [SqlitePrismaModule],
  providers: [LedgerAuthorityService],
  exports: [LedgerAuthorityService],
})
export class LedgerModule {}
