import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LOCATION_RETENTION_DAYS,
  isPastRetention,
  retentionCutoff,
} from "./retention";

const now = new Date("2026-12-07T12:00:00.000Z");

describe("retentionCutoff", () => {
  it("usa 90 dias por padrão", () => {
    assert.equal(LOCATION_RETENTION_DAYS, 90);
    assert.equal(retentionCutoff(now).toISOString(), "2026-09-08T12:00:00.000Z");
  });

  it("aceita outro prazo", () => {
    assert.equal(
      retentionCutoff(now, 1).toISOString(),
      "2026-12-06T12:00:00.000Z",
    );
  });

  it("recusa prazo inválido", () => {
    for (const days of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => retentionCutoff(now, days));
    }
  });
});

describe("isPastRetention", () => {
  it("mantém o registro com menos de 90 dias", () => {
    assert.equal(isPastRetention(new Date("2026-09-09T12:00:00.000Z"), now), false);
  });

  it("mantém o registro com exatamente 90 dias", () => {
    assert.equal(isPastRetention(new Date("2026-09-08T12:00:00.000Z"), now), false);
  });

  it("vence o registro com mais de 90 dias", () => {
    assert.equal(isPastRetention(new Date("2026-09-08T11:59:59.999Z"), now), true);
  });
});
