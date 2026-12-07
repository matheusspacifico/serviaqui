import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-validation";
import { FIELD_CONTEXT, encryptField } from "@/lib/crypto";

// Atrás do nginx o app atende por mais de um endereço (https://localhost e a
// URL do túnel). Com AUTH_ALLOWED_HOSTS a URL base sai do host de cada request;
// sem ela, vale BETTER_AUTH_URL (desenvolvimento).
const allowedHosts = (process.env.AUTH_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);
const behindProxy = allowedHosts.length > 0;

export const auth = betterAuth({
  ...(behindProxy ? { baseURL: { allowedHosts, protocol: "auto" as const } } : {}),
  advanced: { trustedProxyHeaders: behindProxy },
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      console.log(`[auth] Reset de senha para ${user.email}: ${url}`);
    },
  },
  // O IP da sessão é o único dado de localização que o app guarda: fica
  // criptografado e é apagado depois de 90 dias (src/db/retention.ts).
  databaseHooks: {
    session: {
      create: {
        before: async (session) => ({
          data: {
            ...session,
            ipAddress: session.ipAddress
              ? encryptField(session.ipAddress, FIELD_CONTEXT.sessionIp)
              : session.ipAddress,
          },
        }),
      },
    },
  },
  plugins: [nextCookies()],
});
