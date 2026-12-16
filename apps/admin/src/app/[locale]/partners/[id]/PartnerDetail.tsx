"use client";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Briefcase } from "iconsax-reactjs";
import { formatMoney } from "@ticketwaze/currency";
import BackButton from "@/components/shared/BackButton";
import { PAGE_SCROLLER } from "@/components/shared/PageTitle";
import FilterPill from "@/components/shared/FilterPill";
import SearchField from "@/components/shared/SearchField";
import TablePagination from "@/components/shared/TablePagination";
import { Reveal } from "@/components/shared/motion";
import {
  Badge,
  CARD,
  EmptyState,
  HEADER_PILL,
  PILL_TONE,
  TABLE_CELL,
  TABLE_HEAD,
  TableFrame,
} from "@/components/shared/DataTable";
import { ORDER_BADGE } from "@/components/shared/TransactionDetailsDrawer";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Metric, Unit } from "../../analytics/parts";
import FeeEditorDialog from "../FeeEditorDialog";
import { PartnerSettings, type ManagedPartner } from "../PartnerManager";
import {
  PAYMENT_STATUSES,
  formatFee,
  type DefaultFees,
  type PartnersData,
} from "../partnerShared";

const BADGE: Record<string, string> = { ...ORDER_BADGE, CANCELLED: ORDER_BADGE.RETURNED };

/**
 * One partner's page: its totals, the fee it pays on each payment method, its
 * settings (webhook, return origins, key) and every payment it took, with the
 * same status and search filters as the old Partners list. Filters live in the
 * URL. Fees and settings are edited with `partners.manage`.
 */
