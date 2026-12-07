import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { LOCATION_RETENTION_DAYS } from "@/lib/retention";
import { retentionLogLine, runRetention } from "@/lib/retention-job";

// Anonimização de localização (T6.4); a regra está em src/lib/retention-job.ts.
//   pnpm db:retention            executa
//   pnpm db:retention --dry-run  só conta
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const now = new Date();
  const client = postgres(process.env.DATABASE_URL!, { max: 1 });

  try {
    const result = await runRetention(drizzle({ client }), { now, dryRun });
    console.log(retentionLogLine(now, LOCATION_RETENTION_DAYS, result, dryRun));
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
