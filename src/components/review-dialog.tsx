"use client";

import { useState, useTransition } from "react";
import { LoaderCircleIcon, StarIcon } from "lucide-react";
import { toast } from "sonner";
import { submitReview } from "@/app/prestador/[id]/actions";
import { Field, fieldDescribedBy } from "@/components/form-field";
import { RatingStars } from "@/components/rating-stars";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  REVIEW_LIMITS,
  parseReview,
  type ReviewFieldErrors,
} from "@/lib/reputation";

type ReviewDialogProps = {
  providerId: string;
  providerName: string;
  ownReview: { rating: number; comment: string | null } | null;
};

const RATING_LABELS = ["", "Ruim", "Regular", "Bom", "Muito bom", "Excelente"];

export function ReviewDialog({
  providerId,
  providerName,
  ownReview,
}: ReviewDialogProps) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(ownReview?.rating ?? 0);
  const [comment, setComment] = useState(ownReview?.comment ?? "");
  const [fieldErrors, setFieldErrors] = useState<ReviewFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (pending) return;
    if (next) {
      setRating(ownReview?.rating ?? 0);
      setComment(ownReview?.comment ?? "");
      setFieldErrors({});
      setFormError(null);
    }
    setOpen(next);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const parsed = parseReview({ rating, comment });
    if (!parsed.ok) {
      setFieldErrors(parsed.fieldErrors);
      return;
    }
    setFieldErrors({});

    startTransition(async () => {
      try {
        const result = await submitReview(providerId, parsed.data);
        if (!result.ok) {
          setFieldErrors(result.fieldErrors ?? {});
          setFormError(result.formError ?? null);
          return;
        }
        toast.success(
          result.created ? "Avaliação publicada." : "Avaliação atualizada.",
        );
        setOpen(false);
      } catch {
        setFormError(
          "Não foi possível salvar sua avaliação agora. Tente novamente.",
        );
      }
    });
  }

  const commentHint = `${comment.trim().length}/${REVIEW_LIMITS.commentMax} caracteres. Opcional.`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button variant={ownReview ? "outline" : "default"} />}
      >
        <StarIcon aria-hidden />
        {ownReview ? "Editar sua avaliação" : "Avaliar prestador"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Avaliar {providerName}</DialogTitle>
            <DialogDescription>
              Sua nota e seu comentário aparecem no perfil com seu primeiro
              nome e a inicial do sobrenome.
            </DialogDescription>
          </DialogHeader>

          <Field
            as="fieldset"
            label="Nota"
            htmlFor="review-rating"
            error={fieldErrors.rating}
          >
            <div className="flex items-center gap-3">
              <RatingStars
                value={rating}
                onChange={(value) => {
                  setRating(value);
                  setFieldErrors((errors) => ({ ...errors, rating: undefined }));
                }}
                size="lg"
              />
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {rating ? RATING_LABELS[rating] : "Sem nota"}
              </span>
            </div>
          </Field>

          <Field
            label="Comentário"
            htmlFor="review-comment"
            hint={commentHint}
            error={fieldErrors.comment}
          >
            <Textarea
              id="review-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={REVIEW_LIMITS.commentMax + 50}
              rows={4}
              placeholder="Conte como foi o serviço: pontualidade, qualidade, preço..."
              aria-invalid={fieldErrors.comment ? true : undefined}
              aria-describedby={fieldDescribedBy("review-comment", {
                hint: commentHint,
                error: fieldErrors.comment,
              })}
            />
          </Field>

          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}

          <DialogFooter>
            <DialogClose
              render={<Button variant="outline" type="button" />}
              disabled={pending}
            >
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending && (
                <LoaderCircleIcon className="animate-spin" aria-hidden />
              )}
              {pending
                ? "Salvando..."
                : ownReview
                  ? "Salvar alterações"
                  : "Publicar avaliação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
