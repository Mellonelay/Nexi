import { publicBinaryConfigurationSchema } from "./binary-configuration.schemas";
import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiExtraModels, ApiOkResponse, ApiTags, getSchemaPath } from "@nestjs/swagger";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { BinaryService } from "./binary.service";
import { BinaryPositionResponseDto, BinarySettlementResponseDto, OpenBinaryPositionDto, SettleBinaryPositionDto } from "./binary.dto";

@ApiExtraModels(BinaryPositionResponseDto, BinarySettlementResponseDto)
@ApiTags("Binary Options")
@Controller("binary")
export class BinaryController {
  constructor(private readonly binaryService: BinaryService) {}

  @Get("config")
  @ApiOkResponse({ description: "Available Binary durations and their persisted configuration values.", schema: publicBinaryConfigurationSchema })
  getConfig() {
    return this.binaryService.getConfig();
  }

  @ApiBearerAuth()
  @Post("position")
  @ApiCreatedResponse({ description: "Position accepted using the reviewed configuration version.", schema: { $ref: getSchemaPath(BinaryPositionResponseDto) } })
  @ApiConflictResponse({
    description: "A stale reviewed configuration requires fetching and reviewing current terms. Other guarded conflicts may be unresolved; reconcile the original idempotency key before another submission.",
    schema: {
      type: "object",
      required: ["statusCode", "code", "message"],
      properties: {
        statusCode: { type: "integer", enum: [409] },
        code: { type: "string", enum: ["BINARY_CONFIGURATION_STALE", "BINARY_OPEN_CONFLICT"] },
        message: { type: "string" },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  openPosition(
    @Body() body: OpenBinaryPositionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.binaryService.openPosition(request.user.userId, body);
  }

  @ApiBearerAuth()
  @Post("settle")
  @ApiCreatedResponse({ description: "Settlement result and authoritative position readback.", schema: { $ref: getSchemaPath(BinarySettlementResponseDto) } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  settlePosition(
    @Body() body: SettleBinaryPositionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.binaryService.settlePosition(
      body.positionId,
      request.user.userId,
    );
  }

  @ApiBearerAuth()
  @Get("positions/current")
  @ApiOkResponse({ description: "Current Binary positions with accepted terms and outcome provenance.", schema: { type: "array", items: { $ref: getSchemaPath(BinaryPositionResponseDto) } } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  currentPositions(@Req() request: AuthenticatedRequest) {
    return this.binaryService.getCurrentPositions(request.user.userId);
  }

  @ApiBearerAuth()
  @Get("positions/history")
  @ApiOkResponse({ description: "Historical Binary positions with accepted terms, settlement values, and outcome provenance.", schema: { type: "array", items: { $ref: getSchemaPath(BinaryPositionResponseDto) } } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  history(@Req() request: AuthenticatedRequest) {
    return this.binaryService.getHistory(request.user.userId);
  }
}
