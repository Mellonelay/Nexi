import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';
import { RedisModule } from '../redis/redis.module';
import { ReadinessService } from './readiness.service';

@Module({
  imports: [SqlitePrismaModule, RedisModule],
  controllers: [HealthController],
  providers: [ReadinessService],
  exports: [ReadinessService],
})
export class ObservabilityModule {}
