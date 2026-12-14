import { Module } from "@nestjs/common";
import { EventsGateway } from "./events.gateway";
import { EventsController } from "./events.controller";
import { EventOutboxService } from "./event-outbox.service";
import { EventOutboxScheduler } from "./event-outbox.scheduler";
import { RedisModule } from "../redis/redis.module";
import { AuthModule } from "../auth/auth.module";
import { SqlitePrismaModule } from "../sqlite/sqlite-prisma.module";

@Module({
  imports: [RedisModule, AuthModule, SqlitePrismaModule],
  controllers: [EventsController],
  providers: [EventsGateway, EventOutboxService, EventOutboxScheduler],
  exports: [EventsGateway, EventOutboxService],
})
export class EventsModule {}
