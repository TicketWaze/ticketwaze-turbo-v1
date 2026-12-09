/**
 * TICKETWAZE PAY, as the organisation dashboard sees it. The shapes mirror the
 * API's `/organisations/:id/pay` endpoints (api: organisation_pay_controller).
 *
 * An organisation has any number of HOOKS: one per website or app, each with its
 * own API key, webhook, return addresses, payments and totals.
 */

export type PayProvider = "moncash" | "natcash" | "stripe";
export type PayStatus = "PENDING" | "SUCCESSFUL" | "FAILED" | "CANCELLED";

/** An amount in both currencies, each at the rate it was paid. */
export interface PayMoney {
  htg: number;
  usd: number;
}

/** What a hook (or all of them) collected. Paid payments only. */
export interface PayStats {
  payments: number;
  /** What the customers paid. */
  gross: PayMoney;
  /** What the organisation was credited after the fee. */
  net: PayMoney;
  /** Of the net, what is still in the pending balance. */
  held: PayMoney;
  lastPaymentAt: string | null;
}

export interface PayHook {
  hookId: string;
  name: string;
  active: boolean;
  /** The first characters of the API key, to tell keys apart. The key itself is never readable. */
  apiKeyPrefix: string;
  webhookUrl: string | null;
  hasWebhookSecret: boolean;
  returnOrigins: string[];
  createdAt: string;
  stats: PayStats;
}

export interface PayOverview {
  kycStatus: "unverified" | "pending" | "approved" | "rejected";
  /** What is taken out of each payment, by provider (0.025 = 2.5%). */
  rates: Record<"moncash" | "natcash" | "stripe", number>;
  holdDays: number;
  hooks: PayHook[];
  totals: PayStats & { hooks: number; activeHooks: number };
}

/** Shown once, right after they are created: the API never serves them again. */
export interface PayCredentials {
  apiKey?: string;
  webhookSecret?: string;
}

export interface PayPayment {
  id: string;
  hook: { id: string; name: string };
  reference: string;
  purpose: string;
  description: string | null;
  provider: PayProvider;
  status: PayStatus;
  /** What the payer was charged, in `currency`. */
  amount: number;
  currency: "HTG" | "USD";
  /** What was taken out of it, in `currency`. */
  fee: number;
  feeRate: number;
  htgAmount: number;
  usdAmount: number;
  netHtgAmount: number | null;
  netUsdAmount: number | null;
  transactionId: string | null;
  paidAt: string | null;
  createdAt: string;
  /** Where the money is: the pending balance, the available one, or nowhere yet. */
  balance: "pending" | "available" | null;
  /** When a pending payment becomes withdrawable. */
  availableAt: string | null;
}

export interface PayPaymentsPage {
  payments: PayPayment[];
  meta: { total: number; page: number; limit: number };
  totals: { count: number; gross: PayMoney; net: PayMoney };
}

/** What the Finance page reads from `/transactions`: Pay's totals and its latest paid payments. */
export interface FinancePay {
  hooks: number;
  payments: number;
  gross: PayMoney;
  net: PayMoney;
  recent: {
    id: string;
    reference: string;
    hook: string;
    provider: PayProvider;
    currency: "HTG" | "USD";
    amount: number;
    fee: number;
    netHtgAmount: number | null;
    netUsdAmount: number | null;
    paidAt: string | null;
    balance: "pending" | "available";
    availableAt: string | null;
  }[];
}

export const PAY_PAGE_SIZE = 10;

/**
 * The developer guide (PDF), in the dashboard's language. Built from the API's
 * docs/ticketwaze-pay/build-guide.mjs into public/docs.
 */
export function payGuideUrl(locale: string) {
  return `/docs/ticketwaze-pay-developer-guide-${locale === "fr" ? "fr" : "en"}.pdf`;
}

/** `0.035` → `3.5`: a rate as the percentage people read. */
export function percent(rate: number) {
  return Number((rate * 100).toFixed(2));
}

/** One origin per line (or comma): what the organisation types in the addresses field. */
export function parseList(value: string): string[] {
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** An amount in the organisation's own currency. */
export function inCurrency(money: PayMoney, currency: "HTG" | "USD") {
  return currency === "USD" ? money.usd : money.htg;
}
