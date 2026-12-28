import { financial_operationsResponseSchemas } from "./financial-operations-response.schemas";
import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBadRequestResponse, ApiBearerAuth, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiExtraModels, ApiForbiddenResponse, ApiNotFoundResponse, ApiOkResponse, ApiQuery, ApiTags, getSchemaPath } from "@nestjs/swagger";
import { Role } from "../prisma/sqlite-client";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AuthService } from "../auth/auth.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { RequireAdminPermission } from "../admin/admin-permission.decorator";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { FinancialOperationsService } from "./financial-operations.service";
import {
  DepositClaimDto,
  DepositProofAuthorizationDto,
  DepositProofIntentDto,
  Gate2ConversionAcceptDto,
  Gate2ConversionQuoteDto,
  Gate2TransferDto,
  WalletAccountTransferDto,
  Gate2WithdrawalDto,
  Gate2WithdrawalReviewDto,
} from "./financial-operations.dto";

const withdrawalDecisionResponseSchema = (state: "APPROVED" | "REJECTED") => ({
  type: "object",
  required: ["withdrawal", "replayed", "auditId"],
  properties: {
    withdrawal: {
      type: "object",
      description: `Persisted withdrawal in the ${state} state.`,
      additionalProperties: true,
    },
    replayed: {
      type: "boolean",
      description: "True when the original idempotent decision receipt is returned without repeating its accounting effect.",
    },
    auditId: {
      type: "string",
      nullable: true,
      description: "Persisted AdminAuditLog receipt identifier, when available.",
    },
  },
});

const conversionQuoteResponseSchema = {
  type: "object",
  required: ["id", "userId", "accountScope", "fromAsset", "toAsset", "inputAmount", "rate", "outputAmount", "provider", "source", "evidenceId", "configurationVersion", "expiresAt", "state", "quoteKey", "acceptanceKey", "conversionRef", "createdAt", "updatedAt"],
  properties: {
    id: { type: "string" }, userId: { type: "string" }, accountScope: { type: "string", enum: ["MAIN", "SPOT"] }, fromAsset: { type: "string" }, toAsset: { type: "string" },
    inputAmount: { type: "string" }, rate: { type: "string" }, outputAmount: { type: "string" },
    provider: { type: "string" }, source: { type: "string" }, evidenceId: { type: "string" },
    configurationVersion: { type: "integer" }, expiresAt: { type: "string", format: "date-time" },
    state: { type: "string", enum: ["OPEN", "ACCEPTED", "EXPIRED", "REJECTED"] }, quoteKey: { type: "string" },
    acceptanceKey: { type: "string", nullable: true }, conversionRef: { type: "string", nullable: true },
    createdAt: { type: "string" }, updatedAt: { type: "string" },
  },
};

@ApiTags("Financial Operations")
@Controller("financial")
export class FinancialOperationsController {
  constructor(
    private readonly financial: FinancialOperationsService,
    private readonly authService: AuthService,
  ) {}

