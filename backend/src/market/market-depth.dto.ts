import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MarketReferencePriceFormatDto } from './market-kline.dto';

export class MarketDepthLevelDto {
  @ApiProperty() orderId!: string;
  @ApiProperty({ description: 'Provider reference price; not a NEXI executable order price.' }) price!: string;
  @ApiProperty() amount!: string;
}

export class MarketDepthResponseDto {
  @ApiProperty() pair!: string;
  @ApiProperty({ type: 'integer' }) lastUpdateId!: number;
  @ApiProperty({ type: [MarketDepthLevelDto] }) bids!: MarketDepthLevelDto[];
  @ApiProperty({ type: [MarketDepthLevelDto] }) asks!: MarketDepthLevelDto[];
  @ApiProperty({ enum: ['LIVE', 'UNAVAILABLE'] }) state!: 'LIVE' | 'UNAVAILABLE';
  @ApiProperty() provider!: string;
  @ApiProperty() source!: string;
  @ApiProperty({ nullable: true, format: 'date-time' }) observedAt!: string | null;
  @ApiPropertyOptional({ type: MarketReferencePriceFormatDto }) referencePriceFormat?: MarketReferencePriceFormatDto;
}
