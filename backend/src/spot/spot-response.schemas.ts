import { wireArray, wireNullableString, wireObject, wireString } from "../common/response-schema";

const bidsItemSchema = wireObject({ orderId: wireString, price: wireNullableString, amount: wireString });

const bidsSchema = wireArray(bidsItemSchema);

export const spotResponseSchemas = {
  getOrderBook: wireObject({ pair: wireString, bids: bidsSchema, asks: bidsSchema, state: { type: "string", enum: ["LIVE", "UNAVAILABLE"] }, source: { type: "string", enum: ["nexi-internal-spot"] } }),
};
