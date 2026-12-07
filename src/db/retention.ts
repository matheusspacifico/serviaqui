import { and, isNotNull, lt, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { LOCATION_RETENTION_DAYS, retentionCutoff } from "@/lib/retention";
import { session } from "./schema";

// Anonimização de localização (T6.4): apaga o IP e o user agent das sessões
// criadas há mais de 90 dias e remove as sessões já expiradas. Idempotente.
//   pnpm db:retention            executa
//   pnpm db:retention --dry-run  só conta
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const now = new Date();
  const cutoff = retentionCutoff(now);
  const client = postgres(process.env.DATABASE_URL!, { max: 1 });
  const db = drizzle({ client });

  const expired = lt(session.expiresAt, now);
  const stale = and(
    lt(session.createdAt, cutoff),
    or(isNotNull(session.ipAddress), isNotNull(session.userAgent)),
  );

  try {
    const counts = dryRun
      ? {
          removed: await db.$count(session, expired),
          anonymized: await db.$count(session, stale),
        }
      : await db.transaction(async (tx) => {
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
          return { removed: removed.length, anonymized: anonymized.length };
        });

    console.log(
      `[retention] ${now.toISOString()} prazo=${LOCATION_RETENTION_DAYS}d corte=${cutoff.toISOString()} ` +
        `sessoes_expiradas_${dryRun ? "a_remover" : "removidas"}=${counts.removed} ` +
        `sessoes_${dryRun ? "a_anonimizar" : "anonimizadas"}=${counts.anonymized}`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
