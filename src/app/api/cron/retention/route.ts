import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { LOCATION_RETENTION_DAYS } from "@/lib/retention";
import { retentionLogLine, runRetention } from "@/lib/retention-job";

export const dynamic = "force-dynamic";

const digest = (value: string) => createHash("sha256").update(value).digest();

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

// Chamado uma vez por dia pelo cron da Vercel (vercel.json), que envia
// "Authorization: Bearer $CRON_SECRET". Sem o segredo configurado, recusa tudo.
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ status: "unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const result = await runRetention(db, { now });
  console.log(retentionLogLine(now, LOCATION_RETENTION_DAYS, result));

  return Response.json(
    { status: "ok", removed: result.removed, anonymized: result.anonymized },
    { headers: { "Cache-Control": "no-store" } },
  );
}
