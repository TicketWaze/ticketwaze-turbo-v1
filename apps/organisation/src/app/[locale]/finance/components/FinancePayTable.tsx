"use client";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "motion/react";
import { ArrowRight2 } from "iconsax-reactjs";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/financeFigures";
import type { FinancePay } from "@/lib/pay";
import { cn } from "@/lib/utils";
import { cellClass, headClass } from "./financeParts";

/**
 * The latest payments the organisation's Ticketwaze Pay hooks collected, on the
 * Finance page: the money is in the balance above, this says where it came from.
 * Read-only; the hooks, their keys and every payment are in Settings › Ticketwaze
 * Pay. Only paid payments are listed, as Transactions lists only paid orders.
 * Each amount is in its payment's own currency (MonCash and NatCash charge in
 * gourdes, cards in dollars), whatever currency the figures above are shown in.
 */
export default function FinancePayTable({ pay }: { pay: FinancePay }) {
  const t = useTranslations("Finance.pay");
  const locale = useLocale();
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const money = (value: number, code: string) =>
    `${formatMoney(value, locale)} ${code}`;
  const round2 = (value: number) => Math.round(value * 100) / 100;

  return (
    <section className="flex flex-col gap-8">
      <h2 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
        {t("finance.title")}
      </h2>

      {pay.recent.length === 0 ? (
        <p className="font-sans text-[1.5rem] leading-[2.4rem] text-neutral-600">
          {t("finance.empty")}
        </p>
      ) : (
        <table className="w-full table-fixed">
          <thead>
            <tr className="border-b border-neutral-100">
              <th className={headClass}>{t("finance.columns.reference")}</th>
              <th className={cn(headClass, "hidden lg:table-cell")}>
                {t("finance.columns.hook")}
              </th>
              <th className={cn(headClass, "hidden lg:table-cell w-[10rem]")}>
                {t("finance.columns.method")}
              </th>
              <th className={cn(headClass, "hidden lg:table-cell")}>
                {t("finance.columns.gross")}
              </th>
              <th className={headClass}>{t("finance.columns.net")}</th>
              <th className={cn(headClass, "hidden lg:table-cell")}>
                {t("finance.columns.date")}
              </th>
            </tr>
          </thead>
          <tbody>
            {pay.recent.map((payment, i) => (
              <motion.tr
                key={payment.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i * 0.025, 0.2) }}
                className="border-b border-neutral-100"
              >
                <td className={cn(cellClass, "truncate")}>{payment.reference}</td>
                <td className={cn(cellClass, "hidden lg:table-cell truncate")}>
                  {payment.hook}
                </td>
                <td className={cn(cellClass, "hidden lg:table-cell")}>
                  {t(`provider.${payment.provider}`)}
                </td>
                <td className={cn(cellClass, "hidden lg:table-cell")}>
                  {money(payment.amount, payment.currency)}
                </td>
                <td className={cn(cellClass, "font-medium")}>
                  {money(
                    round2(payment.amount - payment.fee),
                    payment.currency,
                  )}
                  <span className="block text-[1.2rem] leading-6 font-normal text-neutral-500">
                    {payment.balance === "available" || !payment.availableAt
                      ? t("table.available")
                      : t("table.available_on", {
                          date: date(payment.availableAt),
                        })}
                  </span>
                </td>
                <td className={cn(cellClass, "hidden lg:table-cell")}>
                  {payment.paidAt ? date(payment.paidAt) : "—"}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="w-full flex justify-end">
        <Link
          href="/settings/pay"
          className="text-primary-500 flex gap-3 items-center text-[1.4rem] leading-8 group"
        >
          {t("finance.view_all")}
          <ArrowRight2
            size="16"
            color="#E45B00"
            className="transition-transform group-hover:translate-x-1"
          />
        </Link>
      </div>
    </section>
  );
}
