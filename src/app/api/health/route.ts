import { hostname } from "node:os";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

const DB_TIMEOUT_MS = 2000;
const startedAt = Date.now();

async function checkDatabase(): Promise<{ ok: boolean; ms: number }> {
  const begin = performance.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), DB_TIMEOUT_MS);
      }),
    ]);
    return { ok: true, ms: Math.round(performance.now() - begin) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - begin) };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const database = await checkDatabase();
  return Response.json(
    {
      status: database.ok ? "ok" : "unavailable",
      instance: hostname(),
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      database,
    },
    {
      status: database.ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
