import { Module } from "@nestjs/common";
import { FinancialOperationsModule } from "../financial/financial-operations.module";
import { MiningModule } from "../mining/mining.module";
import { LoansModule } from "../loans/loans.module";
import { SqlitePrismaModule } from "../sqlite/sqlite-prisma.module";
import { WorkflowCommandsController } from "./workflow-commands.controller";
import { WorkflowCommandsService } from "./workflow-commands.service";

@Module({
  imports: [
    FinancialOperationsModule,
    MiningModule,
    LoansModule,
    SqlitePrismaModule,
  ],
  controllers: [WorkflowCommandsController],
  providers: [WorkflowCommandsService],
  exports: [WorkflowCommandsService],
})
export class WorkflowCommandsModule {}
