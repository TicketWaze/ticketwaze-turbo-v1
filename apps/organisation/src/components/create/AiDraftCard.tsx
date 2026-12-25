"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloseCircle, Gallery, MagicStar } from "iconsax-reactjs";
import { toast } from "sonner";
import { DraftEventWithAI, type EventDraft } from "@/actions/EventActions";
import resizeImage from "@/lib/ResizeImage";
import { Section } from "./CreateParts";

/** Same ceiling as the API (MAX_TEXT_CHARS in ai_event_draft.ts). */
const MAX_CHARS = 3000;

/**
 * "Draft with AI": paste a few lines and/or add the flyer, and the form below
 * is filled in for the organiser to check. It only drafts; nothing is created.
 *
 * The flyer is resized here before it leaves the browser (about 1400px, JPEG):
 * the model reads it just as well, it uploads fast, and it keeps the cost of
 * each draft low. The text and flyer live in the parent so they survive the
 * form being remounted with the draft.
 */
export default function AiDraftCard({
  organisationId,
  text,
  onTextChange,
  flyer,
  onFlyerChange,
  notes,
  remaining,
  onBusyChange,
  onDraft,
}: {
  organisationId: string;
  text: string;
  onTextChange: (value: string) => void;
  flyer: File | null;
  onFlyerChange: (file: File | null) => void;
  /** What to double-check after the last draft, and drafts left today. */
  notes: string[];
  remaining: number | null;
  /** True for as long as a request is in flight; the page is locked meanwhile. */
  onBusyChange: (busy: boolean) => void;
  onDraft: (
    draft: EventDraft,
    flyer: File | null,
    remainingToday: number,
  ) => void;
}) {
  const t = useTranslations("Events.create_event.ai_draft");
  const locale = useLocale();
  const fileInput = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const pickFlyer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const blob = await resizeImage(file, 1400, 0.8);
      onFlyerChange(new File([blob], "flyer.jpg", { type: "image/jpeg" }));
    } catch {
      toast.error(t("errors.AI_BAD_IMAGE"));
    }
  };

  const draft = async () => {
    if (loading || (!text.trim() && !flyer)) return;
    setLoading(true);
    onBusyChange(true);
    const body = new FormData();
    body.append("text", text.trim());
    body.append("locale", locale);
    // This form knows the whole list of categories.
    body.append("categories", "all");
    if (flyer) body.append("flyer", flyer);
    let result: Awaited<ReturnType<typeof DraftEventWithAI>>;
    try {
      result = await DraftEventWithAI(organisationId, body);
    } finally {
      // Whatever happens, the page unlocks.
      setLoading(false);
      onBusyChange(false);
    }

    if (result.status === "failed") {
      const known = [
        "AI_COOLDOWN",
        "AI_USER_DAILY",
        "AI_ORG_DAILY",
        "AI_BUDGET_MONTH",
        "AI_UNAVAILABLE",
        "AI_TEXT_TOO_LONG",
        "AI_BAD_IMAGE",
        "AI_NO_INPUT",
        "AI_REFUSED",
        "AI_TOO_LONG",
        "AI_UNREADABLE",
      ];
      const code = known.includes(result.code) ? result.code : "AI_FAILED";
      toast.error(
        code === "AI_COOLDOWN" && result.retryAfter
          ? t("errors.AI_COOLDOWN_WAIT", { seconds: result.retryAfter })
          : t(`errors.${code}`),
      );
      return;
    }

    onDraft(result.draft, flyer, result.remainingToday);
    toast.success(t("done"));
  };

  return (
    <Section
      title={
        <span className="flex items-center gap-3">
          <MagicStar size={20} color="currentColor" variant="Bold" />
          {t("title")}
        </span>
      }
    >
      <p className="text-[1.4rem] leading-7 text-neutral-600 -mt-3">
        {t("intro")}
      </p>

      <div className="flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => onTextChange(e.target.value.slice(0, MAX_CHARS))}
          placeholder={t("placeholder")}
          disabled={loading}
          className="bg-neutral-100 w-full rounded-[2rem] px-8 py-6 text-[1.5rem] leading-8 text-deep-200 outline-none border border-transparent focus:border-primary-500 disabled:text-neutral-600 min-h-[12rem] resize-none"
        />
        <span className="text-[1.2rem] text-neutral-600 px-8 text-right">
          {text.length}/{MAX_CHARS}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={pickFlyer}
        />
        {flyer ? (
          <span className="inline-flex items-center gap-3 rounded-[5rem] bg-neutral-100 pl-6 pr-4 h-[4.8rem] text-[1.4rem] text-deep-100">
            <Gallery size={18} color="currentColor" />
            {t("flyer_added")}
            <button
              type="button"
              aria-label={t("flyer_remove")}
              disabled={loading}
              onClick={() => onFlyerChange(null)}
              className="cursor-pointer text-neutral-600 hover:text-failure"
            >
              <CloseCircle size={20} color="currentColor" />
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-3 rounded-[5rem] border border-neutral-200 px-6 h-[4.8rem] text-[1.4rem] text-deep-100 cursor-pointer hover:border-primary-500 disabled:opacity-60"
          >
            <Gallery size={18} color="currentColor" />
            {t("add_flyer")}
          </button>
        )}

        <button
          type="button"
          onClick={draft}
          disabled={loading || (!text.trim() && !flyer)}
          className="ml-auto inline-flex items-center justify-center gap-3 rounded-[5rem] bg-primary-500 px-8 h-[4.8rem] text-[1.4rem] font-semibold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <MagicStar size={18} color="currentColor" variant="Bold" />
          {loading ? t("drafting") : t("draft")}
        </button>
      </div>

      {remaining !== null && (
        <p className="text-[1.2rem] text-neutral-600">
          {t("remaining", { count: remaining })}
        </p>
      )}

      {notes.length > 0 && (
        <div className="rounded-[1.5rem] bg-neutral-100 px-6 py-5">
          <p className="text-[1.4rem] font-semibold text-deep-100 mb-2">
            {t("check_title")}
          </p>
          <ul className="list-disc pl-6 text-[1.4rem] leading-7 text-deep-200 flex flex-col gap-1">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}
