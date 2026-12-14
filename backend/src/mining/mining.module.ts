import { Module } from '@nestjs/common';
import { MiningService } from './mining.service';
import { MiningController } from './mining.controller';
import { LedgerModule } from '../ledger/ledger.module';
import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [LedgerModule, AuthModule, RedisModule, SqlitePrismaModule],
  providers: [MiningService],
  controllers: [MiningController],
  exports: [MiningService],
})
export class MiningModule {}
