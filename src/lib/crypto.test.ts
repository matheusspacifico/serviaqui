import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import {
  decryptWith,
  encryptWith,
  isEncrypted,
  parseEncryptionKey,
} from "./crypto";

const key = randomBytes(32);
const CONTEXT = "provider_profile.phone";

describe("parseEncryptionKey", () => {
  it("aceita chave de 32 bytes em base64", () => {
    assert.equal(parseEncryptionKey(key.toString("base64")).length, 32);
  });

  it("recusa chave ausente, curta ou longa", () => {
    assert.throws(() => parseEncryptionKey(undefined), /DATA_ENCRYPTION_KEY/);
    assert.throws(() => parseEncryptionKey(""), /DATA_ENCRYPTION_KEY/);
    assert.throws(() =>
      parseEncryptionKey(randomBytes(16).toString("base64")),
    );
    assert.throws(() =>
      parseEncryptionKey(randomBytes(48).toString("base64")),
    );
  });
});

describe("encryptWith / decryptWith", () => {
  it("devolve o texto original", () => {
    const encrypted = encryptWith(key, "11912345678", CONTEXT);
    assert.equal(decryptWith(key, encrypted, CONTEXT), "11912345678");
  });

  it("não deixa o texto puro no valor gravado", () => {
    const encrypted = encryptWith(key, "11912345678", CONTEXT);
    assert.ok(isEncrypted(encrypted));
    assert.ok(!encrypted.includes("11912345678"));
  });

  it("gera valores diferentes para o mesmo texto (IV aleatório)", () => {
    assert.notEqual(
      encryptWith(key, "11912345678", CONTEXT),
      encryptWith(key, "11912345678", CONTEXT),
    );
  });

  it("usa IV de 12 bytes e tag de 16 bytes", () => {
    const [iv, tag] = encryptWith(key, "x", CONTEXT)
      .slice("enc:v1:".length)
      .split(":")
      .map((part) => Buffer.from(part, "base64url"));
    assert.equal(iv.length, 12);
    assert.equal(tag.length, 16);
  });

  it("recusa outra chave", () => {
    const encrypted = encryptWith(key, "11912345678", CONTEXT);
    assert.throws(() => decryptWith(randomBytes(32), encrypted, CONTEXT));
  });

  it("recusa valor adulterado", () => {
    const encrypted = encryptWith(key, "11912345678", CONTEXT);
    const last = encrypted.at(-1) === "A" ? "B" : "A";
    assert.throws(() =>
      decryptWith(key, encrypted.slice(0, -1) + last, CONTEXT),
    );
  });

  it("recusa valor usado em outro contexto", () => {
    const encrypted = encryptWith(key, "11912345678", CONTEXT);
    assert.throws(() => decryptWith(key, encrypted, "session.ip_address"));
  });

  it("recusa texto puro e formato quebrado", () => {
    assert.throws(() => decryptWith(key, "11912345678", CONTEXT));
    assert.throws(() => decryptWith(key, "enc:v1:abc", CONTEXT));
  });

  it("preserva acentos e texto vazio", () => {
    for (const text of ["", "São João, 200 — ç"]) {
      assert.equal(decryptWith(key, encryptWith(key, text, CONTEXT), CONTEXT), text);
    }
  });
});
