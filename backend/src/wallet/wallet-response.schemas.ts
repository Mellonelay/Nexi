import { wireArray, wireNullableString, wireObject, wireString } from "../common/response-schema";



export const walletResponseSchemas = {
  getCurrencies: wireArray(wireObject({ symbol: wireString, name: wireString, logo: wireNullableString, minDeposit: wireString })),
};
