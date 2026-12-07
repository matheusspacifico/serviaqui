import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adjustedRating } from "./ranking";
import {
  REVIEW_LIMITS,
  REVIEW_MESSAGES,
  computeReputation,
  formatRating,
  formatReviewCount,
  hasReputation,
  parseReview,
  reviewerName,
} from "./reputation";

describe("computeReputation", () => {
  it("sem avaliações: média nula e contagem zero", () => {
    assert.deepEqual(computeReputation([]), {
      ratingAverage: null,
      ratingCount: 0,
    });
  });

  it("uma avaliação: a média é a própria nota", () => {
    assert.deepEqual(computeReputation([4]), {
      ratingAverage: 4,
      ratingCount: 1,
    });
  });

  it("média aritmética das notas", () => {
    assert.deepEqual(computeReputation([5, 4, 3, 5, 5]), {
      ratingAverage: 4.4,
      ratingCount: 5,
    });
  });

  it("arredonda a média para duas casas", () => {
    assert.equal(computeReputation([5, 5, 4]).ratingAverage, 4.67);
    assert.equal(computeReputation([1, 2, 2]).ratingAverage, 1.67);
  });

  it("extremos: só 1 e só 5", () => {
    assert.equal(computeReputation([1, 1, 1]).ratingAverage, 1);
    assert.equal(computeReputation([5, 5]).ratingAverage, 5);
  });

  it("ignora notas fora de 1–5 ou não inteiras", () => {
    assert.deepEqual(computeReputation([0, 6, 4.5, Number.NaN, 3]), {
      ratingAverage: 3,
      ratingCount: 1,
    });
  });

  it("editar uma avaliação recalcula sem contar duas vezes", () => {
    const before = computeReputation([5, 3]);
    const after = computeReputation([5, 1]);
    assert.deepEqual(before, { ratingAverage: 4, ratingCount: 2 });
    assert.deepEqual(after, { ratingAverage: 3, ratingCount: 2 });
  });

  it("a ordem das notas não muda o resultado", () => {
    assert.deepEqual(
      computeReputation([1, 5, 3, 4]),
      computeReputation([4, 3, 5, 1]),
    );
  });

  it("alimenta a nota ajustada da busca", () => {
    const { ratingAverage, ratingCount } = computeReputation(
      Array(50).fill(5).concat(Array(10).fill(4)),
    );
    assert.equal(ratingAverage, 4.83);
    assert.equal(ratingCount, 60);
    const adjusted = adjustedRating(ratingAverage, ratingCount);
    assert.ok(Math.abs(adjusted - 4.77) < 0.005, String(adjusted));
  });
});

describe("hasReputation", () => {
  it("só é verdadeiro com média e contagem", () => {
    assert.equal(hasReputation({ ratingAverage: null, ratingCount: 0 }), false);
    assert.equal(hasReputation({ ratingAverage: 4, ratingCount: 0 }), false);
    assert.equal(hasReputation({ ratingAverage: null, ratingCount: 3 }), false);
    assert.equal(hasReputation({ ratingAverage: 4, ratingCount: 1 }), true);
  });
});

describe("parseReview", () => {
  it("aceita nota inteira de 1 a 5 e apara o comentário", () => {
    assert.deepEqual(parseReview({ rating: 5, comment: "  Ótimo!  " }), {
      ok: true,
      data: { rating: 5, comment: "Ótimo!" },
    });
  });

  it("comentário vazio ou ausente vira null", () => {
    assert.deepEqual(parseReview({ rating: 1, comment: "   " }), {
      ok: true,
      data: { rating: 1, comment: null },
    });
    assert.deepEqual(parseReview({ rating: 3, comment: undefined }), {
      ok: true,
      data: { rating: 3, comment: null },
    });
  });

  it("recusa nota ausente, fora da faixa, quebrada ou em texto", () => {
    for (const rating of [undefined, 0, 6, 4.5, "5", Number.NaN]) {
      const result = parseReview({ rating, comment: "" });
      assert.deepEqual(result, {
        ok: false,
        fieldErrors: { rating: REVIEW_MESSAGES.rating },
      });
    }
  });

  it("limita o comentário", () => {
    const max = "a".repeat(REVIEW_LIMITS.commentMax);
    assert.equal(parseReview({ rating: 4, comment: max }).ok, true);
    assert.deepEqual(parseReview({ rating: 4, comment: `${max}a` }), {
      ok: false,
      fieldErrors: { comment: REVIEW_MESSAGES.commentMax },
    });
  });

  it("normaliza quebras de linha do Windows", () => {
    const result = parseReview({ rating: 4, comment: "a\r\nb" });
    assert.ok(result.ok);
    assert.equal(result.data.comment, "a\nb");
  });
});

describe("formatação", () => {
  it("formatRating usa vírgula e uma casa", () => {
    assert.equal(formatRating(4.67), "4,7");
    assert.equal(formatRating(5), "5,0");
  });

  it("formatReviewCount flexiona", () => {
    assert.equal(formatReviewCount(1), "1 avaliação");
    assert.equal(formatReviewCount(12), "12 avaliações");
  });

  it("reviewerName mostra primeiro nome e inicial do sobrenome", () => {
    assert.equal(reviewerName("Maria da Silva Souza"), "Maria S.");
    assert.equal(reviewerName("  João  "), "João");
    assert.equal(reviewerName("ana beatriz"), "ana B.");
    assert.equal(reviewerName(""), "Cliente");
  });
});
