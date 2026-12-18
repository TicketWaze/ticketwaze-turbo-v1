"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import FilterPill from "@/components/shared/FilterPill";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  DEFAULT_PARTNER_PERIOD,
  PARTNER_PERIODS,
  type PartnerPeriod,
  type PartnerRange,
} from "./partnerPeriod";

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/**
 * The period pill of the Partners page, as on Analytics, plus a "Custom range"
 * with a From and a To date. The choice lives in the URL so a reload or a shared
 * link shows the same figures.
 */
export default function PartnersPeriodFilter({ range }: { range: PartnerRange }) {
  const t = useTranslations("PartnersList.period");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function replace(next: { period?: PartnerPeriod; from?: string | null; to?: string | null }) {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ["period", "from", "to"]) params.delete(key);
    if (next.period === "custom") {
      if (next.from) params.set("from", next.from);
      if (next.to) params.set("to", next.to);
      // Both dates empty would read as the default window, so keep "custom" explicit.
      if (!next.from && !next.to) params.set("period", "custom");
    } else if (next.period && next.period !== DEFAULT_PARTNER_PERIOD) {
      params.set("period", next.period);
    }
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  function choose(value: string) {
    if (value !== "custom") return replace({ period: value as PartnerPeriod });
    // Start the custom range on this month so the page never shows "no dates".
    const now = new Date();
    replace({
      period: "custom",
      from: iso(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: iso(now),
    });
  }

  const field = cn(
    "rounded-[3rem] px-6 py-3 bg-neutral-100 text-neutral-700 font-sans text-[1.4rem] leading-8",
    "outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-60",
  );

  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <FilterPill
        label={t("label")}
        value={range.period}
        defaultValue={DEFAULT_PARTNER_PERIOD}
        options={PARTNER_PERIODS.map((p) => ({ value: p, label: t(`options.${p}`) }))}
        onChange={choose}
        pending={pending}
        align="start"
      />
      {range.period === "custom" && (
        <>
          <label className="flex items-center gap-2 text-[1.4rem] text-neutral-600">
            {t("from")}
            <input
              type="date"
              className={field}
              value={range.from ?? ""}
              max={range.to ?? undefined}
              onChange={(e) => replace({ period: "custom", from: e.target.value || null, to: range.to })}
            />
          </label>
          <label className="flex items-center gap-2 text-[1.4rem] text-neutral-600">
            {t("to")}
            <input
              type="date"
              className={field}
              value={range.to ?? ""}
              min={range.from ?? undefined}
              onChange={(e) => replace({ period: "custom", from: range.from, to: e.target.value || null })}
            />
          </label>
        </>
      )}
    </div>
  );
}
