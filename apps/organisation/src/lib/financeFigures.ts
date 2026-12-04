import { Order, Organisation, Ticket } from "@ticketwaze/typescript-config";
import { ticketOrganisationAmount } from "@/lib/ticketEarnings";

/**
 * The Finance page's three figures (Figma "Total Revenue · Total Profit ·
 * Balance") and the withdrawal summary's breakdown, from one place so the two
 * screens can never disagree:
 *
 * - Revenue — what buyers paid for the tickets (face price), in `currency`.
 * - Profit  — what the organisation keeps of it (`ticketOrganisationAmount`).
 * - Fees    — the difference, i.e. what Ticketwaze took. Zero on activities
 *             where the buyer carries the fees on top.
 * - Balance / pending — the ledger's available and pending balances.
 *
 * Returned tickets count in none of them. Restaurant and counter sales issue no
 * tickets, so they are not in revenue or profit, but they are in the balance.
 *
 * Ticketwaze Pay counts: what customers paid its hooks is revenue (gross) and
 * what the organisation was credited after the fee is profit (net). Both screens
 * that call this pass the same `pay` from the API, so they cannot disagree.
 */
export function financeFigures(
  orders: Order[],
  organisation: Pick<
    Organisation,
    | "availableBalance"
    | "usdAvailableBalance"
    | "pendingBalance"
    | "usdPendingBalance"
  >,
  currency: string,
  pay?: { gross: { htg: number; usd: number }; net: { htg: number; usd: number } } | null,
) {
  // Each ticket with whether its event is online — an unused giveaway seat
  // earns only there (see `ticketOrganisationAmount`).
  const tickets: { ticket: Ticket; online: boolean }[] = orders
    .flatMap((order) =>
      (order.tickets ?? []).map((ticket) => ({
        ticket,
        online: order.activity?.eventCategory === "meet",
      })),
    )
    .filter(({ ticket }) => ticket.status !== "RETURNED");
  const round = (n: number) => Math.round(n * 100) / 100;
  const isUsd = currency === "USD";
  const payGross = pay ? Number(isUsd ? pay.gross.usd : pay.gross.htg) || 0 : 0;
  const payNet = pay ? Number(isUsd ? pay.net.usd : pay.net.htg) || 0 : 0;
  const revenue = round(
    tickets.reduce(
      (sum, { ticket }) =>
        sum +
        (Number(
          currency === "USD" ? ticket.ticketUsdPrice : ticket.ticketPrice,
        ) || 0),
      0,
    ) + payGross,
  );
  const profit = round(
    tickets.reduce(
      (sum, { ticket, online }) =>
        sum + ticketOrganisationAmount(ticket, currency, online),
      0,
    ) + payNet,
  );
  return {
    revenue,
    profit,
    fees: round(Math.max(0, revenue - profit)),
    balance:
      Number(
        isUsd
          ? organisation.usdAvailableBalance
          : organisation.availableBalance,
      ) || 0,
    pending:
      Number(
        isUsd ? organisation.usdPendingBalance : organisation.pendingBalance,
      ) || 0,
  };
}

/** "12,800" / "96.94" in the viewer's locale, at most two decimals. */
export function formatMoney(value: number, locale: string) {
  return value.toLocaleString(locale, { maximumFractionDigits: 2 });
}
