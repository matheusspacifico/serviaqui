export const REVIEW_LIMITS = { commentMax: 500 } as const;

export const REVIEW_MESSAGES = {
  rating: "Escolha uma nota de 1 a 5 estrelas.",
  commentMax: `O comentário pode ter até ${REVIEW_LIMITS.commentMax} caracteres.`,
} as const;

export type ReviewInput = { rating: unknown; comment: unknown };
export type ReviewData = { rating: number; comment: string | null };
export type ReviewFieldErrors = Partial<Record<"rating" | "comment", string>>;

export type Reputation = { ratingAverage: number | null; ratingCount: number };

export function parseReview(
  input: ReviewInput,
): { ok: true; data: ReviewData } | { ok: false; fieldErrors: ReviewFieldErrors } {
  const fieldErrors: ReviewFieldErrors = {};

  const rating = input.rating;
  const validRating =
    typeof rating === "number" &&
    Number.isInteger(rating) &&
    rating >= 1 &&
    rating <= 5;
  if (!validRating) fieldErrors.rating = REVIEW_MESSAGES.rating;

  const comment =
    typeof input.comment === "string"
      ? input.comment.replace(/\r\n/g, "\n").trim()
      : "";
  if (comment.length > REVIEW_LIMITS.commentMax) {
    fieldErrors.comment = REVIEW_MESSAGES.commentMax;
  }

  if (!validRating || fieldErrors.comment) return { ok: false, fieldErrors };
  return { ok: true, data: { rating, comment: comment || null } };
}

export function computeReputation(ratings: readonly number[]): Reputation {
  const valid = ratings.filter(
    (rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5,
  );
  if (valid.length === 0) return { ratingAverage: null, ratingCount: 0 };

  const sum = valid.reduce((total, rating) => total + rating, 0);
  return {
    ratingAverage: Math.round((sum / valid.length) * 100) / 100,
    ratingCount: valid.length,
  };
}

export function hasReputation(
  reputation: Reputation,
): reputation is { ratingAverage: number; ratingCount: number } {
  return reputation.ratingAverage !== null && reputation.ratingCount > 0;
}

export function formatRating(average: number): string {
  return average.toFixed(1).replace(".", ",");
}

export function formatReviewCount(count: number): string {
  return `${count} ${count === 1 ? "avaliação" : "avaliações"}`;
}

export function reviewerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Cliente";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
