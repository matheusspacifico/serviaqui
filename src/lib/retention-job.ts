import { and, isNotNull, lt, or } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { session } from "@/db/schema";
import { retentionCutoff } from "@/lib/retention";

export type RetentionResult = {
  cutoff: Date;
  removed: number;
  anonymized: number;
};

// Anonimização de localização (T6.4): apaga o IP e o user agent das sessões
// criadas há mais de 90 dias e remove as sessões já expiradas. Idempotente.
export async function runRetention<T extends Record<string, unknown>>(
  db: PostgresJsDatabase<T>,
  { now = new Date(), dryRun = false }: { now?: Date; dryRun?: boolean } = {},
): Promise<RetentionResult> {
  const cutoff = retentionCutoff(now);
  const expired = lt(session.expiresAt, now);
  const stale = and(
    lt(session.createdAt, cutoff),
    or(isNotNull(session.ipAddress), isNotNull(session.userAgent)),
  );

  if (dryRun) {
    return {
      cutoff,
      removed: await db.$count(session, expired),
      anonymized: await db.$count(session, stale),
    };
  }

  return db.transaction(async (tx) => {
    const removed = await tx
      .delete(session)
      .where(expired)
      .returning({ id: session.id });
    const anonymized = await tx
      .update(session)
      .set({
        ipAddress: null,
        userAgent: null,
        updatedAt: session.updatedAt,
      })
      .where(stale)
      .returning({ id: session.id });
    return { cutoff, removed: removed.length, anonymized: anonymized.length };
  });
}

export function retentionLogLine(
  now: Date,
  days: number,
  result: RetentionResult,
  dryRun = false,
): string {
  return (
    `[retention] ${now.toISOString()} prazo=${days}d corte=${result.cutoff.toISOString()} ` +
    `sessoes_expiradas_${dryRun ? "a_remover" : "removidas"}=${result.removed} ` +
    `sessoes_${dryRun ? "a_anonimizar" : "anonimizadas"}=${result.anonymized}`
  );
}
