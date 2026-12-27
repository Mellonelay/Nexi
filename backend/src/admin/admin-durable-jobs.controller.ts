import { BadRequestException, Body, ConflictException, Controller, DefaultValuePipe, Get, Injectable, Param, ParseIntPipe, Post, Query, Req, ServiceUnavailableException, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiBadRequestResponse, ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiForbiddenResponse, ApiOkResponse, ApiProperty, ApiQuery, ApiServiceUnavailableResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { IsInt, IsString, Length, Max, Min } from "class-validator";
import { Transform } from "class-transformer";
import { Role } from "../prisma/sqlite-client";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AdminPermissionGuard } from "./admin-permission.guard";
import { RequireAdminPermission } from "./admin-permission.decorator";
import { SqliteBridgeService } from "../sqlite/sqlite-bridge.service";
import { LocalSqliteBridgeService } from "../sqlite/local-sqlite-bridge.service";
import { LocalDurableJobStore } from "../jobs/local-durable-job.store";

export class DurableJobReplayDto {
  @ApiProperty({type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER - 1})
  @Transform(({obj,key}) => obj[key], {toClassOnly:true})
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER - 1)
  expectedGeneration!: number;

  @ApiProperty({type: String, minLength: 3, maxLength: 500})
  @Transform(({obj,key}) => obj[key], {toClassOnly:true})
  @IsString() @Length(3, 500)
  reason!: string;
}

const failedJobSchema = {
  type: "object",
  required: ["id","queue","state","generation","attempts","generationAttempts","availableAt","leaseUntil","lastError","updatedAt"],
  properties: {
    id:{type:"string"}, queue:{type:"string"}, state:{type:"string",enum:["FAILED"]},
    generation:{type:"integer"}, attempts:{type:"integer"}, generationAttempts:{type:"integer"},
    availableAt:{type:"integer"}, leaseUntil:{type:"integer",nullable:true}, lastError:{type:"string",nullable:true}, updatedAt:{type:"integer"},
  },
};
const replayReceiptSchema = {
  type:"object",
  required:["id","queue","previousGeneration","generation","attempts","generationAttempts","replayedAt","auditId","replayed"],
  properties:{
    id:{type:"string"},queue:{type:"string"},previousGeneration:{type:"integer"},generation:{type:"integer"},
    attempts:{type:"integer"},generationAttempts:{type:"integer"},replayedAt:{type:"integer"},auditId:{type:"string"},replayed:{type:"boolean"},
  },
};

@Injectable()
export class AdminDurableJobsService {
  constructor(private readonly config: ConfigService, private readonly bridge: SqliteBridgeService) {}

  private store(): LocalDurableJobStore {
    if (this.config.get<string>("NEXI_LOCAL_ASYNC_ENABLED","false") !== "true" ||
        this.config.get<string>("NEXI_SQLITE_LOCAL_ENABLED","false") !== "true" ||
        !(this.bridge instanceof LocalSqliteBridgeService))
      throw new ServiceUnavailableException("Local durable jobs are not enabled");
    return new LocalDurableJobStore(this.bridge);
  }

  async listFailed(limit: number, after?: string) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500)
      throw new BadRequestException("Limit must be between 1 and 500");
    let cursor: {updatedAt: number; id: string} | undefined;
    if (after !== undefined) {
      const match = typeof after === "string" && /^(\d{1,16}):([a-f0-9]{64})$/.exec(after);
      if (!match || !Number.isSafeInteger(Number(match[1])))
        throw new BadRequestException("Invalid failed-job cursor");
      cursor = {updatedAt: Number(match[1]), id: match[2]};
    }
    return (await this.store().failed(limit, cursor)).map(({logicalKey: _logicalKey,...row}) => row);
  }

  async replay(id: string, body: DurableJobReplayDto, adminId: string) {
    if (!/^[a-f0-9]{64}$/.test(id) || body.reason.trim().length < 3)
      throw new BadRequestException("Invalid durable job identity or reason");
    const receipt = await this.store().replayFailed(id,body.expectedGeneration,Date.now(),{adminId,reason:body.reason});
    if (!receipt) throw new ConflictException("The original replay is unavailable or this failed generation no longer matches. Inspect its audit and current state.");
    return receipt;
  }
}

@ApiTags("Admin Control Plane")
@ApiBearerAuth()
@ApiBadRequestResponse({description:"Invalid identity, generation, reason or limit"})
@ApiUnauthorizedResponse({description:"Admin authentication required"})
@ApiForbiddenResponse({description:"Admin reconciliation permission required"})
@ApiServiceUnavailableResponse({description:"Local durable processing is not enabled"})
@Controller("admin/durable-jobs")
@UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
@RequireAuthSurface("ADMIN")
@Roles(Role.ADMIN)
export class AdminDurableJobsController {
  constructor(private readonly service: AdminDurableJobsService) {}

  @Get("failed")
  @RequireAdminPermission("reconciliation.view")
  @ApiQuery({name:"limit",required:false,schema:{type:"integer",minimum:1,maximum:500,default:100}})
  @ApiQuery({name:"after",required:false,schema:{type:"string",pattern:"^[0-9]{1,16}:[a-f0-9]{64}$"},description:"Exclusive updatedAt:id cursor from the last displayed failed job"})
  @ApiOkResponse({schema:{type:"array",items:failedJobSchema}})
  listFailed(@Query("limit",new DefaultValuePipe(100),ParseIntPipe) limit: number, @Query("after") after?: string) {
    return this.service.listFailed(limit, after);
  }

  @Post(":id/replay")
  @RequireAdminPermission("reconciliation.resolve")
  @ApiCreatedResponse({schema:replayReceiptSchema})
  @ApiConflictResponse({description:"Failed generation no longer matches or original receipt does not match the operator and reason"})
  replay(@Param("id") id:string,@Body() body:DurableJobReplayDto,@Req() request:AuthenticatedRequest) {
    return this.service.replay(id,body,request.user.userId);
  }
}
