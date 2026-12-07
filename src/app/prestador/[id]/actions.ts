"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { db } from "@/db";
import { contactEvent, providerProfile, review } from "@/db/schema";
import { buildPhoneUrl, buildWhatsAppUrl } from "@/lib/contact";
import { FIELD_CONTEXT, decryptField } from "@/lib/crypto";
import {
  computeReputation,
  parseReview,
  type ReviewFieldErrors,
  type ReviewInput,
} from "@/lib/reputation";
import { getSession } from "@/lib/session";

function isProviderId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128;
}

type ContactChannel = "whatsapp" | "phone";

export type ContactResult =
  | { ok: true; url: string }
  | { ok: false; message: string };

async function beginContact(
  providerId: string,
  channel: ContactChannel,
): Promise<ContactResult> {
  if (!isProviderId(providerId)) {
    return { ok: false, message: "Este perfil não está disponível." };
  }

  try {
    const [profile] = await db
      .select({
        phone: providerProfile.phone,
        phoneIsWhatsapp: providerProfile.phoneIsWhatsapp,
      })
      .from(providerProfile)
      .where(eq(providerProfile.id, providerId))
      .limit(1);

    if (!profile) {
      return { ok: false, message: "Este perfil não está disponível." };
    }
    if (channel === "whatsapp" && !profile.phoneIsWhatsapp) {
      return {
        ok: false,
        message: "Este prestador não recebe contatos pelo WhatsApp.",
      };
    }

    const phone = decryptField(profile.phone, FIELD_CONTEXT.providerPhone);
    const url =
      channel === "whatsapp" ? buildWhatsAppUrl(phone) : buildPhoneUrl(phone);
    if (!url) {
      return {
        ok: false,
        message: "O telefone deste prestador está inválido para contato.",
      };
    }

    const session = await getSession();
    await db.insert(contactEvent).values({
      providerId,
      userId: session?.user.id ?? null,
      channel,
    });
    if (session) refresh();

    return { ok: true, url };
  } catch (error) {
    console.error("[contact] Falha ao iniciar contato:", error);
    return {
      ok: false,
      message: "Não foi possível iniciar o contato agora. Tente novamente.",
    };
  }
}

export async function beginWhatsAppContact(
  providerId: string,
): Promise<ContactResult> {
  return beginContact(providerId, "whatsapp");
}

export async function beginPhoneContact(
  providerId: string,
): Promise<ContactResult> {
  return beginContact(providerId, "phone");
}

export type SubmitReviewResult =
  | { ok: true; created: boolean }
  | { ok: false; fieldErrors?: ReviewFieldErrors; formError?: string };

class ReviewRefused extends Error {}

export async function submitReview(
  providerId: string,
  input: ReviewInput,
): Promise<SubmitReviewResult> {
  if (!isProviderId(providerId)) {
    return { ok: false, formError: "Este perfil não está disponível." };
  }

  const session = await getSession();
  if (!session) {
    return { ok: false, formError: "Entre na sua conta para avaliar." };
  }
  const userId = session.user.id;

  const parsed = parseReview(input ?? {});
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  const { rating, comment } = parsed.data;

  try {
    const created = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select({ userId: providerProfile.userId })
        .from(providerProfile)
        .where(eq(providerProfile.id, providerId))
        .for("update")
        .limit(1);
      if (!profile) throw new ReviewRefused("Este perfil não está disponível.");
      if (profile.userId === userId) {
        throw new ReviewRefused("Você não pode avaliar o próprio perfil.");
      }

      const [contact] = await tx
        .select({ id: contactEvent.id })
        .from(contactEvent)
        .where(
          and(
            eq(contactEvent.providerId, providerId),
            eq(contactEvent.userId, userId),
          ),
        )
        .limit(1);
      if (!contact) {
        throw new ReviewRefused(
          "Entre em contato com o prestador pelo ServiAqui antes de avaliar.",
        );
      }

      const [existing] = await tx
        .select({ id: review.id })
        .from(review)
        .where(and(eq(review.providerId, providerId), eq(review.userId, userId)))
        .limit(1);
      if (existing) {
        await tx
          .update(review)
          .set({ rating, comment })
          .where(eq(review.id, existing.id));
      } else {
        await tx.insert(review).values({ providerId, userId, rating, comment });
      }

      const rows = await tx
        .select({ rating: review.rating })
        .from(review)
        .where(eq(review.providerId, providerId));
      await tx
        .update(providerProfile)
        .set(computeReputation(rows.map((row) => row.rating)))
        .where(eq(providerProfile.id, providerId));

      return !existing;
    });

    refresh();
    return { ok: true, created };
  } catch (error) {
    if (error instanceof ReviewRefused) {
      return { ok: false, formError: error.message };
    }
    console.error("[review] Falha ao salvar avaliação:", error);
    return {
      ok: false,
      formError: "Não foi possível salvar sua avaliação agora. Tente novamente.",
    };
  }
}
