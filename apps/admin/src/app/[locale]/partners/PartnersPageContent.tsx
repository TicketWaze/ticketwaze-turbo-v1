"use client";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Briefcase } from "iconsax-reactjs";
import { formatMoney } from "@ticketwaze/currency";
import { PAGE_SCROLLER } from "@/components/shared/PageTitle";
import SearchField from "@/components/shared/SearchField";
import FilterPill from "@/components/shared/FilterPill";
import { Reveal } from "@/components/shared/motion";
import {
  Badge,
  EmptyState,
  HEADER_PILL,
  PILL_TONE,
  RowMore,
  TABLE_CELL,
  TABLE_HEAD,
  TABLE_ROW,
  TableFrame,
} from "@/components/shared/DataTable";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Metric, Unit } from "../analytics/parts";
import { AddPartnerButton } from "./PartnerManager";
import FeeEditorDialog from "./FeeEditorDialog";
import { type DefaultFees, type PartnersData } from "./partnerShared";
import PartnersPeriodFilter from "./PartnersPeriodFilter";
import type { PartnerRange } from "./partnerPeriod";

/**
 * Admin › Partners (Ticketwaze Pay): the platforms and organisations taking
 * payments through Ticketwaze Pay. Summary tiles on top, then one row per
 * partner; a row opens the partner's own page (/partners/[id]) with its
 * payments, fees and settings. This money is owed to the partners, so it is
 * never counted in Payments, Finance or Analytics. See the API's
 * services/admin_partner_payments.ts.
 *
 * With `partners.manage` the page also offers "Add partner" (an organisation's
 * account) and "Default fees", the fee every partner pays on each method unless
 * it has its own. `defaultFees` is null when the API could not be asked.
 */
