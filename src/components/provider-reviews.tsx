import Link from "next/link";
import { RatingStars } from "@/components/rating-stars";
import { ReviewDialog } from "@/components/review-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatRating,
  formatReviewCount,
  hasReputation,
  type Reputation,
} from "@/lib/reputation";

const DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function ReputationSummary({
  reputation,
  size = "md",
}: {
  reputation: Reputation;
  size?: "sm" | "md";
}) {
  if (!hasReputation(reputation)) {
    return <Badge variant="secondary">Novo no ServiAqui</Badge>;
  }
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <RatingStars value={reputation.ratingAverage} size={size} />
      <span className="font-semibold text-foreground">
        {formatRating(reputation.ratingAverage)}
      </span>
      <span>· {formatReviewCount(reputation.ratingCount)}</span>
    </span>
  );
}

type ReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  reviewer: string;
  updatedAt: Date;
};

export type ReviewViewer =
  | { kind: "anonymous" }
  | { kind: "owner" }
  | {
      kind: "client";
      hasContact: boolean;
      ownReview: { rating: number; comment: string | null } | null;
    };

function ReviewAction({
  viewer,
  providerId,
  providerName,
}: {
  viewer: ReviewViewer;
  providerId: string;
  providerName: string;
}) {
  if (viewer.kind === "owner") return null;
  if (viewer.kind === "anonymous") {
    const redirectTo = encodeURIComponent(`/prestador/${providerId}`);
    return (
      <div className="flex flex-col items-start gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link href={`/sign-in?redirectTo=${redirectTo}`} />}
        >
          Entrar para avaliar
        </Button>
        <p className="text-sm text-muted-foreground">
          Só quem entrou em contato pelo ServiAqui, logado, pode avaliar.
        </p>
      </div>
    );
  }
  if (!viewer.hasContact && !viewer.ownReview) {
    return (
      <p className="text-sm text-muted-foreground">
        Entre em contato pelo WhatsApp ou telefone para poder avaliar este
        prestador.
      </p>
    );
  }
  return (
    <div>
      <ReviewDialog
        providerId={providerId}
        providerName={providerName}
        ownReview={viewer.ownReview}
      />
    </div>
  );
}

export function ProviderReviews({
  providerId,
  providerName,
  reputation,
  reviews,
  viewer,
}: {
  providerId: string;
  providerName: string;
  reputation: Reputation;
  reviews: ReviewItem[];
  viewer: ReviewViewer;
}) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="avaliacoes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="avaliacoes" className="text-xl font-semibold">
          Avaliações
        </h2>
        <ReputationSummary reputation={reputation} />
      </div>

      <ReviewAction
        viewer={viewer}
        providerId={providerId}
        providerName={providerName}
      />

      {reviews.length === 0 ? (
        <p className="text-muted-foreground">
          Este prestador ainda não recebeu avaliações.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {reviews.map((review) => (
            <li
              key={review.id}
              className="flex flex-col gap-2 rounded-xl border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{review.reviewer}</span>
                <time
                  dateTime={review.updatedAt.toISOString()}
                  className="text-sm text-muted-foreground"
                >
                  {DATE_FORMAT.format(review.updatedAt)}
                </time>
              </div>
              <RatingStars value={review.rating} size="sm" />
              {review.comment && (
                <p className="break-words whitespace-pre-line">
                  {review.comment}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
