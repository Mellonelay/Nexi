import { randomUUID } from 'node:crypto';
import type { Queue } from 'bullmq';
import { isNexiEventEnvelope, type NexiEventEnvelope } from '../events/event-envelope';
import { type LocalDurableJob, LocalDurableJobStore } from './local-durable-job.store';

/** SQLite owns pending/retry/completion state; BullMQ6 Redis is a wake-up transport.
 * Queue job IDs include the durable attempt generation. A lost/completed old
 * transport job cannot suppress a later SQLite recovery dispatch.
 * Consumers MUST preserve original domain idempotency keys for external effects.
 * Sources: https://docs.bullmq.io/guide/queues/ and https://docs.bullmq.io/guide/connections
 * Retry policy matches deployed Worker queue handler (2^min(attempts,7) seconds, cap300).
 */
export class DurableQueueTransport {
  private after?: Pick<LocalDurableJob, 'availableAt'|'id'>;
  constructor(
    private readonly store: LocalDurableJobStore,
    private readonly queues: Record<string, Queue>,
    private readonly execute: (envelope: NexiEventEnvelope, context: LocalDurableJob) => Promise<void>,
    private readonly clock = Date.now,
  ) {}

  async accept(queue: string, key: string, envelope: unknown): Promise<{id: string; replayed: boolean}> {
    if (!this.queues[queue]) throw new Error('Unconfigured durable queue');
    if (!isNexiEventEnvelope(envelope)) throw new Error('Invalid queue envelope');
    // Successful durable storage is acceptance, even if Valkey is unavailable.
    return this.store.record(queue, key, envelope, this.clock());
  }

  async dispatchPending(): Promise<{dispatched: number; deferred: number}> {
    const receipt = {dispatched:0, deferred:0};
    let rows = await this.store.pending(this.clock(), 10, this.after);
    // Rotate bounded keyset pages so retained or busy older wakeups cannot
    // indefinitely hide later eligible journal entries.
    if (!rows.length && this.after) {
      this.after = undefined;
      rows = await this.store.pending(this.clock());
    }
    for (const row of rows) {
      this.after = {availableAt:row.availableAt,id:row.id};
      try {
        const queue = this.queues[row.queue];
        if (!queue) throw new Error('Unconfigured durable queue');
        const jobId = `${row.id}-${row.generation}-${row.generationAttempts}`;
        const existing = await queue.getJob(jobId);
        if (existing) {
          const state = await existing.getState();
          // Old releases retained terminal transport jobs. Only the canonical
          // wakeup for this exact still-pending journal generation is removable.
          if (existing.name !== 'durable-event' || existing.data?.journalId !== row.id ||
              (state !== 'failed' && state !== 'completed')) {
            receipt.deferred++;
            continue;
          }
          await existing.remove();
        }
        await queue.add('durable-event', {journalId:row.id}, {
          jobId, attempts:1, removeOnComplete:true, removeOnFail:true,
        });
        // This is an enqueue receipt, never a claim or domain completion.
        receipt.dispatched++;
      } catch {
        // Keep the durable row pending. Never lose work because enqueue failed.
        receipt.deferred++;
      }
    }
    if (rows.length < 10) this.after = undefined;
    return receipt;
  }

  async process(id: string, jobId: string | undefined): Promise<void> {
    // Parse both existing and new transport wakeups; never allow an old wakeup
    // to claim a newer replay generation or attempt.
    const match = /^([a-f0-9]{64})-(\d+)-(\d+)$/.exec(jobId ?? '');
    if (!match || match[1] !== id) throw new Error('Invalid durable wakeup identity');
    const generation = Number(match[2]);
    const generationAttempts = Number(match[3]);
    if (!Number.isSafeInteger(generation) || !Number.isSafeInteger(generationAttempts))
      throw new Error('Invalid durable wakeup generation');
    const token = randomUUID();
    const row = await this.store.claim(id,generation,generationAttempts,token,this.clock(),60_000);
    if (!row) return; // Already completed, or another live lease owns this work.
    try {
      const envelope: unknown = JSON.parse(row.envelope);
      if (!isNexiEventEnvelope(envelope)) throw new Error('Invalid queue envelope');
      await this.execute(envelope,row);
      if (!await this.store.complete(row.id,token,this.clock())) throw new Error('Lease expired');
    } catch {
      const now = this.clock();
      await this.store.retry(row.id,token,now,now + Math.min(300_000,1000 * 2 ** Math.min(row.generationAttempts,7)),'JOB_EXECUTION_FAILED');
      // Generic code avoids leaking provider credentials or payloads into Valkey.
      throw new Error('DURABLE_JOB_EXECUTION_FAILED');
    }
  }
}
