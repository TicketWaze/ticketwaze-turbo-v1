"use client";
import { useTranslations } from "next-intl";
import BadgeCard, { type Badge } from "../BadgeCard";

export default function BadgePrintContent({ badges }: { badges: Badge[] }) {
  const t = useTranslations("Badges");
  // Only active badges are printed: a suspended or revoked QR must not leave the building.
  const printable = badges.filter((b) => b.status === "active");

  return (
    <div className="min-h-screen bg-white p-8 print:p-0">
      <style>{`
        @page { size: A4; margin: 8mm; }
        @media print { .no-print { display: none !important; } body { background: #fff; } }
        .badge-sheet { display: grid; grid-template-columns: repeat(3, 54mm); gap: 5mm; justify-content: center; }
      `}</style>
      <div className="no-print mb-8 flex items-center justify-between gap-4">
        <p className="text-[1.5rem] text-neutral-600">
          {t("print.count", { count: printable.length })}
          {printable.length < badges.length ? ` ${t("print.skipped")}` : ""}
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-10 py-5 rounded-[100px] bg-primary-500 text-white text-[1.5rem] font-medium cursor-pointer hover:bg-primary-500/80"
        >
          {t("print.button")}
        </button>
      </div>
      {printable.length === 0 ? (
        <p className="text-[1.6rem] text-neutral-600 text-center py-16">{t("print.empty")}</p>
      ) : (
        <div className="badge-sheet">
          {printable.map((badge) => (
            <BadgeCard key={badge.badgeId} badge={badge} label={t(`roles.${badge.role}`)} />
          ))}
        </div>
      )}
    </div>
  );
}
