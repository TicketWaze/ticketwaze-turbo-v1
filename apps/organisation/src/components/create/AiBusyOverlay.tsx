"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Sk } from "@/components/shared/Skeleton";

/**
 * Locks the whole screen while an AI draft is being made.
 *
 * The draft replaces the form's values when it arrives, so anything typed or
 * chosen in the meantime would be overwritten, and leaving the page would lose
 * the result (and still bill it). So nothing may be touched until it is back:
 *
 *   - the overlay covers everything (sidebar included), so clicks land on it;
 *   - key presses are swallowed in the capture phase, so typing, Tab and Enter
 *     reach nothing behind it either;
 *   - the tab asks the browser to confirm before it is closed or reloaded.
 *
 * It is a portal on <body>: a `fixed` box inside the page's animated wrappers
 * would be clipped to them. No spinner, by design: grey bars show what is
 * coming (title, a few lines, a couple of tickets).
 */
export default function AiBusyOverlay() {
  const t = useTranslations("Events.create_event.ai_draft");

  useEffect(() => {
    const block = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const confirmLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("keydown", block, true);
    window.addEventListener("keypress", block, true);
    window.addEventListener("beforeunload", confirmLeave);
    // Take focus off whatever was being edited.
    (document.activeElement as HTMLElement | null)?.blur?.();
    return () => {
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("keypress", block, true);
      window.removeEventListener("beforeunload", confirmLeave);
    };
  }, []);

  return createPortal(
    <div
      role="alert"
      aria-busy="true"
      className="fixed inset-0 z-[10000000] flex items-center justify-center bg-white/70 px-6 cursor-wait select-none"
    >
      <div className="w-full max-w-[44rem] rounded-[2rem] bg-white border border-neutral-100 shadow-[0_20px_60px_rgba(0,0,0,0.10)] p-10 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="font-primary font-medium text-[2rem] leading-10 text-deep-100">
            {t("busy_title")}
          </p>
          <p className="text-[1.4rem] leading-7 text-neutral-600">
            {t("busy_hint")}
          </p>
        </div>
        <div aria-hidden className="flex flex-col gap-4">
          <Sk className="h-10 w-[70%] rounded-xl" />
          <Sk className="h-5 w-full rounded-lg" />
          <Sk className="h-5 w-[92%] rounded-lg" />
          <Sk className="h-5 w-[60%] rounded-lg" />
          <div className="flex gap-4 pt-2">
            <Sk className="h-[7rem] flex-1 rounded-2xl" />
            <Sk className="h-[7rem] flex-1 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
