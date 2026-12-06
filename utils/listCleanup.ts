const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const RETENTION_DAYS = 20;

export interface RetainableEntry {
  endsAt: number;
}

export interface PruneResult<T> {
  kept: T[];
  removedCount: number;
}

export function pruneStaleEntries<T extends RetainableEntry>(
  entries: T[],
  retentionDays: number = RETENTION_DAYS,
  now: number = Date.now()
): PruneResult<T> {
  const cutoff = now - retentionDays * MS_PER_DAY;
  const kept = entries.filter((entry) => entry.endsAt >= cutoff);
  return { kept, removedCount: entries.length - kept.length };
}
