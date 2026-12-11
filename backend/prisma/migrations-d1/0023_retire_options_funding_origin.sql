-- Only default-valued obsolete markers may be retired. Historical journal JSON is untouched.
-- Execute under the guarded release migrator transaction, never against a running service.
CREATE TEMP TABLE "_nexi_0023_retirement_guard" ("valid" INTEGER NOT NULL CHECK ("valid" = 1));
INSERT INTO "_nexi_0023_retirement_guard" ("valid")
SELECT CASE WHEN EXISTS (SELECT 1 FROM "LedgerAccount" WHERE "syntheticAvailable" IS NOT '0' OR "syntheticLocked" IS NOT '0')
  OR EXISTS (SELECT 1 FROM "Gate2BinaryPosition" WHERE "fundingProvenance" IS NOT 'STANDARD' OR "syntheticStake" IS NOT '0')
  THEN 0 ELSE 1 END;
DROP TABLE "_nexi_0023_retirement_guard";
ALTER TABLE "LedgerAccount" DROP COLUMN "syntheticAvailable";
ALTER TABLE "LedgerAccount" DROP COLUMN "syntheticLocked";
ALTER TABLE "Gate2BinaryPosition" DROP COLUMN "fundingProvenance";
ALTER TABLE "Gate2BinaryPosition" DROP COLUMN "syntheticStake";