  @ApiBearerAuth()
  @ApiOkResponse({
    description: "Configured withdrawal assets and networks with current limits and fee percentages. Read-only.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["asset", "network", "networkName", "minWithdrawal", "maxWithdrawal", "withdrawalFeePercent"],
        properties: {
          asset: { type: "string" },
          network: { type: "string" },
          networkName: { type: "string" },
          minWithdrawal: { type: "string" },
          maxWithdrawal: { type: "string" },
          withdrawalFeePercent: { type: "string", description: "Percentage points: 2 means 2% of the requested asset amount. Round the fee down to 18 fractional digits." },
        },
      },
    },
  })
  @Get("withdrawal-capabilities")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  withdrawalCapabilities() {
    return this.financial.getWithdrawalCapabilities();
  }

  @ApiBearerAuth()
  @Post("withdrawals")
  @ApiCreatedResponse({
    description: "Submits a withdrawal request and reserves the requested amount plus the configured percentage fee while it is pending Admin review. Approval records the final internal deduction; it does not send an external blockchain payment.",
    schema: {
      type: "object",
      required: ["withdrawal", "replayed"],
      properties: {
        withdrawal: {
          type: "object",
          required: ["id", "userId", "asset", "network", "address", "amount", "fee", "reservedAmount", "state", "requestKey", "reserveKey", "createdAt", "updatedAt"],
          properties: {
            id: { type: "string" },
            userId: { type: "string" },
            asset: { type: "string" },
            network: { type: "string" },
            address: { type: "string" },
            amount: { type: "string" },
            fee: { type: "string" },
            reservedAmount: { type: "string" },
            state: { type: "string", enum: ["PENDING_REVIEW", "ADDITIONAL_REVIEW", "REJECTED", "APPROVED", "SETTLED", "FAILED"] },
            requestKey: { type: "string" },
            reserveKey: { type: "string" },
            reviewReason: { type: "string", nullable: true },
            txHash: { type: "string", nullable: true, description: "Legacy readback only." },
            providerState: { type: "string", nullable: true, description: "Legacy readback only." },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        replayed: { type: "boolean" },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  async requestWithdrawal(
    @Body() body: Gate2WithdrawalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.authService.verifySensitiveAction(
      request.user.userId,
      body.securityPassword,
      body.mfaToken,
    );
    return this.financial.requestWithdrawal(request.user.userId, {
      asset: body.asset,
      network: body.network,
      address: body.address,
      amount: body.amount,
      reviewedFee: body.reviewedFee,
      idempotencyKey: body.idempotencyKey,
    });
  }

  @ApiBearerAuth()
  @Post("account-transfers")
  @ApiCreatedResponse({
    description: "Ledger-backed account transfer and authoritative post-transfer balances.",
    schema: {
      type: "object",
      required: ["transfer", "balances", "postings", "replayed"],
      properties: {
        transfer: {
          type: "object",
          required: ["asset", "amount", "sourceScope", "destinationScope", "sourceAccountId", "destinationAccountId"],
          properties: {
            asset: { type: "string" }, amount: { type: "string" },
            sourceScope: { type: "string" }, destinationScope: { type: "string" },
            sourceAccountId: { type: "string" }, destinationAccountId: { type: "string" },
          },
        },
        balances: {
          type: "object",
          required: ["source", "destination"],
          properties: {
            source: { type: "object", required: ["available", "locked", "total"], properties: { available: { type: "string" }, locked: { type: "string" }, total: { type: "string" } } },
            destination: { type: "object", required: ["available", "locked", "total"], properties: { available: { type: "string" }, locked: { type: "string" }, total: { type: "string" } } },
          },
        },
        postings: {
          type: "object",
          required: ["debitPostingId", "creditPostingId", "replayed"],
          properties: { debitPostingId: { type: "string" }, creditPostingId: { type: "string" }, replayed: { type: "boolean" } },
        },
        replayed: { type: "boolean" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "Invalid account scopes, asset, amount, or idempotency key." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  transferBetweenAccounts(
    @Body() body: WalletAccountTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.transferBetweenAccounts(request.user.userId, body);
  }

  @ApiBearerAuth()
  // The durable transfer service accepts exactly one recipient identity.
  // Keep the executable OpenAPI wire contract as strict as that source guard.
  @ApiBody({
    schema: {
      allOf: [
        { $ref: getSchemaPath(Gate2TransferDto) },
        {
          oneOf: [
            { required: ["toUserId"], not: { required: ["toUserCode"] } },
            { required: ["toUserCode"], not: { required: ["toUserId"] } },
          ],
        },
      ],
    },
  })
  @ApiCreatedResponse({
    description: "Internal transfer receipt. Exact idempotent replays omit the optional postings object.",
    schema: {
      type: "object",
      required: ["transfer", "replayed"],
      properties: {
        transfer: {
          type: "object",
          required: ["id", "fromUserId", "toUserId", "asset", "amount", "idempotencyKey", "debitPostingId", "creditPostingId", "createdAt"],
          properties: {
            id: { type: "string" },
            fromUserId: { type: "string" },
            toUserId: { type: "string" },
            asset: { type: "string" },
            amount: { type: "string" },
            idempotencyKey: { type: "string" },
            debitPostingId: { type: "string" },
            creditPostingId: { type: "string" },
            createdAt: { type: "string", format: "date-time" },
          },
        },
        postings: {
          type: "object",
          required: ["debitPostingId", "creditPostingId", "replayed"],
          properties: {
            debitPostingId: { type: "string" },
            creditPostingId: { type: "string" },
            replayed: { type: "boolean" },
          },
        },
        replayed: { type: "boolean" },
      },
    },
  })
  @ApiExtraModels(Gate2TransferDto)
  @Post("transfers")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  transfer(
    @Body() body: Gate2TransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.transfer(request.user.userId, body);
  }

  @ApiBearerAuth()
  @Get("conversion/pairs")
  @ApiOkResponse({
    description: "Authenticated, read-only conversion pairs eligible under current backend configuration and fresh market quotes.",
    schema: {
      type: "object",
      required: ["pairs"],
      properties: {
        pairs: {
          type: "array",
          items: {
            type: "object",
            required: ["from", "to", "source"],
            properties: {
              from: { type: "string" },
              to: { type: "string" },
              source: { type: "string", enum: ["CONFIGURED", "MARKET"] },
            },
          },
        },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  conversionPairs() {
    return this.financial.getConversionPairs();
  }

  @ApiBearerAuth()
  @Post("conversion/quote")
  @ApiCreatedResponse({
    description: "Persisted conversion quote; quoteKey retries return the same quote.",
    schema: { type: "object", required: ["quote", "replayed"], properties: { quote: conversionQuoteResponseSchema, replayed: { type: "boolean" } } },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  quote(
    @Body() body: Gate2ConversionQuoteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.createConversionQuote(request.user.userId, body);
  }

  @ApiBearerAuth()
  @Post("conversion/accept")
  @ApiCreatedResponse({
    description: "Accepted persisted quote; replayed is true only for the original acceptance key.",
    schema: {
      type: "object",
      required: ["quote", "replayed"],
      properties: {
        quote: conversionQuoteResponseSchema,
        replayed: { type: "boolean" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "Quote expired, already accepted under another key, or not eligible for acceptance." })
  @ApiNotFoundResponse({ description: "Conversion quote not found." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  accept(
    @Body() body: Gate2ConversionAcceptDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.acceptConversion(
      request.user.userId,
      body.quoteId,
      body.acceptanceKey,
      body.accountScope,
    );
  }

  @ApiBearerAuth()
  @Post("conversion/acceptance-status")
  @ApiCreatedResponse({ description: "Reconciles the original conversion acceptance; only durably expires an unaccepted quote, does not execute conversion.", schema: {
    type: "object", required: ["quoteId", "accountScope", "acceptanceKey", "state"], properties: {
      quoteId: { type: "string" }, accountScope: { type: "string", enum: ["MAIN", "SPOT"] }, acceptanceKey: { type: "string" },
      state: { type: "string", enum: ["ACCEPTED", "EXPIRED_UNACCEPTED", "UNRESOLVED"] },
    },
  } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  conversionAcceptanceStatus(@Body() body: Gate2ConversionAcceptDto, @Req() request: AuthenticatedRequest) {
    return this.financial.conversionAcceptanceStatus(request.user.userId, body.quoteId, body.acceptanceKey, body.accountScope);
  }

  @ApiBearerAuth()
  @Get("deposits")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: financial_operationsResponseSchemas.deposits })
  deposits(@Req() request: AuthenticatedRequest) {
    return this.financial.getDeposits(request.user.userId);
  }

  @ApiOkResponse({
    description: "Active Admin-configured deposit destinations for manual receipt claims and review.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["asset", "network", "depositAddressId", "address", "minDeposit"],
        properties: {
          asset: { type: "string" },
          assetName: { type: "string", nullable: true },
          assetLogo: { type: "string", nullable: true },
          network: { type: "string" },
          networkName: { type: "string", nullable: true },
          depositAddressId: { type: "string" },
          address: { type: "string" },
          label: { type: "string", nullable: true },
          minDeposit: { type: "string" },
          confirmationCount: { type: "integer", nullable: true },
          decimals: { type: "integer", nullable: true },
          notice: { type: "string", nullable: true },
          instructions: { type: "string", nullable: true },
        },
      },
    },
  })
  @Get("deposit-destinations")
  getDepositDestinations() {
    return this.financial.getDepositDestinations();
  }

  @ApiBearerAuth()
  @Post("deposit-proof-intents")
  @ApiCreatedResponse({ description: "Upload intent for a private deposit proof image.", schema: { type: "object", required: ["key", "uploadPath", "contentType", "maxBytes"], properties: {
    key: { type: "string" }, uploadPath: { type: "string" }, contentType: { type: "string", enum: ["image/png", "image/jpeg", "image/webp", "image/gif"] }, maxBytes: { type: "integer", maximum: 10485760 },
  } } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  createDepositProofIntent(
    @Body() body: DepositProofIntentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.createDepositProofIntent(
      request.user.userId,
      body.contentType,
      body.byteSize,
    );
  }

  @ApiBearerAuth()
  @Post("deposit-proof-upload/authorize")
  @ApiCreatedResponse({ schema: { type: "object", required: ["authorized", "key"], properties: { authorized: { type: "boolean", enum: [true] }, key: { type: "string" } } } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  authorizeDepositProofUpload(
    @Body() body: DepositProofAuthorizationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.authorizeDepositProofUpload(
      request.user.userId,
      body.key,
    );
  }

  @ApiBearerAuth()
  @Post("deposit-claims")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({
    description: "Deposit claim created or replayed for the authenticated user.",
    schema: {
      type: "object",
      required: ["depositRequestId", "status", "claim", "replayed"],
      properties: {
        depositRequestId: { type: "string" },
        status: { type: "string", enum: ["PENDING_REVIEW", "APPROVED", "REJECTED", "CREDITED", "FAILED"] },
        claim: {
          type: "object",
          required: ["id", "userId", "asset", "network", "depositAddressId", "destinationAddressSnapshot", "claimedAmount", "proofObjectKey", "proofContentType", "proofByteSize", "txHash", "state", "idempotencyKey", "submittedAt", "reviewedAt", "reviewedBy", "reviewReason", "creditedLedgerPostingId", "linkedObservedDepositId", "replayed"],
          properties: {
            id: { type: "string" },
            userId: { type: "string" },
            asset: { type: "string" },
            network: { type: "string" },
            depositAddressId: { type: "string", nullable: true },
            destinationAddressSnapshot: { type: "string" },
            claimedAmount: { type: "string" },
            proofObjectKey: { type: "string" },
            proofContentType: { type: "string", nullable: true },
            proofByteSize: { type: "integer", nullable: true },
            txHash: { type: "string", nullable: true },
            state: { type: "string", enum: ["PENDING_REVIEW", "APPROVED", "REJECTED", "CREDITED", "FAILED"] },
            idempotencyKey: { type: "string" },
            submittedAt: { type: "string", format: "date-time" },
            reviewedAt: { type: "string", format: "date-time", nullable: true },
            reviewedBy: { type: "string", nullable: true },
            reviewReason: { type: "string", nullable: true },
            creditedLedgerPostingId: { type: "string", nullable: true },
            linkedObservedDepositId: { type: "string", nullable: true },
            replayed: { type: "boolean" },
          },
        },
        replayed: { type: "boolean" },
      },
    },
  })
  submitDepositClaim(
    @Body() body: DepositClaimDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.submitDepositClaim(request.user.userId, body);
  }

  @ApiBearerAuth()
  @Get("deposit-claims")
  @ApiQuery({ name: "idempotencyKey", required: false, type: String, description: "Exact owned claim key; filter before result limit." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: financial_operationsResponseSchemas.getDepositClaims })
  getDepositClaims(@Req() request: AuthenticatedRequest, @Query("idempotencyKey") idempotencyKey?: string) {
    return this.financial.getDepositClaims(request.user.userId, idempotencyKey);
  }

  @ApiBearerAuth()
  @Get("withdrawals")
  @ApiQuery({ name: "requestKey", required: false, type: String, description: "Exact owned withdrawal request key; filter before result limit." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: financial_operationsResponseSchemas.withdrawals })
  withdrawals(@Req() request: AuthenticatedRequest, @Query("requestKey") requestKey?: string) {
    return this.financial.getWithdrawals(request.user.userId, requestKey);
  }

  @ApiBearerAuth()
  @Get("wallet-transfer-capabilities")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({
    description: "Assets eligible for same-user transfers by Wallet account. Balances are not included.",
    schema: { type: "array", items: { type: "object", required: ["scope", "assets"], properties: {
      scope: { type: "string", enum: ["MAIN", "SPOT", "MARGIN", "BINARY", "FINANCE"] },
      assets: { type: "array", items: { type: "string" } },
      sourceAssets: { type: "array", items: { type: "string" } },
      destinationAssets: { type: "array", items: { type: "string" } },
    } } },
  })
  walletTransferCapabilities(@Req() request: AuthenticatedRequest) {
    return this.financial.getWalletTransferCapabilities(request.user.userId);
  }

  @ApiBearerAuth()
  @Get("transfers")
  @ApiQuery({ name: "idempotencyKey", required: false, type: String, description: "Exact owned transfer key; filter before result limit." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: financial_operationsResponseSchemas.transfers })
  transfers(@Req() request: AuthenticatedRequest, @Query("idempotencyKey") idempotencyKey?: string) {
    return this.financial.getTransfers(request.user.userId, idempotencyKey);
  }

  @ApiBearerAuth()
  @Post("admin/withdrawals/approve")
  @ApiCreatedResponse({
    description: "Approved withdrawal and audit receipt. A replay reports the original decision without a second internal debit; approval does not confirm an external blockchain payment.",
    schema: withdrawalDecisionResponseSchema("APPROVED"),
  })
  @ApiBadRequestResponse({ description: "The review reason is invalid or conflicts with the original decision." })
  @ApiForbiddenResponse({ description: "The Admin principal lacks the required role." })
  @ApiNotFoundResponse({ description: "Withdrawal request not found." })
  @ApiConflictResponse({ description: "The request is not actionable or its internal approval posting cannot be established." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("withdrawals.approve")
  approve(
    @Body() body: Gate2WithdrawalReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.approveWithdrawal(
      body.withdrawalId,
      body.reason,
      request.user.userId,
    );
  }

  @ApiBearerAuth()
  @Post("admin/withdrawals/reject")
  @ApiCreatedResponse({
    description: "Rejected withdrawal and audit receipt. A replay reports the original decision without repeating the reservation release; rejection does not report or require an external payment.",
    schema: withdrawalDecisionResponseSchema("REJECTED"),
  })
  @ApiBadRequestResponse({ description: "The rejection reason is invalid or conflicts with the original decision." })
  @ApiForbiddenResponse({ description: "The Admin principal lacks the required role." })
  @ApiNotFoundResponse({ description: "Withdrawal request not found." })
  @ApiConflictResponse({ description: "The request is not actionable or its original reservation release cannot be established." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("withdrawals.approve")
  reject(
    @Body() body: Gate2WithdrawalReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.financial.rejectWithdrawal(
      body.withdrawalId,
      body.reason,
      request.user.userId,
    );
  }
}