export default function PartnerDetail({
  partner,
  data,
  defaultFees,
  canManage,
  filters,
}: {
  partner: ManagedPartner | null;
  data: PartnersData | null;
  defaultFees: DefaultFees | null;
  canManage: boolean;
  filters: { status: string | null; search: string };
}) {
  const t = useTranslations("PartnersList");
  const tProvider = useTranslations("PartnersList.provider");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [term, setTerm] = useState(filters.search);
  const [editingFees, setEditingFees] = useState(false);

  function update(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    if (!("page" in changes)) params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  useEffect(() => {
    if (term.trim() === filters.search) return;
    const id = setTimeout(() => update({ search: term.trim() || null }), 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  if (!partner) {
    return (
      <div className={PAGE_SCROLLER}>
        <BackButton text={t("detail.back")} />
        <p className="text-[1.6rem] text-neutral-600 leading-10 py-16 text-center">
          {t("detail.not_found")}
        </p>
      </div>
    );
  }

  const totals = data?.partners.find((p) => p.partnerId === partner.partnerId) ?? null;
  const rows = data?.payments.data ?? [];
  const meta = data?.payments.meta;
  const filtering = Boolean(filters.status || filters.search);
  const number = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });
  const date = (iso: string) =>
    new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const isOrganisation = Boolean(partner.organisationId);

  const tiles = [
    { key: "collected", value: number(totals?.collected.htg ?? 0), unit: "HTG" },
    { key: "net", value: number(totals?.owed.htg ?? 0), unit: "HTG" },
    { key: "held", value: number(totals?.held.htg ?? 0), unit: "HTG" },
    { key: "payments", value: (totals?.paid ?? 0).toLocaleString(locale), unit: null },
  ] as const;

  const head = TABLE_HEAD;
  const cell = TABLE_CELL;
  const badge =
    "py-[0.3rem] px-2 rounded-[30px] text-[1.1rem] font-bold leading-6 uppercase whitespace-nowrap";

  return (
    <div className={cn(PAGE_SCROLLER, "gap-0")} aria-busy={pending}>
      <div className="sticky top-0 z-20 bg-white pb-8 flex flex-col gap-6">
        <BackButton text={t("detail.back")} />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center gap-4 flex-wrap">
              <h3 className="font-primary font-medium text-[2.6rem] leading-12 text-black break-words">
                {partner.name}
              </h3>
              <Badge tone={partner.active ? "success" : "warning"}>
                {partner.active ? t("manage.active") : t("manage.paused_badge")}
              </Badge>
            </div>
            <p className="text-[1.4rem] leading-8 text-neutral-600">
              {partner.organisationName
                ? t("table.organisation", { name: partner.organisationName })
                : t("table.legacy")}
            </p>
          </div>
        </div>
      </div>

      <Reveal className="grid grid-cols-2 lg:grid-cols-4 border-b border-neutral-100">
        {tiles.map((tile, i) => (
          <div
            key={tile.key}
            className={cn(
              "py-6 pr-6 lg:pr-10 border-neutral-100",
              i % 2 === 1 && "pl-6 border-l lg:border-l-0",
              i > 0 && "lg:pl-10 lg:border-l",
              i >= 2 && "border-t lg:border-t-0",
            )}
          >
            <Metric label={t(`detail.tiles.${tile.key}`)}>
              {tile.value} {tile.unit && <Unit>{tile.unit}</Unit>}
            </Metric>
          </div>
        ))}
      </Reveal>

      <Reveal delay={0.03} className="grid grid-cols-1 xl:grid-cols-2 gap-8 pt-10">
        <section className={cn(CARD, "flex flex-col gap-6")}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h4 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
                {t("fees.title")}
              </h4>
              <p className="text-[1.3rem] leading-7 text-neutral-600">
                {isOrganisation ? t("fees.intro") : t("fees.legacy")}
              </p>
            </div>
            {canManage && isOrganisation && defaultFees && (
              <button
                type="button"
                onClick={() => setEditingFees(true)}
                className={cn(HEADER_PILL, PILL_TONE.neutral, "flex-none")}
              >
                {t("fees.edit")}
              </button>
            )}
          </div>
          {isOrganisation && (
            <div className="flex items-center justify-between gap-4 py-5 border-t border-neutral-100">
              <span className="text-[1.5rem] leading-8 text-deep-100">{t("fees.ticketwaze_fee")}</span>
              <span className="flex items-center gap-3">
                <span className="font-primary font-medium text-[1.7rem] text-black">
                  {formatFee(partner.fee, locale)}
                </span>
                <Badge tone={partner.fee.custom ? "primary" : "neutral"}>
                  {partner.fee.custom ? t("fees_badge.custom") : t("fees_badge.default")}
                </Badge>
              </span>
            </div>
          )}
        </section>

        <section className={cn(CARD, "flex flex-col gap-6")}>
          <h4 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
            {t("detail.settings")}
          </h4>
          <PartnerSettings partner={partner} canManage={canManage} />
        </section>
      </Reveal>

      <Reveal delay={0.05} className="flex flex-col gap-6 pt-12">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h4 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
            {t("list.title")}
          </h4>
          <div className="flex flex-wrap items-center gap-4">
            <FilterPill
              label={t("filters.status_label")}
              value={filters.status ?? "all"}
              defaultValue="all"
              placeholder={t("filters.status")}
              options={[
                { value: "all", label: t("filters.status") },
                ...PAYMENT_STATUSES.map((s) => ({ value: s, label: t(`filters.${s}`) })),
              ]}
              onChange={(v) => update({ status: v === "all" ? null : v })}
              pending={pending}
            />
            <SearchField
              value={term}
              onChange={setTerm}
              placeholder={t("filters.search")}
              className="flex w-full lg:w-[26rem]"
            />
          </div>
        </div>

        {rows.length > 0 && (
          <TableFrame minWidth="80rem" pending={pending}>
            <thead>
              <tr className="border-b border-neutral-100">
                <th className={head}>{t("list.table.reference")}</th>
                <th className={head}>{t("list.table.payer")}</th>
                <th className={head}>{t("list.table.provider")}</th>
                <th className={head}>{t("list.table.amount")}</th>
                <th className={head}>{t("list.table.date")}</th>
                <th className={head}>{t("list.table.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-neutral-100">
                  <td className={cn(cell, "whitespace-nowrap")}>
                    <span className="flex flex-col">
                      {row.reference}
                      <span className="text-[1.2rem] leading-6 text-neutral-500">
                        {t.has(`purpose.${row.purpose}`) ? t(`purpose.${row.purpose}`) : row.purpose}
                      </span>
                    </span>
                  </td>
                  <td className={cell}>
                    <span className="flex flex-col max-w-[22rem]">
                      <span className="truncate">{row.payerName ?? "—"}</span>
                      {row.payerEmail && (
                        <span className="truncate text-[1.2rem] leading-6 text-neutral-500">
                          {row.payerEmail}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className={cell}>{tProvider(row.provider)}</td>
                  <td className={cn(cell, "whitespace-nowrap")}>
                    <span className="flex flex-col">
                      {formatMoney(row.amount, row.currency, locale)}
                      {row.feeMode === "merchant" && row.net ? (
                        <span className="text-[1.2rem] leading-6 text-neutral-500">
                          {t("list.fee_split", {
                            fee: formatMoney(row.fee, row.currency, locale),
                            provider: formatMoney(row.providerFee, row.currency, locale),
                            net: formatMoney(
                              row.currency === "USD" ? row.net.usd : row.net.htg,
                              row.currency,
                              locale,
                            ),
                          })}
                        </span>
                      ) : (
                        row.fee > 0 && (
                          <span className="text-[1.2rem] leading-6 text-neutral-500">
                            {t("list.fee", { fee: formatMoney(row.fee, row.currency, locale) })}
                          </span>
                        )
                      )}
                    </span>
                  </td>
                  <td className={cn(cell, "whitespace-nowrap")}>{date(row.paidAt ?? row.createdAt)}</td>
                  <td className="py-6 pr-4">
                    <span className="flex flex-col items-start gap-2">
                      <span className={cn(badge, BADGE[row.status] ?? BADGE.PENDING)}>
                        {t(`status.${row.status}`)}
                      </span>
                      {row.status === "SUCCESSFUL" && row.balance && (
                        <span className="text-[1.1rem] leading-5 text-neutral-500">
                          {t(`list.balance.${row.balance}`)}
                        </span>
                      )}
                      {row.status === "SUCCESSFUL" && row.hasWebhook && !row.notifiedAt && (
                        <span className="text-[1.1rem] leading-5 text-[#C98A00]">
                          {t("not_notified")}
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
        )}

        {rows.length === 0 && (
          <EmptyState
            Icon={Briefcase}
            text={filtering ? t("list.no_results") : t("detail.no_history")}
            filtered={filtering}
          />
        )}

        {meta && meta.lastPage > 1 && (
          <TablePagination
            page={meta.currentPage}
            count={meta.lastPage}
            onChange={(page) => update({ page: page > 1 ? String(page) : null })}
            prevLabel={t("list.prev")}
            nextLabel={t("list.next")}
          />
        )}
      </Reveal>

      {editingFees && defaultFees && (
        <FeeEditorDialog
          mode="partner"
          partner={partner}
          defaults={defaultFees}
          onClose={() => setEditingFees(false)}
          onSaved={() => {
            setEditingFees(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
