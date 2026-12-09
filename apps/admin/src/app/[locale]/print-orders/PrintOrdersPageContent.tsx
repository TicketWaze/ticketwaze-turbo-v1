"use client";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { MoreCircle, Printer } from "iconsax-reactjs";
import { formatMoney } from "@ticketwaze/currency";
import { PAGE_SCROLLER } from "@/components/shared/PageTitle";
import FilterPill from "@/components/shared/FilterPill";
import SearchField from "@/components/shared/SearchField";
import TablePagination from "@/components/shared/TablePagination";
import { Reveal } from "@/components/shared/motion";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Metric, Unit } from "../analytics/parts";

export type PrintOrderStatus =
  | "quote_requested"
  | "awaiting_payment"
  | "paid"
  | "printing"
  | "delivered"
  | "cancelled";

export type PrintOrder = {
  orderId: string;
  eventId: string;
  eventName: string | null;
  eventSlug: string | null;
  organisationName: string | null;
  organisationEmail: string | null;
  ticketType: string | null;
  kind: "basic" | "custom";
  status: PrintOrderStatus;
  quantity: number;
  unitPriceHtg: number | null;
  totalHtg: number | null;
  brief: string | null;
  /** Reference images the organisation uploaded with a custom brief. */
  designImages: string[];
  delivery: { name: string; address: string; city: string; country: string };
  whatsapp: string;
  paymentMethod: string | null;
  paidAt: string | null;
  batchId: string | null;
  adminNote: string | null;
  /** What printing cost Ticketwaze, entered when the order went to printing. */
  printCostHtg: number | null;
  createdAt: string;
};

export type PrintOrdersData = {
  orders: PrintOrder[];
  meta: { total: number; page: number; perPage: number; lastPage: number };
  stats: { total: number; revenueHtg: number; toQuote: number; toPrint: number };
};

export const PRINT_STATUSES: PrintOrderStatus[] = [
  "quote_requested",
  "awaiting_payment",
  "paid",
  "printing",
  "delivered",
  "cancelled",
];

/** Same palette as the Payments list's status badges. */
export const PRINT_BADGE: Record<PrintOrderStatus, string> = {
  quote_requested: "bg-warning/15 text-[#C98A00]",
  awaiting_payment: "bg-warning/15 text-[#C98A00]",
  paid: "bg-primary-50 text-primary-500",
  printing: "bg-primary-50 text-primary-500",
  delivered: "bg-success/10 text-success",
  cancelled: "bg-neutral-100 text-neutral-700",
};

/** The short reference shown for an order: the start of its id. */
export const shortOrderId = (orderId: string) => orderId.slice(0, 8).toUpperCase();

/**
 * Admin → Orders: the printed tickets organisations ordered from their
 * dashboard. Same layout as Payments: a heading, three summary tiles, then one
 * row per order with a status filter, a search and numbered pages. A row opens
 * the order's page. See the API's AdminPrintOrdersController.
 */
