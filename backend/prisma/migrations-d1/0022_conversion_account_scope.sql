-- Historic quotes default to Funding; new accepted quotes retain their selected account.
ALTER TABLE "Gate2ConversionQuote" ADD COLUMN "accountScope" TEXT NOT NULL DEFAULT 'MAIN';
