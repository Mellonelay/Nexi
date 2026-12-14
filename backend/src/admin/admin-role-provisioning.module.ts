import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';
import { AdminRoleProvisioningService } from './admin-role-provisioning.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), SqlitePrismaModule],
  providers: [AdminRoleProvisioningService],
  exports: [AdminRoleProvisioningService],
})
export class AdminRoleProvisioningModule {}
