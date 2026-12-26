import { wireArray, wireNullableString, wireObject, wireString } from "./common/response-schema";



export const appResponseSchemas = {
  getAllPrices: wireArray(wireObject({ lastPrice: wireNullableString, priceChangePercent: wireNullableString, volume: wireNullableString, high: wireNullableString, low: wireNullableString, provider: wireNullableString, source: wireNullableString, canonicalAssetId: wireNullableString, assetClass: wireNullableString, providerInstrument: wireNullableString, priceType: wireNullableString, observedAt: wireNullableString, freshUntil: wireNullableString, receivedAt: wireNullableString, sequence: wireNullableString, symbol: wireString, displaySymbol: wireString, state: wireString, sessionState: wireString, dataState: wireString, sparkline: { type: "array", items: { type: "number" }, nullable: true }, reason: wireString }, ["lastPrice", "priceChangePercent", "volume", "high", "low", "provider", "source", "canonicalAssetId", "assetClass", "providerInstrument", "priceType", "observedAt", "receivedAt", "sequence", "symbol", "displaySymbol", "state", "sessionState", "dataState", "sparkline"])),
};
