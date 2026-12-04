"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "motion/react";
import { ArrowRight2, DocumentText, Link21 } from "iconsax-reactjs";
import { ButtonPill, ButtonPrimary } from "@/components/shared/buttons";
import { Reveal } from "@/components/shared/motion";
import MountOnOpen from "@/components/shared/MountOnOpen";
import { Metric, Unit } from "@/app/[locale]/analytics/parts";
import {
  cellClass,
  headClass,
  StatusPill,
} from "@/app/[locale]/finance/components/financeParts";
import { useRouter } from "@/i18n/navigation";
import { formatMoney } from "@/lib/financeFigures";
import {
  inCurrency,
  payGuideUrl,
  type PayCredentials,
  type PayHook,
  type PayOverview,
  type PayPaymentsPage,
} from "@/lib/pay";
import { cn } from "@/lib/utils";
import { SettingsHeader } from "../parts";
import PayPaymentsTable from "./PayPaymentsTable";

// Dialogs download on first open, not with the page.
const HookFormDialog = dynamic(() => import("./HookFormDialog"));
const PayCredentialsDialog = dynamic(() => import("./PayCredentialsDialog"));

// 2×2 on mobile (dividers between columns and rows), one row of four on desktop.
const kpiTiles = [
  "max-lg:pr-6 max-lg:pb-8 max-lg:border-r lg:pr-[2.5rem] lg:pb-10",
  "max-lg:pl-6 max-lg:pb-8 lg:px-[2.5rem] lg:pb-10",
  "max-lg:pr-6 max-lg:pt-8 max-lg:border-r max-lg:border-t lg:px-[2.5rem] lg:pb-10",
  "max-lg:pl-6 max-lg:pt-8 max-lg:border-t lg:pl-[2.5rem] lg:pb-10",
].map((c) => cn(c, "border-neutral-100"));

/**
 * Settings › Ticketwaze Pay, laid out like an event's page: title and the
 * Create hook button, four figures (hooks, payments, gross, net), the hooks, then
 * every payment. A hook is one website or app with its own key, webhook and
 * payments; its row opens the hook's own page. See the API's
 * organisation_pay_controller.
 */
