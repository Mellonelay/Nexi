import { wireInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";

const getMyStatusSchema = wireObject({ status: wireString, submittedAt: wireNullableString, updatedAt: wireNullableString, requestedInformation: wireNullableString, attemptNumber: wireInteger }, ["status"]);

export const kycResponseSchemas = {
  getMyStatus: getMyStatusSchema,
  getStatus: getMyStatusSchema,
};
