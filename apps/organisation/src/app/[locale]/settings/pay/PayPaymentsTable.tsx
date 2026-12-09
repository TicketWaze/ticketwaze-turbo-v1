"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { motion } from "motion/react";
import { Money3 } from "iconsax-reactjs";
import { ListPayPayments } from "@/actions/PayActions";
import FilterPill from "@/components/shared/FilterPill";
import SearchField from "@/components/shared/SearchField";
import TablePagination from "@/components/shared/TablePagination";
import { formatMoney } from "@/lib/financeFigures";
import {
  PAY_PAGE_SIZE,
  percent,
  type PayPayment,
  type PayPaymentsPage,
  type PayStatus,
} from "@/lib/pay";
import { cn } from "@/lib/utils";
import {
  cellClass,
  headClass as baseHeadClass,
  StatusPill,
} from "@/app/[locale]/finance/components/financeParts";

// Headings wrap rather than run into the next column.
const headClass = cn(baseHeadClass, "whitespace-normal align-bottom");

const STATUS_COLOURS: Record<PayStatus, string> = {
  SUCCESSFUL: "#349C2E",
  PENDING: "#EA961C",
  FAILED: "#DE0028",
  CANCELLED: "#737C8A",
};

function rowMotion(i: number) {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.25, delay: Math.min(i * 0.025, 0.2) },
  };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * What the hooks collected, newest first: the reference the organisation's
 * server gave, which hook and how the payer paid, what they were charged
 * (gross), what was taken out and what the organisation receives (net), and
 * where that money is now (the pending balance until the hold has passed, then
 * available to withdraw).
 *
 * `hookId` scopes it to one hook (its own page); without it every hook is here,
 * with a hook column and, when there are several, a hook filter. The API
 * paginates, so a filter, a search or a page turn asks it again; the first page
 * comes with the screen.
 */