export default function PartnersPageContent({
  data,
  defaultFees,
  canManage,
  range,
}: {
  data: PartnersData | null;
  defaultFees: DefaultFees | null;
  canManage: boolean;
  range: PartnerRange;
}) {
  const t = useTranslations("PartnersList");
  const locale = useLocale();
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "paused">("all");
  const [editingDefaults, setEditingDefaults] = useState(false);

  const summary = data?.summary;
  const partners = useMemo(() => {
    const needle = term.trim().toLowerCase();
    return (data?.partners ?? []).filter(
      (partner) =>
        (status === "all" || (status === "active") === partner.active) &&
        (!needle ||
          partner.name.toLowerCase().includes(needle) ||
          partner.slug.includes(needle) ||
          (partner.organisation?.name.toLowerCase().includes(needle) ?? false)),
    );
  }, [data, term, status]);

  const number = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });
  const filtering = term.trim() !== "" || status !== "all";

  // Four questions, in the order they are asked of this page: what did payers
  // pay, what did the organisations get, what did WE keep, and how many
  // organisations are on it. The period filter applies to all of them.
  const tiles = summary
    ? [
        {
          key: "payers",
          value: number(summary.collected),
          unit: "HTG",
          note: t("summary.payers_note", { count: summary.payments }),
        },
        {
          key: "organisations",
          value: number(summary.owed),
          unit: "HTG",
          note:
            summary.held > 0
              ? t("summary.organisations_note_held", { held: formatMoney(summary.held, "HTG", locale) })
              : t("summary.organisations_note"),
        },
        {
          key: "earnings",
          value: number(summary.margin),
          unit: "HTG",
          note: t("summary.earnings_note", {
            fees: formatMoney(summary.fees, "HTG", locale),
            costs: formatMoney(summary.providerCosts, "HTG", locale),
          }),
        },
        {
          key: "partners",
          value: summary.organisationPartners.toLocaleString(locale),
          unit: null,
          note:
            summary.partners > summary.organisationPartners
              ? t("summary.partners_note_legacy", {
                  active: summary.activeOrganisationPartners,
                  legacy: summary.partners - summary.organisationPartners,
                })
              : t("summary.partners_note", { active: summary.activeOrganisationPartners }),
        },
      ]
    : [];

  return (
    <div className={cn(PAGE_SCROLLER, "gap-0")}>
      <div className="sticky top-0 z-20 bg-white pb-8 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h3 className="font-primary font-medium text-[2.6rem] leading-12 text-black">
            {t("title")}
          </h3>
          <p className="text-[1.4rem] leading-8 text-neutral-600 max-w-[64rem]">{t("intro")}</p>
        </div>
        {canManage && (
          <div className="flex items-center gap-3">
            {defaultFees && (
              <button
                type="button"
                onClick={() => setEditingDefaults(true)}
                className={cn(HEADER_PILL, PILL_TONE.neutral, "flex-none")}
              >
                {t("default_fees")}
              </button>
            )}
            <AddPartnerButton />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <PartnersPeriodFilter range={range} />
        <p className="text-[1.3rem] leading-6 text-neutral-500">{t("period.hint")}</p>
      </div>

      <Reveal className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-neutral-100">
        {tiles.map((tile, i) => (
          <div
            key={tile.key}
            title={t(`summary.hints.${tile.key}`)}
            className={cn(
              "py-6 pr-6 lg:pr-10 border-neutral-100",
              i % 2 === 1 && "pl-6 border-l lg:border-l-0",
              i > 0 && "lg:pl-10 lg:border-l",
              i >= 2 && "border-t lg:border-t-0",
            )}
          >
            <Metric label={t(`summary.${tile.key}`)} note={tile.note}>
              {tile.value} {tile.unit && <Unit>{tile.unit}</Unit>}
            </Metric>
          </div>
        ))}
      </Reveal>

      <Reveal delay={0.05} className="flex flex-col gap-6 pt-12">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h4 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
            {t("table.title")}
          </h4>
          <div className="flex flex-wrap items-center gap-4">
            <FilterPill
              label={t("filters.status_label")}
              value={status}
              defaultValue="all"
              placeholder={t("filters.status")}
              options={[
                { value: "all", label: t("filters.status") },
                { value: "active", label: t("filters.active") },
                { value: "paused", label: t("filters.paused") },
              ]}
              onChange={(v) => setStatus(v as "all" | "active" | "paused")}
            />
            <SearchField
              value={term}
              onChange={setTerm}
              placeholder={t("table.search")}
              className="flex w-full lg:w-[26rem]"
            />
          </div>
        </div>

        {partners.length === 0 ? (
          <EmptyState
            Icon={Briefcase}
            text={filtering ? t("table.no_results") : t("table.empty")}
            filtered={filtering}
          />
        ) : (
          <TableFrame minWidth="84rem">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className={TABLE_HEAD}>{t("table.partner")}</th>
                <th className={TABLE_HEAD}>{t("table.collected")}</th>
                <th className={TABLE_HEAD}>{t("table.net")}</th>
                <th className={TABLE_HEAD}>{t("table.payments")}</th>
                <th className={TABLE_HEAD}>{t("table.fees")}</th>
                <th className={TABLE_HEAD}>{t("table.status")}</th>
                <th className={TABLE_HEAD}>
                  <span className="sr-only">{t("table.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {partners.map((partner) => (
                <tr
                  key={partner.partnerId}
                  className={TABLE_ROW}
                  onClick={() => router.push(`/partners/${partner.partnerId}`)}
                >
                  <td className={TABLE_CELL}>
                    <span className="flex flex-col max-w-[26rem]">
                      <span className="font-medium truncate">{partner.name}</span>
                      <span className="text-[1.2rem] leading-6 text-neutral-500 truncate">
                        {partner.organisation
                          ? t("table.organisation", { name: partner.organisation.name })
                          : t("table.legacy")}
                      </span>
                    </span>
                  </td>
                  <td className={cn(TABLE_CELL, "whitespace-nowrap")}>
                    {formatMoney(partner.collected.htg, "HTG", locale)}
                  </td>
                  <td className={cn(TABLE_CELL, "whitespace-nowrap")}>
                    <span className="flex flex-col">
                      {formatMoney(partner.owed.htg, "HTG", locale)}
                      {partner.held.htg > 0 && (
                        <span className="text-[1.2rem] leading-6 text-neutral-500">
                          {t("table.held", { held: formatMoney(partner.held.htg, "HTG", locale) })}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className={TABLE_CELL}>{partner.paid.toLocaleString(locale)}</td>
                  <td className="py-6 pr-4">
                    <Badge tone={partner.customFees ? "primary" : "neutral"}>
                      {partner.customFees ? t("fees_badge.custom") : t("fees_badge.default")}
                    </Badge>
                  </td>
                  <td className="py-6 pr-4">
                    <Badge tone={partner.active ? "success" : "warning"}>
                      {partner.active ? t("manage.active") : t("manage.paused_badge")}
                    </Badge>
                  </td>
                  <td className="py-6 text-right">
                    <RowMore />
                  </td>
                </tr>
              ))}
            </tbody>
          </TableFrame>
        )}
      </Reveal>

      {editingDefaults && defaultFees && (
        <FeeEditorDialog
          mode="default"
          defaults={defaultFees}
          onClose={() => setEditingDefaults(false)}
          onSaved={() => {
            setEditingDefaults(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
