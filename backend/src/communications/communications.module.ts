import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BinaryModule } from "../binary/binary.module";
import { SqlitePrismaModule } from "../sqlite/sqlite-prisma.module";
import { SqliteCommunicationsCommandGateway } from "../sqlite/sqlite-communications-command.gateway";
import { EventsModule } from "../events/events.module";
import { RedisModule } from "../redis/redis.module";
import { CommunicationsController } from "./communications.controller";
import { CommunicationsService } from "./communications.service";
import { CommunicationsGateway } from "./communications.gateway";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { SupportAttachmentStorageService } from "./support-attachment-storage.service";
import { AdminOperatorAlertsService } from "./admin-operator-alerts.service";

@Module({
  imports: [AuthModule, SqlitePrismaModule, RedisModule, EventsModule, BinaryModule],
  controllers: [CommunicationsController],
  providers: [
    CommunicationsService,
    CommunicationsGateway,
    SqliteCommunicationsCommandGateway,
    AdminPermissionGuard,
    SupportAttachmentStorageService,
    AdminOperatorAlertsService,
  ],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}
