-- Additive source migration. Existing BINARY balances remain unclassified/standard.
ALTER TABLE "LedgerAccount" ADD COLUMN "syntheticAvailable" TEXT NOT NULL DEFAULT '0';
ALTER TABLE "LedgerAccount" ADD COLUMN "syntheticLocked" TEXT NOT NULL DEFAULT '0';
ALTER TABLE "Gate2BinaryPosition" ADD COLUMN "fundingProvenance" TEXT NOT NULL DEFAULT 'STANDARD';
ALTER TABLE "Gate2BinaryPosition" ADD COLUMN "syntheticStake" TEXT NOT NULL DEFAULT '0';