export default function PayPaymentsTable({
  initial,
  hooks = [],
  hookId,
}: {
  initial: PayPaymentsPage;
  hooks?: { id: string; name: string }[];
  hookId?: string;
}) {
  const t = useTranslations("Finance.pay");
  const tf = useTranslations("Finance");
  const locale = useLocale();
  const [status, setStatus] = useState<"all" | PayStatus>("all");
  const [hookFilter, setHookFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [loading, startLoading] = useTransition();
  // Only the latest request may land: a slow answer to an earlier filter must
  // not overwrite a newer one.
  const latest = useRef(0);
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (typing.current) clearTimeout(typing.current);
    },
    [],
  );

  const scope = hookId ?? (hookFilter === "all" ? undefined : hookFilter);

  const load = (next: {
    hookId?: string;
    status: "all" | PayStatus;
    search: string;
    page: number;
  }) => {
    const id = ++latest.current;
    startLoading(async () => {
      const result = await ListPayPayments(next, locale);
      if (id !== latest.current) return;
      setFailed(!result.ok);
      if (result.ok) setData(result.data);
    });
  };

  const changeStatus = (next: "all" | PayStatus) => {
    setStatus(next);
    setPage(1);
    load({ hookId: scope, status: next, search: query, page: 1 });
  };
  const changeHook = (next: string) => {
    setHookFilter(next);
    setPage(1);
    load({
      hookId: next === "all" ? undefined : next,
      status,
      search: query,
      page: 1,
    });
  };
  const changePage = (next: number) => {
    setPage(next);
    load({ hookId: scope, status, search: query, page: next });
  };
  // Typing settles for a moment before it asks the API.
  const changeQuery = (next: string) => {
    setQuery(next);
    setPage(1);
    if (typing.current) clearTimeout(typing.current);
    typing.current = setTimeout(
      () => load({ hookId: scope, status, search: next, page: 1 }),
      350,
    );
  };
  const clearFilters = () => {
    if (typing.current) clearTimeout(typing.current);
    setQuery("");
    setStatus("all");
    setHookFilter("all");
    setPage(1);
    load({ hookId, status: "all", search: "", page: 1 });
  };

  const filtering =
    status !== "all" || query.trim() !== "" || (!hookId && hookFilter !== "all");
  const pageCount = Math.max(1, Math.ceil(data.meta.total / PAY_PAGE_SIZE));
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const money = (value: number, currency: string) =>
    `${formatMoney(value, locale)} ${currency}`;
  const showHook = !hookId;

  const statusLabel: Record<PayStatus, string> = {
    SUCCESSFUL: t("status.successful"),
    PENDING: t("status.pending"),
    FAILED: t("status.failed"),
    CANCELLED: t("status.cancelled"),
  };
  const statusOptions = [
    { value: "all", label: tf("filters.all") },
    ...(Object.keys(statusLabel) as PayStatus[]).map((value) => ({
      value,
      label: statusLabel[value],
    })),
  ];
  const hookOptions = [
    { value: "all", label: t("table.all_hooks") },
    ...hooks.map((hook) => ({ value: hook.id, label: hook.name })),
  ];

  const where = (payment: PayPayment) => {
    if (payment.status !== "SUCCESSFUL") return null;
    if (payment.balance === "available") return t("table.available");
    return payment.availableAt
      ? t("table.available_on", { date: date(payment.availableAt) })
      : null;
  };

  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
          {t("table.title")}
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          {showHook && hooks.length > 1 && (
            <FilterPill
              label={t("table.all_hooks")}
              value={hookFilter}
              defaultValue="all"
              placeholder={t("table.all_hooks")}
              options={hookOptions}
              onChange={changeHook}
            />
          )}
          <FilterPill
            label={tf("filters.all")}
            value={status}
            defaultValue="all"
            placeholder={tf("filters.all")}
            options={statusOptions}
            onChange={(value) => changeStatus(value as "all" | PayStatus)}
          />
          <SearchField
            value={query}
            onChange={changeQuery}
            placeholder={t("table.search")}
            className="flex flex-1 lg:w-[24.3rem] lg:flex-none min-w-0"
          />
        </div>
      </div>

      {failed && (
        <p role="alert" className="font-sans text-[1.4rem] text-failure">
          {t("table.load_failed")}
        </p>
      )}

      {data.meta.total === 0 && !filtering ? (
        <motion.div
          className="flex flex-col items-center gap-6 py-10 text-center"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <div className="w-[11rem] h-[11rem] rounded-full flex items-center justify-center bg-neutral-100">
            <div className="w-[8rem] h-[8rem] rounded-full flex items-center justify-center bg-neutral-200">
              <Money3 size="40" color="#0d0d0d" variant="Bulk" aria-hidden />
            </div>
          </div>
          <p className="font-sans text-[1.6rem] leading-[2.4rem] text-neutral-600 max-w-[40rem]">
            {t("table.empty")}
          </p>
        </motion.div>
      ) : data.payments.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="font-sans text-[1.5rem] text-neutral-600">
            {t("table.no_match")}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="font-sans text-[1.4rem] text-primary-500 cursor-pointer"
          >
            {tf("transactions.clear_filters")}
          </button>
        </div>
      ) : (
        <div className={cn(loading && "opacity-60 transition-opacity")}>
          <table className="w-full table-fixed">
            <thead>
              <tr className="border-b border-neutral-100">
                <th className={cn(headClass, "w-[16rem] lg:w-[18rem]")}>
                  {t("table.reference")}
                </th>
                {showHook && (
                  <th className={cn(headClass, "hidden lg:table-cell")}>
                    {t("table.hook")}
                  </th>
                )}
                <th className={cn(headClass, "hidden xl:table-cell w-[10rem]")}>
                  {t("table.method")}
                </th>
                <th className={cn(headClass, "hidden lg:table-cell")}>
                  {t("table.gross")}
                </th>
                <th className={headClass}>{t("table.net")}</th>
                <th className={cn(headClass, "w-[13rem] lg:w-[16rem]")}>
                  {t("table.status")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((payment, i) => {
                const net = round2(payment.amount - payment.fee);
                const note = where(payment);
                return (
                  <motion.tr
                    key={`${page}-${payment.id}`}
                    {...rowMotion(i)}
                    className="border-b border-neutral-100"
                  >
                    <td className={cn(cellClass, "truncate")}>
                      <span className="block truncate">{payment.reference}</span>
                      <span className="block truncate text-[1.2rem] leading-6 text-neutral-500">
                        {date(payment.createdAt)}
                      </span>
                    </td>
                    {showHook && (
                      <td className={cn(cellClass, "hidden lg:table-cell truncate")}>
                        {payment.hook.name}
                      </td>
                    )}
                    <td className={cn(cellClass, "hidden xl:table-cell")}>
                      {t(`provider.${payment.provider}`)}
                    </td>
                    <td className={cn(cellClass, "hidden lg:table-cell")}>
                      {money(payment.amount, payment.currency)}
                      <span className="block text-[1.2rem] leading-6 text-neutral-500">
                        {t("table.fee_line", {
                          fee: money(payment.fee, payment.currency),
                          rate: formatMoney(percent(payment.feeRate), locale),
                        })}
                      </span>
                    </td>
                    <td
                      className={cn(
                        cellClass,
                        "font-medium",
                        payment.status !== "SUCCESSFUL" &&
                          "text-neutral-500 font-normal",
                      )}
                    >
                      {money(net, payment.currency)}
                    </td>
                    <td className={cellClass}>
                      <StatusPill colour={STATUS_COLOURS[payment.status]}>
                        {statusLabel[payment.status]}
                      </StatusPill>
                      {note && (
                        <span className="block mt-1 text-[1.2rem] leading-6 text-neutral-500">
                          {note}
                        </span>
                      )}
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
          {pageCount > 1 && (
            <div className="flex justify-center pt-8">
              <TablePagination
                page={page}
                count={pageCount}
                onChange={changePage}
                prevLabel={tf("page_prev")}
                nextLabel={tf("page_next")}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
