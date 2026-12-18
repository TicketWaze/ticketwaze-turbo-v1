import { formatMoney } from "@ticketwaze/currency";

/** Shared by the Partners list, a partner's page and the dialogs behind them. */

export type Money = { htg: number; usd: number };

export type Provider = "moncash" | "natcash" | "stripe";
export const PROVIDERS: Provider[] = ["moncash", "natcash", "stripe"];

/**
 * Ticketwaze's fee on a payment: a percentage of it, or a fixed amount in HTG
 * (card payments are converted to USD). It comes out of what the partner is
 * credited, and the provider's own fees are inside it.
 */
export type FeeRule = { type: "percent" | "fixed"; value: number };
/** A partner's fee, and whether it is its own or follows the global one. */
export type PartnerFee = FeeRule & { custom: boolean };

/** The global fee: which kind applies, and the value of each kind. */
export type FeeChoice = { type: FeeRule["type"]; percent: number; fixedHtg: number };
export type DefaultFees = { fee: FeeChoice };

/** Who bears a payment's provider fee. Always Ticketwaze: the provider's fees are inside its fee. */
export type ProviderBearer = "ticketwaze";

/** "5%" or "100.00 HTG" */
export function formatFee(rule: FeeRule, locale: string) {
  if (rule.type === "percent") {
    return `${rule.value.toLocaleString(locale, { maximumFractionDigits: 4 })}%`;
  }
  return formatMoney(rule.value, "HTG", locale);
}

/** What a payment of `base` would cost in fees: the same rule as the API's `feeOn`. */
export function feeOn(rule: FeeRule, base: number) {
  const fee = rule.type === "percent" ? (base * rule.value) / 100 : Math.min(base, rule.value);
  return Math.round(fee * 100) / 100;
}

export type PartnerRow = {
  partnerId: string;
  slug: string;
  name: string;
  active: boolean;
  createdAt: string;
  customFees: boolean;
  paid: number;
  unnotified: number;
  /** The organisation this account pays into; null for a legacy partner. */
  organisation: { id: string; name: string } | null;
  collected: Money;
  /** What the partner is owed: the price, or for an organisation what it was credited after fees. */
  owed: Money;
  /** Of that, what an organisation still holds in its pending balance. */
  held: Money;
  byProvider: { moncashHtg: number; stripeUsd: number };
  /** Ticketwaze's fees on this partner's payments, and what is left once the provider is paid (HTG). */
  fees: number;
  margin: number;
};

export type PartnerPayment = {
  id: string;
  partner: { slug: string; name: string };
  reference: string;
  purpose: string;
  provider: Provider;
  status: "SUCCESSFUL" | "PENDING" | "FAILED" | "CANCELLED";
  amount: number;
  fee: number;
  feeMode: "payer" | "merchant";
  feeRate: number;
  /** What the provider charged Ticketwaze, and who bore it. */
  providerFee: number;
  providerFeeBearer: ProviderBearer;
  /** What Ticketwaze kept once the provider was paid (an organisation's account only). */
  margin: number | null;
  /** What the organisation was credited (an organisation's account only). */
  net: Money | null;
  balance: "pending" | "available" | null;
  currency: "HTG" | "USD";
  transactionId: string | null;
  payerName: string | null;
  payerEmail: string | null;
  paidAt: string | null;
  hasWebhook: boolean;
  notifiedAt: string | null;
  createdAt: string;
};

export type PartnersSummary = {
  collected: number;
  owed: number;
  fees: number;
  margin: number;
  held: number;
  payments: number;
  partners: number;
  activePartners: number;
  /** What the providers took out of the fees (HTG). */
  providerCosts: number;
  /** Accounts that pay into an organisation, apart from legacy ones. */
  organisationPartners: number;
  activeOrganisationPartners: number;
};

export type PartnersData = {
  summary: PartnersSummary;
  partners: PartnerRow[];
  payments: {
    data: PartnerPayment[];
    meta: { total: number; perPage: number; currentPage: number; lastPage: number };
  };
};

export const PAYMENT_STATUSES = ["SUCCESSFUL", "PENDING", "FAILED", "CANCELLED"] as const;