export default function PrintOrdersPageContent({
  data,
  filters,
}: {
  data: PrintOrdersData | null;
  filters: { status: string | null; search: string };
}) {
  const t = useTranslations("PrintOrders");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [term, setTerm] = useState(filters.search);

  function update(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    // Any new filter starts again from the first page.
    if (!("page" in changes)) params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  // Search follows typing, 300 ms after the last key.
  useEffect(() => {
    if (term.trim() === filters.search) return;
    const id = setTimeout(() => update({ search: term.trim() || null }), 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const rows = data?.orders ?? [];
  const meta = data?.meta;
  const filtering = Boolean(filters.status || filters.search);
  const number = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });

  const tiles = data
    ? [
        { key: "total", figure: number(data.stats.total) },
        {
          key: "revenue",
          figure: (
            <>
              {number(data.stats.revenueHtg)} <Unit>HTG</Unit>
            </>
          ),
        },
        { key: "attention", figure: number(data.stats.toQuote + data.stats.toPrint) },
      ]
    : [];

  const head = "font-bold text-[1.1rem] pb-6 leading-6 text-deep-100 uppercase text-left";
  const cell = "py-6 pr-4 text-[1.5rem] leading-8 text-deep-100";
  const badge =
    "py-[0.3rem] px-2 rounded-[30px] text-[1.1rem] font-bold leading-6 uppercase whitespace-nowrap";

  return (
    <div className={cn(PAGE_SCROLLER, "gap-0")} aria-busy={pending}>
      <div className="sticky top-0 z-20 bg-white pb-8 flex items-center justify-between gap-6">
        <h3 className="font-primary font-medium text-[2.6rem] leading-12 text-black">
          {t("title")}
        </h3>
      </div>

      <Reveal className="grid grid-cols-2 lg:grid-cols-3 border-b border-neutral-100">
        {tiles.map((tile, i) => (
          <div
            key={tile.key}
            title={t(`hints.${tile.key}`)}
            className={cn(
              "py-6 pr-6 lg:pr-10 border-neutral-100",
              i === 1 && "pl-6 lg:pl-10 border-l",
              i === 2 &&
                "col-span-2 lg:col-span-1 border-t lg:border-t-0 lg:pl-10 lg:border-l",
            )}
          >
            <Metric label={t(`tiles.${tile.key}`)}>{tile.figure}</Metric>
          </div>
        ))}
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
                ...PRINT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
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

        <div className={cn("overflow-x-auto transition-opacity", pending && "opacity-60")}>
          <table className="w-full min-w-[80rem] border-collapse">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className={head}>{t("list.table.id")}</th>
                <th className={head}>{t("list.table.activity")}</th>
                <th className={head}>{t("list.table.tickets")}</th>
                <th className={head}>{t("list.table.amount")}</th>
                <th className={head}>{t("list.table.status")}</th>
                <th className={head}>
                  <span className="sr-only">{t("list.table.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.orderId}
                  onClick={() => router.push(`/print-orders/${row.orderId}`)}
                  className="border-b border-neutral-100 cursor-pointer hover:bg-neutral-50 transition-colors"
                >
                  <td className={cn(cell, "whitespace-nowrap")}>
                    {shortOrderId(row.orderId)}
                  </td>
                  <td className={cell}>
                    <span className="flex flex-col max-w-[26rem]">
                      <span className="truncate" title={row.eventName ?? ""}>
                        {row.eventName ?? "—"}
                      </span>
                      <span
                        className="truncate text-[1.3rem] leading-6 text-neutral-500"
                        title={row.organisationName ?? ""}
                      >
                        {row.organisationName ?? "—"}
                      </span>
                    </span>
                  </td>
                  <td className={cell}>
                    <span className="flex items-center gap-3">
                      {row.quantity} × {row.ticketType ?? "—"}
                      {row.kind === "custom" && (
                        <span className="shrink-0 bg-primary-50 text-primary-500 text-[1rem] font-bold uppercase rounded-[30px] px-2 py-[0.2rem]">
                          {t("kind.custom")}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className={cn(cell, "whitespace-nowrap")}>
                    {row.totalHtg != null ? formatMoney(row.totalHtg, "HTG", locale) : "—"}
                  </td>
                  <td className="py-6 pr-4">
                    <span className={cn(badge, PRINT_BADGE[row.status])}>
                      {t(`status.${row.status}`)}
                    </span>
                  </td>
                  <td className="py-6 text-right">
                    <span
                      aria-hidden
                      className="relative w-[2rem] h-[2rem] shrink-0 rounded-full bg-neutral-100 inline-flex items-center justify-center"
                    >
                      <MoreCircle size="10" variant="Bulk" color="#737C8A" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data === null ? (
          <p className="text-[1.6rem] text-failure leading-10 text-center py-16">
            {t("list.load_error")}
          </p>
        ) : (
          rows.length === 0 &&
          (filtering ? (
            <p className="text-[1.6rem] text-neutral-600 leading-10 text-center py-16">
              {t("list.no_results")}
            </p>
          ) : (
            <div className="flex flex-col items-center gap-10 py-16">
              <div className="rounded-full bg-neutral-100 p-6">
                <div className="rounded-full bg-neutral-200 p-8">
                  <Printer size="44" variant="Bulk" color="#454A53" />
                </div>
              </div>
              <p className="max-w-[44rem] text-[1.6rem] text-neutral-600 leading-9 text-center">
                {t("list.no_history")}
              </p>
            </div>
          ))
        )}

        {meta && meta.lastPage > 1 && (
          <TablePagination
            page={meta.page}
            count={meta.lastPage}
            onChange={(page) => update({ page: page > 1 ? String(page) : null })}
            prevLabel={t("list.prev")}
            nextLabel={t("list.next")}
          />
        )}
      </Reveal>
    </div>
  );
}
