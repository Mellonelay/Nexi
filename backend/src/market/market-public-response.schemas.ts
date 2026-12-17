import { wireArray, wireBoolean, wireNullableString, wireObject, wireString } from "../common/response-schema";



export const market_publicResponseSchemas = {
  listAssets: wireArray(wireObject({ id: wireString, symbol: wireString, displaySymbol: wireString, displayName: wireString, category: wireString, status: wireString, baseAsset: wireString, quoteAsset: wireString, assetClass: wireString, canonicalAssetId: wireNullableString, spotAvailable: wireBoolean, marginAvailable: wireBoolean })),
  trades: wireArray(wireObject({ id: wireString, pair: wireString, price: wireString, amount: wireString, executedAt: wireString, side: wireString, provider: wireString, source: wireString })),
};
