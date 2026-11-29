import 'reflect-metadata';
import { BinarySettlementScheduler } from '../../src/binary/binary-settlement.scheduler';
import { EventOutboxScheduler } from '../../src/events/event-outbox.scheduler';

const cronOptions = (owner: object, method: string) =>
  Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', (owner as Record<string, (...args: unknown[]) => unknown>)[method]);

describe('scheduled single-flight ownership', () => {
  it.each([
    [BinarySettlementScheduler, 'settleExpiredPositions'],
    [EventOutboxScheduler, 'publishPending'],
  ])('%s prevents overlapping cron invocations', (scheduler, method) => {
    expect(cronOptions(scheduler.prototype, method as string)).toMatchObject({ waitForCompletion: true });
  });
});
