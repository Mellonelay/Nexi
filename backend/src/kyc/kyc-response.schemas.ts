import { wireInteger, wireNullableString, wireObject, wireString } from "../common/response-schema";

const publicKycStatus = {
  status: { ...wireString, enum: ["NOT_SUBMITTED", "PENDING", "MORE_INFO_REQUESTED", "APPROVED", "REJECTED"] },
  submittedAt: { ...wireNullableString, format: "date-time" },
  updatedAt: { ...wireNullableString, format: "date-time" },
  requestedInformation: {
    ...wireNullableString,
    description: "Private request explanation visible only to the authenticated account.",
  },
  attemptNumber: { ...wireInteger, minimum: 1 },
};

const getMyStatusSchema = wireObject(publicKycStatus, ["status"], false);

export const kycResponseSchemas = {
  submit: wireObject(publicKycStatus, Object.keys(publicKycStatus), false),
  getMyStatus: getMyStatusSchema,
  getStatus: getMyStatusSchema,
};
