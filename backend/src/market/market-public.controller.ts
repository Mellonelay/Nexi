import { market_publicResponseSchemas } from "./market-public-response.schemas";
import { BadRequestException, Controller, Get, NotFoundException, Query, Param, ServiceUnavailableException } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { MarketAuthorityService } from './market-authority.service';
import { MarketProviderRouterService } from './market-provider-router.service';
import { MarketAssetMetadataService } from './market-asset-metadata.service';
import { MarketDepthResponseDto } from './market-depth.dto';

@ApiTags('Market Data')
@Controller('market')
export class MarketPublicController {
  constructor(
    private readonly authority: MarketAuthorityService,
    private readonly providers: MarketProviderRouterService,
    private readonly metadata: MarketAssetMetadataService,
  ) {}

  @Get('assets')
  @ApiOkResponse({ schema: market_publicResponseSchemas.listAssets })
  listAssets() { return this.authority.getAssets(); }

  @Get('assets/:symbol')
  @ApiOkResponse({
    description: 'Canonical market asset with current provider-derived metadata.',
    schema: {
      type: 'object',
      required: ['id', 'symbol', 'displaySymbol', 'displayName', 'category', 'status', 'baseAsset', 'quoteAsset', 'canonicalAssetId', 'assetClass', 'spotAvailable', 'marginAvailable', 'details'],
      properties: {
        id: { type: 'string' },
        symbol: { type: 'string' },
        displaySymbol: { type: 'string' },
        displayName: { type: 'string' },
        category: { type: 'string', enum: ['crypto', 'stock', 'forex', 'metal'] },
        status: { type: 'string', enum: ['ACTIVE'] },
        baseAsset: { type: 'string' },
        quoteAsset: { type: 'string' },
        canonicalAssetId: { type: 'string', nullable: true },
        assetClass: { type: 'string' },
        spotAvailable: { type: 'boolean' },
        marginAvailable: { type: 'boolean' },
        details: {
          type: 'object',
          required: ['symbol', 'category', 'status', 'refreshedAt', 'expiresAt', 'provenance'],
          properties: {
            symbol: { type: 'string' },
            category: { type: 'string', enum: ['crypto', 'stock', 'forex', 'metal'] },
            status: { type: 'string', enum: ['FRESH', 'PARTIAL', 'STALE'] },
            refreshedAt: { type: 'string', format: 'date-time' },
            expiresAt: { type: 'string', format: 'date-time' },
            provenance: {
              type: 'array',
              items: {
                type: 'object',
                required: ['provider', 'url'],
                properties: {
                  provider: { type: 'string' },
                  url: { type: 'string', format: 'uri' },
                  checkedAt: { type: 'string', format: 'date-time' },
                  verifiedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
          additionalProperties: true,
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'The requested market symbol is invalid.' })
  @ApiNotFoundResponse({ description: 'The canonical market asset is unavailable.' })
  async getAsset(@Param('symbol') symbol: string) {
    const normalized = symbol.trim().toUpperCase().replace(/\.US\/USDT$/, 'USDT').replaceAll('/', '').replaceAll('.', '');
    if (!/^[A-Z0-9]{2,24}$/.test(normalized)) throw new BadRequestException('Market symbol is invalid');
    const asset = await this.authority.getAsset(symbol);
    if (!asset) throw new NotFoundException('Market asset is unavailable');
    return { ...asset, details: await this.metadata.getProfile(asset) };
  }

  @Get('provider-state')
  @ApiOkResponse({
    description: 'Provider configuration and runtime activation, not per-instrument quote freshness.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        required: ['key', 'displayName', 'status', 'priority', 'runtimeActive', 'capabilities', 'symbols'],
        properties: {
          key: { type: 'string' },
          displayName: { type: 'string' },
          status: { type: 'string' },
          priority: { type: 'integer' },
          runtimeActive: { type: 'boolean' },
          capabilities: {
            type: 'object',
            required: ['quotes', 'klines', 'trades', 'depth'],
            properties: {
              quotes: { type: 'boolean' }, klines: { type: 'boolean' },
              trades: { type: 'boolean' }, depth: { type: 'boolean' },
            },
          },
          symbols: {
            type: 'array', items: {
              type: 'object', required: ['symbol', 'providerSymbol'],
              properties: { symbol: { type: 'string' }, providerSymbol: { type: 'string' } },
            },
          },
        },
      },
    },
  })
  providerState() { return this.providers.currentStatus(); }

  @Get('depth')
  @ApiOkResponse({ type: MarketDepthResponseDto, description: 'Provider-sourced reference market depth. Price metadata does not define NEXI execution constraints.' })
  @ApiQuery({ name: 'symbol', required: false, description: 'Instrument symbol; provide either symbol or pair.' })
  @ApiQuery({ name: 'pair', required: false, description: 'Alternative to symbol.' })
  @ApiQuery({ name: 'limit', required: false, description: 'Depth levels, 1–100; defaults to 20.' })
  async depth(@Query('symbol') symbol?: string, @Query('pair') pair?: string, @Query('limit') limitInput?: string) {
    const instrument = this.requiredInstrument(symbol ?? pair);
    const limit = this.boundedLimit(limitInput, 20, 100);
    const depth = await this.providers.fetchDepth(instrument, limit);
    if (!depth) throw new ServiceUnavailableException({ state: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' });
    return depth;
  }

  @Get('trades')
  @ApiQuery({ name: 'symbol', required: false, description: 'Instrument symbol; provide either symbol or pair.' })
  @ApiQuery({ name: 'pair', required: false, description: 'Alternative to symbol.' })
  @ApiQuery({ name: 'fromId', required: false, schema: { type: 'string', pattern: '^[1-9][0-9]{0,15}$' },
    description: 'Optional inclusive Binance raw trade ID for bounded gap recovery.' })
  @ApiQuery({ name: 'limit', required: false, description: 'Recent trades, 1–100; defaults to 50.' })
  @ApiOkResponse({ schema: market_publicResponseSchemas.trades })
  async trades(@Query('symbol') symbol?: string, @Query('pair') pair?: string, @Query('limit') limitInput?: string, @Query('fromId') fromId?: string) {
    const instrument = this.requiredInstrument(symbol ?? pair);
    const limit = this.boundedLimit(limitInput, 50, 100);
    if (fromId !== undefined) {
      const sequence = Number(fromId);
      if (!/^[1-9][0-9]{0,15}$/.test(fromId) || !Number.isSafeInteger(sequence) || sequence > Number.MAX_SAFE_INTEGER - (limit - 1)) {
        throw new BadRequestException('fromId must be a positive safe Binance raw trade ID');
      }
      const recovered = await this.providers.fetchTradeGap(instrument, sequence, limit);
      if (!recovered) throw new ServiceUnavailableException({ state: 'UNAVAILABLE', reason: 'TRADE_GAP_RECOVERY_UNAVAILABLE' });
      return recovered;
    }
    const trades = await this.providers.fetchTrades(instrument, limit);
    if (!trades) throw new ServiceUnavailableException({ state: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' });
    return trades;
  }

  private requiredInstrument(value?: string): string {
    const normalized = value?.trim().toUpperCase().replaceAll('/', '');
    if (!normalized || !/^[A-Z0-9]{5,24}$/.test(normalized)) throw new BadRequestException('symbol or pair is required');
    return normalized;
  }

  private boundedLimit(value: string | undefined, fallback: number, max: number): number {
    if (value === undefined) return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) throw new BadRequestException(`limit must be between 1 and ${max}`);
    return parsed;
  }
}
