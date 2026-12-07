import { eq, isNotNull, not, like, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { FIELD_CONTEXT, encryptField } from "@/lib/crypto";
import { providerProfile, session } from "./schema";

// Criptografa o que ainda está em texto puro (bancos anteriores à T6.3).
// Idempotente: linhas já criptografadas não são tocadas.
async function main() {
  const client = postgres(process.env.DATABASE_URL!, { max: 1 });
  const db = drizzle({ client });

  try {
    const counts = await db.transaction(async (tx) => {
      const phones = await tx
        .select({ id: providerProfile.id, phone: providerProfile.phone })
        .from(providerProfile)
        .where(not(like(providerProfile.phone, "enc:v1:%")))
        .for("update");
      for (const { id, phone } of phones) {
        await tx
          .update(providerProfile)
          .set({
            phone: encryptField(phone, FIELD_CONTEXT.providerPhone),
            updatedAt: providerProfile.updatedAt,
          })
          .where(eq(providerProfile.id, id));
      }

      const ips = await tx
        .select({ id: session.id, ipAddress: session.ipAddress })
        .from(session)
        .where(
          and(
            isNotNull(session.ipAddress),
            not(eq(session.ipAddress, "")),
            not(like(session.ipAddress, "enc:v1:%")),
          ),
        )
        .for("update");
      for (const { id, ipAddress } of ips) {
        await tx
          .update(session)
          .set({
            ipAddress: encryptField(ipAddress!, FIELD_CONTEXT.sessionIp),
            updatedAt: session.updatedAt,
          })
          .where(eq(session.id, id));
      }

      return { phones: phones.length, ips: ips.length };
    });

    console.log(
      `Criptografados: ${counts.phones} telefones e ${counts.ips} IPs de sessão.`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
