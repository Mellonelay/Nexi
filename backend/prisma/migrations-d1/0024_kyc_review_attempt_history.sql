-- Additive KYC review-attempt history. The applied 0001 migration remains immutable.
CREATE TABLE "KycReviewAttempt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "parentAttemptId" TEXT,
  "attemptNumber" INTEGER NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "dob" DATETIME NOT NULL,
  "country" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "documentUrl" TEXT NOT NULL,
  "idFront" TEXT,
  "idBack" TEXT,
  "status" TEXT NOT NULL,
  "requestedInformation" TEXT,
  "requestedBy" TEXT,
  "decidedBy" TEXT,
  "decisionReason" TEXT,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "version" INTEGER NOT NULL DEFAULT 0,
  "submittedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id"),
  FOREIGN KEY ("parentAttemptId") REFERENCES "KycReviewAttempt"("id")
);
CREATE UNIQUE INDEX "KycReviewAttempt_userId_attemptNumber_key" ON "KycReviewAttempt"("userId","attemptNumber");
CREATE INDEX "KycReviewAttempt_userId_submittedAt_idx" ON "KycReviewAttempt"("userId","submittedAt");
CREATE INDEX "KycReviewAttempt_parentAttemptId_idx" ON "KycReviewAttempt"("parentAttemptId");
CREATE INDEX "KycReviewAttempt_status_updatedAt_idx" ON "KycReviewAttempt"("status","updatedAt");
CREATE TABLE "KycReviewEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "attemptId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "decision" TEXT,
  "reason" TEXT,
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("attemptId") REFERENCES "KycReviewAttempt"("id"),
  FOREIGN KEY ("userId") REFERENCES "User"("id")
);
CREATE INDEX "KycReviewEvent_attemptId_createdAt_idx" ON "KycReviewEvent"("attemptId","createdAt");
CREATE INDEX "KycReviewEvent_userId_createdAt_idx" ON "KycReviewEvent"("userId","createdAt");
INSERT INTO "KycReviewAttempt" ("id","userId","attemptNumber","firstName","lastName","dob","country","documentType","documentUrl","idFront","idBack","status","requestedInformation","requestedBy","decidedBy","decisionReason","idempotencyKey","submittedAt","createdAt","updatedAt")
SELECT k."id",k."userId",1,k."firstName",k."lastName",k."dob",k."country",k."documentType",k."documentUrl",k."idFront",k."idBack",k."status",
  CASE WHEN k."status"='MORE_INFO_REQUESTED' THEN (SELECT json_extract(a."details",'$.reason') FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION' AND a."target"=k."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1) END,
  CASE WHEN k."status"='MORE_INFO_REQUESTED' THEN (SELECT a."adminId" FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION' AND a."target"=k."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1) END,
  (SELECT a."adminId" FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION' AND a."target"=k."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),
  (SELECT json_extract(a."details",'$.reason') FROM "AdminAuditLog" a WHERE a."action"='KYC_DECISION' AND a."target"=k."id" ORDER BY a."createdAt" DESC,a."id" DESC LIMIT 1),
  'legacy:kyc:' || k."id",k."createdAt",k."createdAt",k."updatedAt" FROM "KYC" k;
INSERT INTO "KycReviewEvent" ("id","attemptId","userId","actorId","actorRole","eventType","decision","reason","idempotencyKey","createdAt")
SELECT a."id", k."id", k."userId", a."adminId", 'ADMIN', 'DECISION', CASE WHEN json_valid(a."details") THEN json_extract(a."details",'$.decision') END, CASE WHEN json_valid(a."details") THEN json_extract(a."details",'$.reason') END, CASE WHEN json_valid(a."details") AND json_extract(a."details",'$.idempotencyKey') IS NOT NULL THEN 'kyc-decision:' || json_extract(a."details",'$.idempotencyKey') ELSE 'legacy:audit:' || a."id" END, a."createdAt"
FROM "AdminAuditLog" a JOIN "KYC" k ON k."id"=a."target" WHERE a."action"='KYC_DECISION';
