import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { D1PrismaModule } from '../d1/d1-prisma.module';
import { AdminRoleProvisioningService } from './admin-role-provisioning.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), D1PrismaModule],
  providers: [AdminRoleProvisioningService],
  exports: [AdminRoleProvisioningService],
})
export class AdminRoleProvisioningModule {}
