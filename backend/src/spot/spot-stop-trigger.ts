import { randomUUID } from 'node:crypto';
import { financialDecimal } from '../financial/exact-financial-decimal';
import type { SqliteBridgeBatchStatement } from '../sqlite/sqlite-bridge.service';

export function spotStopThresholdReached(side: string, stopPrice: string, observedPrice: string): boolean {
  const price = financialDecimal(observedPrice);
  const stop = financialDecimal(stopPrice);
  return side === 'BUY' ? price.gte(stop) : side === 'SELL' && price.lte(stop);
}

export function spotStopTriggerStatements(input: {
  orderId: string; userId: string; quoteId: string; pairId: string; provider: string;
  source: string; sequence: string; price: string; observedAt: string; staleAfterMs: number; afterSequence: string;
}): [SqliteBridgeBatchStatement, SqliteBridgeBatchStatement] {
  const { orderId, userId, quoteId, pairId, provider, source, sequence, price, observedAt, staleAfterMs, afterSequence } = input;
  return [
    {
      sql: `UPDATE "Gate2SpotOrder" SET "triggeredAt"=strftime('%Y-%m-%d %H:%M:%f','now'),
              "triggerQuoteId"=?,"triggerProvider"=?,"triggerSource"=?,
              "triggerObservedAt"=?,"triggerSequence"=?,"updatedAt"=strftime('%Y-%m-%d %H:%M:%f','now')
            WHERE "id"=? AND "userId"=? AND "type"='STOP' AND "reserveScope"='SPOT'
              AND "status" IN ('OPEN','PARTIALLY_FILLED') AND "triggeredAt" IS NULL
              AND CAST("triggerScanSequence" AS INTEGER)=CAST(? AS INTEGER)
              AND EXISTS (SELECT 1 FROM "MarketQuoteSnapshot" s JOIN "MarketPair" p ON p."id"=s."pairId"
                WHERE s."id"=? AND s."pairId"=? AND p."symbol"="Gate2SpotOrder"."pair"
                  AND s."sequence"=? AND s."provider"=? AND s."source"=? AND s."price"=? AND s."observedAt"=?
                  AND CAST(s."sequence" AS INTEGER)>CAST("Gate2SpotOrder"."triggerScanSequence" AS INTEGER)
                  AND julianday(s."observedAt")>julianday("Gate2SpotOrder"."createdAt")
                  AND julianday(s."receivedAt")>=julianday(s."observedAt")
                  AND julianday(s."receivedAt")<=julianday(s."observedAt")+(?/86400000.0))
            RETURNING "id"`,
      params: [quoteId, provider, source, observedAt, sequence, orderId, userId,
        afterSequence, quoteId, pairId, sequence, provider, source, price, observedAt, staleAfterMs],
    },
    {
      sql: `INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","attempts","createdAt","updatedAt")
           SELECT ?,?,'SPOT_ORDER',?,'SPOT_ORDER_TRIGGERED',1,?,?,'PENDING',CURRENT_TIMESTAMP,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
           WHERE changes()=1 AND EXISTS (SELECT 1 FROM "Gate2SpotOrder" WHERE "id"=? AND "userId"=? AND "triggerQuoteId"=?)`,
      params: [randomUUID(), `event:spot:trigger:${orderId}`, orderId, orderId,
        JSON.stringify({ userId, orderId, quoteId, provider, source, sequence, observedAt, price }),
        orderId, userId, quoteId],
    },
  ];
}

export function spotStopCheckpointStatement(input: {
  orderId: string; userId: string; afterSequence: string; throughSequence: string;
}): SqliteBridgeBatchStatement {
  return {
    sql: `UPDATE "Gate2SpotOrder" SET "triggerScanSequence"=?,"updatedAt"=strftime('%Y-%m-%d %H:%M:%f','now')
      WHERE "id"=? AND "userId"=? AND "type"='STOP' AND "reserveScope"='SPOT'
        AND "status" IN ('OPEN','PARTIALLY_FILLED') AND "triggeredAt" IS NULL
        AND CAST("triggerScanSequence" AS INTEGER)=CAST(? AS INTEGER)
        AND CAST(? AS INTEGER)>CAST("triggerScanSequence" AS INTEGER)
        AND EXISTS (SELECT 1 FROM "MarketQuoteSnapshot" s JOIN "MarketPair" p ON p."id"=s."pairId"
          WHERE p."symbol"="Gate2SpotOrder"."pair" AND CAST(s."sequence" AS INTEGER)=CAST(? AS INTEGER))
      RETURNING "id"`,
    params: [input.throughSequence, input.orderId, input.userId, input.afterSequence, input.throughSequence, input.throughSequence],
  };
}
