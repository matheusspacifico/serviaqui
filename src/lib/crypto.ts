import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Criptografia de campo com AES-256-GCM (T6.3). Formato gravado:
// enc:v1:<iv>:<tag>:<dados>, cada parte em base64url. O contexto (por exemplo
// "provider_profile.phone") entra como dado autenticado, então um valor
// copiado de uma coluna para outra não é aceito.
const PREFIX = "enc:v1:";
const KEY_BYTES = 32;
const IV_BYTES = 12;

export function parseEncryptionKey(raw: string | undefined): Buffer {
  const key = Buffer.from(raw?.trim() ?? "", "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(
      "DATA_ENCRYPTION_KEY precisa ter 32 bytes em base64. Gere com: openssl rand -base64 32",
    );
  }
  return key;
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptWith(key: Buffer, plaintext: string, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), data].map((part) =>
    part.toString("base64url"),
  );
  return PREFIX + parts.join(":");
}

export function decryptWith(key: Buffer, value: string, context: string): string {
  if (!isEncrypted(value)) {
    throw new Error("Valor não está no formato criptografado esperado.");
  }
  const parts = value.slice(PREFIX.length).split(":");
  if (parts.length !== 3) throw new Error("Valor criptografado malformado.");
  const [iv, tag, data] = parts.map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(context, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

let cachedKey: Buffer | undefined;
function envKey(): Buffer {
  cachedKey ??= parseEncryptionKey(process.env.DATA_ENCRYPTION_KEY);
  return cachedKey;
}

export function encryptField(plaintext: string, context: string): string {
  return encryptWith(envKey(), plaintext, context);
}

// Valor ainda em texto puro (banco anterior à T6.3) é devolvido como está;
// `pnpm db:encrypt` converte essas linhas.
export function decryptField(value: string, context: string): string {
  return isEncrypted(value) ? decryptWith(envKey(), value, context) : value;
}

export const FIELD_CONTEXT = {
  providerPhone: "provider_profile.phone",
  sessionIp: "session.ip_address",
} as const;
