import { wireArray, wireObject, wireString } from "../common/response-schema";



export const miningResponseSchemas = {
  getRewards: wireArray(wireObject({ id: wireString, subscriptionId: wireString, amount: wireString, currency: wireString, rewardedAt: wireString })),
};
