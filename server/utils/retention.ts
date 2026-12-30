import { desc, lt, notInArray } from 'drizzle-orm';
import { db, schema } from '@nuxthub/db';
import { publishLiveEvent } from './eventBus';

export interface PruneOptions {
  retentionDays?: number;
  maxMessages?: number;
}

export interface PruneResult {
  deletedByAge: number;
  deletedByCount: number;
  totalDeleted: number;
}

function parsePositiveInt(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

export function getConfiguredRetention(): { retentionDays: number; maxMessages: number } {
  const runtimeConfigFn = (globalThis as {
    useRuntimeConfig?: () => { retentionDays?: number | string; maxMessages?: number | string };
  }).useRuntimeConfig;
  const rc = runtimeConfigFn ? runtimeConfigFn() : undefined;

  return {
    retentionDays: parsePositiveInt(rc?.retentionDays ?? process.env.NUXT_RETENTION_DAYS ?? process.env.AUDITARR_RETENTION_DAYS),
    maxMessages: parsePositiveInt(rc?.maxMessages ?? process.env.NUXT_MAX_MESSAGES ?? process.env.AUDITARR_MAX_MESSAGES),
  };
}

export async function pruneMessages(options: PruneOptions = {}): Promise<PruneResult> {
  const configured = getConfiguredRetention();
  const retentionDays = options.retentionDays !== undefined
    ? parsePositiveInt(options.retentionDays)
    : configured.retentionDays;
  const maxMessages = options.maxMessages !== undefined
    ? parsePositiveInt(options.maxMessages)
    : configured.maxMessages;

  let deletedByAge = 0;
  let deletedByCount = 0;

  if (retentionDays > 0) {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const deleted = await db
      .delete(schema.messages)
      .where(lt(schema.messages.createdAt, cutoff))
      .returning({ id: schema.messages.id });
    deletedByAge = deleted.length;
  }

  if (maxMessages > 0) {
    const keepIdsSubquery = db
      .select({ id: schema.messages.id })
      .from(schema.messages)
      .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
      .limit(maxMessages);

    const deleted = await db
      .delete(schema.messages)
      .where(notInArray(schema.messages.id, keepIdsSubquery))
      .returning({ id: schema.messages.id });
    deletedByCount = deleted.length;
  }

  const totalDeleted = deletedByAge + deletedByCount;
  if (totalDeleted > 0) {
    publishLiveEvent({ type: 'deleted', data: { pruned: totalDeleted } });
  }

  return { deletedByAge, deletedByCount, totalDeleted };
}
