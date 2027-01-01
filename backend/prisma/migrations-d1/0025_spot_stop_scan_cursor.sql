ALTER TABLE "Gate2SpotOrder" ADD COLUMN "triggerScanSequence" TEXT NOT NULL DEFAULT '0';

-- Existing waiting orders begin at the latest accepted canonical observation;
-- historical quotes must not activate an order accepted before this migration.
UPDATE "Gate2SpotOrder"
SET "triggerScanSequence" = COALESCE((
  SELECT latest."sequence"
  FROM "MarketQuoteLatest" latest
  JOIN "MarketPair" pair ON pair."id" = latest."pairId"
  WHERE pair."symbol" = "Gate2SpotOrder"."pair"
), '0')
WHERE "type" = 'STOP' AND "triggeredAt" IS NULL
  AND "status" IN ('OPEN', 'PARTIALLY_FILLED');
