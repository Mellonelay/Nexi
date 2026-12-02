import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BinaryModule } from "../binary/binary.module";
import { D1PrismaModule } from "../d1/d1-prisma.module";
import { D1CommunicationsCommandGateway } from "../d1/d1-communications-command.gateway";
import { EventsModule } from "../events/events.module";
import { RedisModule } from "../redis/redis.module";
import { CommunicationsController } from "./communications.controller";
import { CommunicationsService } from "./communications.service";
import { CommunicationsGateway } from "./communications.gateway";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { SupportAttachmentStorageService } from "./support-attachment-storage.service";
import { AdminOperatorAlertsService } from "./admin-operator-alerts.service";

@Module({
  imports: [AuthModule, D1PrismaModule, RedisModule, EventsModule, BinaryModule],
  controllers: [CommunicationsController],
  providers: [
    CommunicationsService,
    CommunicationsGateway,
    D1CommunicationsCommandGateway,
    AdminPermissionGuard,
    SupportAttachmentStorageService,
    AdminOperatorAlertsService,
  ],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}