export default function PayHome({
  overview,
  initial,
  canManage,
  canWebhooks,
  currency,
}: {
  overview: PayOverview;
  initial: PayPaymentsPage;
  canManage: boolean;
  canWebhooks: boolean;
  currency: "HTG" | "USD";
}) {
  const t = useTranslations("Finance.pay");
  const locale = useLocale();
  const router = useRouter();
  const [hooks, setHooks] = useState<PayHook[]>(overview.hooks);
  const [form, setForm] = useState({ open: false, n: 0 });
  const [credentials, setCredentials] = useState<PayCredentials | null>(null);

  const totals = overview.totals;
  const amount = (value: number) => formatMoney(value, locale);
  const held = inCurrency(totals.held, currency);
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  // Everyone who can see this page can read the developer guide.
  const docs = (
    <a
      href={payGuideUrl(locale)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center justify-center gap-3 rounded-[3rem] px-6 py-[.7rem] border border-transparent bg-neutral-100 text-neutral-700 font-sans text-[1.4rem] leading-8 whitespace-nowrap cursor-pointer transition-colors duration-200 hover:bg-neutral-200 hover:text-deep-100"
    >
      <DocumentText variant="Bulk" color="#737C8A" size={20} aria-hidden />
      {t("docs")}
    </a>
  );

  const create = canManage && (
    <ButtonPill
      tone="primary"
      onClick={() => setForm((f) => ({ open: true, n: f.n + 1 }))}
    >
      {t("create_hook")}
    </ButtonPill>
  );

  return (
    <div className="flex flex-col gap-12 lg:gap-16 pb-16 flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
      <SettingsHeader
        title={t("title")}
        actions={
          <>
            {docs}
            {create}
          </>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-neutral-100 divide-neutral-100 lg:divide-x pb-8 lg:pb-0">
        <Reveal className={kpiTiles[0]} delay={0.06}>
          <Metric label={t("kpi.hooks")} size="responsive">
            {hooks.length}
            <span className="block text-[1.2rem] leading-6 font-normal text-neutral-600 whitespace-normal">
              {t("kpi.hooks_active", {
                count: hooks.filter((hook) => hook.active).length,
              })}
            </span>
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[1]} delay={0.11}>
          <Metric label={t("kpi.payments")} size="responsive">
            {totals.payments}
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[2]} delay={0.16}>
          <Metric label={t("kpi.gross")} size="responsive">
            {amount(inCurrency(totals.gross, currency))} <Unit>{currency}</Unit>
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[3]} delay={0.21}>
          <Metric label={t("kpi.net")} size="responsive">
            {amount(inCurrency(totals.net, currency))} <Unit>{currency}</Unit>
            {held > 0 && (
              <span className="block text-[1.2rem] leading-6 font-normal text-neutral-600 whitespace-normal">
                {t("kpi.held", { amount: `${amount(held)} ${currency}` })}
              </span>
            )}
          </Metric>
        </Reveal>
      </div>

      {/* Hooks */}
      <Reveal delay={0.28} className="flex flex-col gap-8">
        <h2 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
          {t("hooks.title")}
        </h2>
        {hooks.length === 0 ? (
          <motion.div
            className="flex flex-col items-center gap-6 py-10 text-center"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <div className="w-[11rem] h-[11rem] rounded-full flex items-center justify-center bg-neutral-100">
              <div className="w-[8rem] h-[8rem] rounded-full flex items-center justify-center bg-neutral-200">
                <Link21 size="40" color="#0d0d0d" variant="Bulk" aria-hidden />
              </div>
            </div>
            <div className="flex flex-col gap-2 max-w-[44rem]">
              <p className="font-primary font-medium text-[2rem] leading-10 text-black">
                {t("hooks.empty_title")}
              </p>
              <p className="font-sans text-[1.5rem] leading-[2.4rem] text-neutral-600">
                {canManage ? t("hooks.empty") : t("view_only")}
              </p>
            </div>
            {canManage && (
              <ButtonPrimary
                type="button"
                onClick={() => setForm((f) => ({ open: true, n: f.n + 1 }))}
              >
                {t("hooks.empty_cta")}
              </ButtonPrimary>
            )}
          </motion.div>
        ) : (
          <table className="w-full table-fixed">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className={headClass}>{t("hooks.table.name")}</th>
                <th className={cn(headClass, "hidden lg:table-cell w-[12rem]")}>
                  {t("hooks.table.status")}
                </th>
                <th className={cn(headClass, "hidden lg:table-cell w-[10rem]")}>
                  {t("hooks.table.payments")}
                </th>
                <th className={cn(headClass, "hidden lg:table-cell")}>
                  {t("hooks.table.gross")}
                </th>
                <th className={headClass}>{t("hooks.table.net")}</th>
                <th className="w-[4rem]" />
              </tr>
            </thead>
            <tbody>
              {hooks.map((hook, i) => (
                <motion.tr
                  key={hook.hookId}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.2) }}
                  onClick={() => router.push(`/settings/pay/${hook.hookId}`)}
                  className="border-b border-neutral-100 cursor-pointer transition-colors hover:bg-neutral-50"
                >
                  <td className={cn(cellClass, "truncate")}>
                    <span className="block truncate font-medium">
                      {hook.name}
                    </span>
                    <span className="block truncate text-[1.2rem] leading-6 text-neutral-500">
                      {hook.stats.lastPaymentAt
                        ? t("hooks.last", { date: date(hook.stats.lastPaymentAt) })
                        : t("hooks.none_yet")}
                    </span>
                  </td>
                  <td className={cn(cellClass, "hidden lg:table-cell")}>
                    <StatusPill colour={hook.active ? "#349C2E" : "#EA961C"}>
                      {hook.active ? t("detail.active") : t("detail.paused")}
                    </StatusPill>
                  </td>
                  <td className={cn(cellClass, "hidden lg:table-cell")}>
                    {hook.stats.payments}
                  </td>
                  <td className={cn(cellClass, "hidden lg:table-cell")}>
                    {amount(inCurrency(hook.stats.gross, currency))} {currency}
                  </td>
                  <td className={cn(cellClass, "font-medium")}>
                    {amount(inCurrency(hook.stats.net, currency))} {currency}
                  </td>
                  <td className="text-right">
                    <ArrowRight2
                      size="16"
                      color="#737C8A"
                      className="inline-block"
                      aria-hidden
                    />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
      </Reveal>

      {/* Every payment */}
      {hooks.length > 0 && (
        <Reveal delay={0.32}>
          <PayPaymentsTable
            initial={initial}
            hooks={hooks.map((hook) => ({ id: hook.hookId, name: hook.name }))}
          />
        </Reveal>
      )}

      {form.open && (
        <HookFormDialog
          key={form.n}
          open
          onOpenChange={(open) => !open && setForm((f) => ({ ...f, open: false }))}
          canWebhooks={canWebhooks}
          onSaved={(hook, created) => {
            setHooks((current) => [...current, hook]);
            if (created) setCredentials(created);
          }}
        />
      )}
      <MountOnOpen open={credentials !== null}>
        <PayCredentialsDialog
          credentials={credentials}
          onClose={() => setCredentials(null)}
        />
      </MountOnOpen>
    </div>
  );
}
