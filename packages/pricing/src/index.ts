/**
 * Fee constants and the fee rules every Ticketwaze surface prices with.
 *
 * These mirror `app/controllers/utils/pricing.ts` in the API, which is what
 * actually charges the buyer. Any change here has to be made there too — a
 * divergence means the price a buyer is shown is not the price they pay.
 *
 * This package exists so the attendee apps (which quote the price) and the
 * organisation dashboard (which previews it while the organiser sets it) read
 * from one definition instead of drifting copies.
 */

export const SERVICE_FEE_RATE = 0.03; // 3% Ticketwaze service fee
export const STRIPE_TX_FEE_RATE = 0.03; // 3% Stripe transaction fee
export const MONCASH_TX_FEE_RATE = 0.025; // 2.5% Moncash transaction fee
export const NATCASH_TX_FEE_RATE = 0.04; // 4% Natcash transaction fee (PlopPlop gateway)
export const PER_TICKET_FEE_USD = 1.49; // flat fee per ticket in USD

/**
 * THE HTG PER-TICKET FEE, BY PRICE BAND.
 *
 * A flat fee is regressive by construction: the same 100 HTG that is a rounding
 * error on a 2,000 HTG ticket was 40% of a 250 HTG one. These bands scale the
 * fee down with the ticket so a small event stays worth running.
 *
 * Read as "price <= maxPrice", first match wins, and anything above the last
 * band falls through to the USD fee at the live rate — the "tarif normal".
 *
 *   100 - 299  ->  50 HTG
 *   300 - 499  ->  75 HTG
 *   500 - 749  -> 100 HTG
 *   750 +      -> 1.49 USD at the live rate (~201 HTG)
 *
 * Mirrors `HTG_PER_TICKET_FEE_BANDS` in the API's `utils/pricing.ts`, which is
 * what actually charges. The two must agree or the buyer is quoted a total
 * they are not charged.
 */
export const HTG_PER_TICKET_FEE_BANDS = [
  { maxPrice: 299, fee: 50 },
  { maxPrice: 499, fee: 75 },
  { maxPrice: 749, fee: 100 },
] as const;

// Last-resort fallback only. The real HTG/USD rate MUST come from the API
// (GET /currencies) — it is the same value the backend charges with, and any
// difference makes the displayed total diverge from the charged amount.
export const FALLBACK_HTG_EXCHANGE_RATE = 135;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Per-ticket platform fee for a single ticket, using the live exchange rate.
 * HTG follows `HTG_PER_TICKET_FEE_BANDS`; USD is a single flat $1.49.
 *
 * A FREE ticket type (price 0) carries no fee in either currency. Without the
 * first line a 0-price ticket falls into the lowest HTG band and is quoted a
 * 50 HTG flat fee, so the tier labelled "Free" would cost money. Mirrors
 * `perTicketFeeHTG` / `perTicketFeeUSD` in the API's pricing utils.
 */
export function getPerTicketFee(
  currency: string,
  ticketPrice: number,
  htgExchangeRate: number,
): number {
  if (ticketPrice <= 0) return 0;
  if (currency === "HTG") {
    const band = HTG_PER_TICKET_FEE_BANDS.find(
      (b) => ticketPrice <= b.maxPrice,
    );
    return band ? band.fee : PER_TICKET_FEE_USD * htgExchangeRate;
  }
  return PER_TICKET_FEE_USD;
}

/**
 * THE FLAT FEE FOR AN HTG PRICE INSIDE A BAND, OR NULL ABOVE THEM.
 *
 * Below the top band the flat fee is not one line in a stack — it IS the whole
 * charge on top of the ticket. No 3% service fee, and no payment-processor
 * percentage on any route, so a 250 HTG ticket costs 300 HTG whether the buyer
 * pays by Moncash, Natcash, card or wallet. Ticketwaze carries the processor's
 * cut out of the flat; the organiser is credited the full base either way.
 *
 * Mirrors `htgFlatBandFee` in the API's `utils/pricing.ts`.
 */
export function htgFlatBandFee(htgPrice: number): number | null {
  if (!Number.isFinite(htgPrice) || htgPrice <= 0) return null;
  const band = HTG_PER_TICKET_FEE_BANDS.find((b) => htgPrice <= b.maxPrice);
  return band ? band.fee : null;
}

/** The same rule expressed as the all-in total the buyer pays. */
function htgFlatTotal(htgPrice: number): number | null {
  const fee = htgFlatBandFee(htgPrice);
  return fee === null ? null : round2(htgPrice + fee);
}

/**
 * All-in Moncash price for one HTG ticket — the API's `calculateMoncashTotal`.
 *
 *   (price + 3% service + flat per-ticket fee) × 1.025
 */
export function calculateMoncashTotalHTG(
  htgPrice: number,
  htgExchangeRate: number,
): number {
  const flat = htgFlatTotal(htgPrice);
  if (flat !== null) return flat;
  const perFee = getPerTicketFee("HTG", htgPrice, htgExchangeRate);
  const subtotal = htgPrice * (1 + SERVICE_FEE_RATE) + perFee;
  return round2(subtotal * (1 + MONCASH_TX_FEE_RATE));
}

/**
 * All-in Natcash price for one HTG ticket — the API's `calculateNatcashTotal`.
 *
 *   (price + 3% service + flat per-ticket fee) × 1.025
 */
export function calculateNatcashTotalHTG(
  htgPrice: number,
  htgExchangeRate: number,
): number {
  const flat = htgFlatTotal(htgPrice);
  if (flat !== null) return flat;
  const perFee = getPerTicketFee("HTG", htgPrice, htgExchangeRate);
  const subtotal = htgPrice * (1 + SERVICE_FEE_RATE) + perFee;
  return round2(subtotal * (1 + NATCASH_TX_FEE_RATE));
}

/**
 * What Natcash really collects for an HTG amount: rounded UP to the next quarter
 * gourde. The PlopPlop gateway only accepts whole gourdes and .25/.50/.75, so
 * the API charges the quarter above the order total (never less). Mirrors the
 * API's `natcashChargeAmount`, so the total quoted here is the one charged.
 */
export function natcashChargeAmount(amount: number): number {
  const cents = Math.round(amount * 100);
  return Math.ceil(cents / 25) / 4;
}

/**
 * All-in Stripe price for one HTG ticket — the API's `calculateStripeTotalHTG`.
 *
 *   (price + 3% service + flat per-ticket fee) × 1.03
 */
export function calculateStripeTotalHTG(
  htgPrice: number,
  htgExchangeRate: number,
): number {
  const flat = htgFlatTotal(htgPrice);
  if (flat !== null) return flat;
  const perFee = getPerTicketFee("HTG", htgPrice, htgExchangeRate);
  const subtotal = htgPrice * (1 + SERVICE_FEE_RATE) + perFee;
  return round2(subtotal * (1 + STRIPE_TX_FEE_RATE));
}

/**
 * All-in Stripe price for one USD ticket — the API's `calculateStripeTotalUSD`.
 *
 *   (price + 3% service + $1.49) × 1.03
 */
export function calculateStripeTotalUSD(usdPrice: number): number {
  const subtotal =
    usdPrice * (1 + SERVICE_FEE_RATE) +
    getPerTicketFee("USD", usdPrice, FALLBACK_HTG_EXCHANGE_RATE);
  return round2(subtotal * (1 + STRIPE_TX_FEE_RATE));
}

// ── Digital sales ─────────────────────────────────────────────────────────────

/**
 * Sales price differently from tickets: the buyer sees one all-in number and no
 * itemised fees, and the seller receives exactly the price they set. Ticketwaze
 * absorbs the payment-processor fee out of the surcharge.
 *
 * The percentage arm is what makes absorbing it safe. A flat-only surcharge goes
 * underwater as soon as the processor's own percentage exceeds it — break-even
 * is `floor / (rate / (1 - rate))`, about $97 at a $3 floor and Stripe's 3%.
 * Above that the percentage takes over and the margin keeps growing.
 */
export const SALE_FEE_RATE = 0.12;
export const SALE_FEE_FLOOR_USD = 3;
export const SALE_FEE_FLOOR_HTG = 400;

/** Below these a sale is refused, so the floor can never dwarf the product. */
export const SALE_MIN_PRICE_USD = 3;
export const SALE_MIN_PRICE_HTG = 500;

export function getSaleFeeFloor(currency: string): number {
  return currency === "USD" ? SALE_FEE_FLOOR_USD : SALE_FEE_FLOOR_HTG;
}

export function getSaleMinPrice(currency: string): number {
  return currency === "USD" ? SALE_MIN_PRICE_USD : SALE_MIN_PRICE_HTG;
}

export interface SalePrice {
  /** The price on the listing, whichever way the surcharge falls. */
  listedPrice: number;
  /**
   * What the seller is CREDITED — the listed price when the buyer carries the
   * surcharge, that price minus the surcharge when the seller absorbs it.
   */
  sellerPrice: number;
  /** Ticketwaze's margin; never shown itemised to a buyer. */
  surcharge: number;
  /** The single all-in number the buyer pays. */
  buyerPays: number;
  currency: string;
}

/**
 * All-in price of one digital sale.
 *
 * Passing the surcharge on (the default):
 *   surcharge = max(floor, 12% x price)
 *   buyerPays = price + surcharge
 *   seller    = price
 *
 * Absorbing it, which reverses only the direction:
 *   buyerPays = price
 *   seller    = price - surcharge
 *
 * Mirrors `calculateSaleTotal` in the API's `utils/pricing.ts`, which is what
 * actually charges the buyer. Any change here has to be made there too.
 */
export function getSalePrice(
  currency: string,
  price: number,
  absorbFees: boolean = false,
): SalePrice {
  const listedPrice = Number.isFinite(price) && price > 0 ? price : 0;
  const surcharge = Math.max(
    getSaleFeeFloor(currency),
    SALE_FEE_RATE * listedPrice,
  );

  return {
    listedPrice: round2(listedPrice),
    sellerPrice: round2(absorbFees ? listedPrice - surcharge : listedPrice),
    surcharge: round2(surcharge),
    buyerPays: round2(absorbFees ? listedPrice : listedPrice + surcharge),
    currency,
  };
}

// ── Single-ticket breakdown ───────────────────────────────────────────────────

/** How the buyer pays. `wallet` carries no payment-processor fee. */
export type PaymentRoute = "moncash" | "natcash" | "card" | "wallet";

/** Payment-processor transaction fee rate for a route. */
export function getRouteFeeRate(route: PaymentRoute): number {
  if (route === "card") return STRIPE_TX_FEE_RATE;
  if (route === "moncash") return MONCASH_TX_FEE_RATE;
  if (route === "natcash") return NATCASH_TX_FEE_RATE;
  return 0;
}

/**
 * The route an activity's price is quoted in when no buyer has chosen one yet.
 *
 * It follows the activity's own currency, because that is the only route the
 * price can be quoted in honestly — the same rule `getActivityCardPrice` uses,
 * so an organiser's preview matches the card attendees will actually see.
 */
export function getDefaultRoute(currency: string): PaymentRoute {
  return currency === "USD" ? "card" : "moncash";
}

export interface UnitPriceBreakdown {
  /** What the organiser set, and what the organiser is credited. */
  basePrice: number;
  /** 3% Ticketwaze service fee. */
  serviceFee: number;
  /** Flat per-ticket platform fee, in the activity's currency. */
  platformFee: number;
  /** Payment-processor fee; 0 for the wallet route. */
  transactionFee: number;
  /** What the buyer pays for one ticket — the charged amount, not a sum of the rounded rows. */
  total: number;
  currency: string;
  route: PaymentRoute;
}

/**
 * The full fee stack for a single ticket at a given base price.
 *
 * `total` is computed from the unrounded components and rounded once, so it is
 * identical to what `calculate*Total*` (and therefore the API) charges. The
 * individual components are returned unrounded; round them at the point of
 * display. Displayed rows can consequently be a cent off the total — quoting a
 * total that matches the charge matters more than rows that add up on screen.
 */
export function getUnitPriceBreakdown(
  currency: string,
  price: number,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
  route: PaymentRoute = getDefaultRoute(currency),
): UnitPriceBreakdown {
  const rate =
    htgExchangeRate > 0 ? htgExchangeRate : FALLBACK_HTG_EXCHANGE_RATE;
  const basePrice = Number.isFinite(price) && price > 0 ? price : 0;

  /**
   * Inside an HTG flat band the stack collapses to one line. Showing a 3%
   * service row and a processor row here would itemise money the buyer is not
   * charged, and the rows would not add up to the total they pay.
   */
  if (currency === "HTG") {
    const flatFee = htgFlatBandFee(basePrice);
    if (flatFee !== null) {
      return {
        basePrice,
        serviceFee: 0,
        platformFee: flatFee,
        transactionFee: 0,
        total: round2(basePrice + flatFee),
        currency,
        route,
      };
    }
  }

  const serviceFee = SERVICE_FEE_RATE * basePrice;
  const platformFee = getPerTicketFee(currency, basePrice, rate);
  const subtotal = basePrice + serviceFee + platformFee;
  const transactionFee = getRouteFeeRate(route) * subtotal;

  return {
    basePrice,
    serviceFee,
    platformFee,
    transactionFee,
    total: round2(subtotal + transactionFee),
    currency,
    route,
  };
}

// ── Who pays the fees ─────────────────────────────────────────────────────────

/**
 * WHO CARRIES THE FEE STACK.
 *
 * `pass_on` is the original behaviour and still the default: the fees are added
 * ON TOP of the organiser's price, the buyer pays base + fees, and the
 * organisation is credited the base whole.
 *
 * `absorb` reverses it. The price the organiser typed IS the price the buyer
 * pays — no fee lines, no surcharge — and the same fees are taken OUT of it
 * before the organisation is credited. The activity carries the choice
 * (`absorbFees` on events/sales).
 *
 * Mirrors `FeeMode` in the API's `utils/pricing.ts`, which is what actually
 * charges the buyer.
 */
export type FeeMode = "pass_on" | "absorb";

/** Reads an activity's flag as a fee mode. */
export function getFeeMode(absorbFees: boolean | null | undefined): FeeMode {
  return absorbFees === true ? "absorb" : "pass_on";
}

export interface AbsorbedFees {
  /** What the buyer is charged — exactly the price the organiser set. */
  buyerPays: number;
  serviceFee: number;
  platformFee: number;
  transactionFee: number;
  /** Everything Ticketwaze and the processor take, together. */
  fees: number;
  /** What actually reaches the organisation's pending balance. */
  net: number;
}

/**
 * The fees an organiser absorbs on ONE unit sold at face price `price`.
 *
 *   serviceFee     = 3% × price
 *   platformFee    = the same flat per-unit fee as pass-on mode, same bands
 *   transactionFee = the route's rate × price
 *   net            = price − serviceFee − platformFee − transactionFee
 *
 * Mirrors `getAbsorbedFees` in the API. Components are returned unrounded so
 * the caller can round at the point of display; `net` is rounded because it is
 * a money amount that gets credited, not a display row.
 */
export function getAbsorbedFees(
  currency: string,
  price: number,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
  route: PaymentRoute = getDefaultRoute(currency),
): AbsorbedFees {
  const rate =
    htgExchangeRate > 0 ? htgExchangeRate : FALLBACK_HTG_EXCHANGE_RATE;
  const buyerPays = Number.isFinite(price) && price > 0 ? price : 0;

  /**
   * Inside an HTG flat band there are no percentages to take out — the flat fee
   * is the entire stack. An absorbing organiser gives up exactly that, on every
   * route. Mirrors the API's `getAbsorbedFees`.
   */
  if (currency === "HTG") {
    const flatFee = htgFlatBandFee(buyerPays);
    if (flatFee !== null) {
      return {
        buyerPays: round2(buyerPays),
        serviceFee: 0,
        platformFee: flatFee,
        transactionFee: 0,
        fees: flatFee,
        net: round2(buyerPays - flatFee),
      };
    }
  }

  const serviceFee = SERVICE_FEE_RATE * buyerPays;
  const platformFee = getPerTicketFee(currency, buyerPays, rate);
  const transactionFee = getRouteFeeRate(route) * buyerPays;
  const fees = serviceFee + platformFee + transactionFee;

  return {
    buyerPays: round2(buyerPays),
    serviceFee,
    platformFee,
    transactionFee,
    fees,
    net: round2(buyerPays - fees),
  };
}

/**
 * WHY THERE IS A FLOOR ON AN ABSORBED PRICE.
 *
 * The flat per-unit fee does not scale down. At 100 HTG it is the entire
 * ticket, and an organiser absorbing fees on a 150 HTG ticket would be paying
 * for the privilege of selling it.
 *
 * So an absorbed price must leave the organiser at least HALF of it, judged
 * against the worst-case route (card, 3%) because the organiser sets the price
 * once and cannot know how anyone will pay:
 *
 *   price × (1 − 0.03 − 0.03) − flat(price) ≥ 0.5 × price
 *   price ≥ flat(price) / 0.44
 *
 * Mirrors `getMinAbsorbedPrice` in the API, which is what refuses the save.
 */
export const ABSORBED_MIN_NET_SHARE = 0.5;

export function getMinAbsorbedPrice(
  currency: string,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
): number {
  const headroom =
    1 - SERVICE_FEE_RATE - STRIPE_TX_FEE_RATE - ABSORBED_MIN_NET_SHARE;
  const rate =
    htgExchangeRate > 0 ? htgExchangeRate : FALLBACK_HTG_EXCHANGE_RATE;

  if (currency === "USD") {
    return Math.ceil((PER_TICKET_FEE_USD / headroom) * 2) / 2;
  }

  /**
   * HTG has four bands that do not all price the same way, so the floor is
   * solved per band and the cheapest workable answer wins. Inside a flat band
   * only the flat fee is deducted, so `price >= fee / (1 - share)`; above the
   * bands the percentages return and `fee / headroom` applies. See the API's
   * copy for the full reasoning.
   */
  const flatShare = 1 - ABSORBED_MIN_NET_SHARE;
  const bands: { start: number; end: number; need: number }[] = [];
  let start = 0;
  for (const band of HTG_PER_TICKET_FEE_BANDS) {
    bands.push({ start, end: band.maxPrice, need: band.fee / flatShare });
    start = band.maxPrice + 1;
  }
  bands.push({
    start,
    end: Number.POSITIVE_INFINITY,
    need: (PER_TICKET_FEE_USD * rate) / headroom,
  });

  let cheapest = Number.POSITIVE_INFINITY;
  for (const band of bands) {
    const candidate = Math.max(band.need, band.start);
    if (candidate <= band.end) cheapest = Math.min(cheapest, candidate);
  }

  return Math.ceil(cheapest / 10) * 10;
}

/** Is this price high enough to absorb its own fees? Free is always fine. */
export function canAbsorbFeesAtPrice(
  currency: string,
  price: number,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
): boolean {
  if (!Number.isFinite(price) || price <= 0) return true;
  return price >= getMinAbsorbedPrice(currency, htgExchangeRate);
}

/**
 * What the organiser receives per unit, expressed as the RANGE it can land in.
 *
 * In absorb mode the processor's cut comes out of the organiser's side, and
 * processors do not all charge the same — so unlike pass-on mode, where the
 * organiser always receives exactly their base price, the net now depends on
 * how each individual buyer chose to pay. A wallet purchase costs them nothing
 * extra; a card purchase costs 3%.
 *
 * Both ends are shown rather than an average, because an average is a number
 * no organiser will ever actually be paid.
 */
export interface OrganiserNetRange {
  /** Wallet — no processor involved. */
  best: number;
  /** Card at 3%, the most any route costs. */
  worst: number;
  /** True when every route pays the same, so the UI can show one number. */
  isFixed: boolean;
}

export function getOrganiserNetRange(
  currency: string,
  price: number,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
  feeMode: FeeMode = "pass_on",
): OrganiserNetRange {
  if (feeMode !== "absorb") {
    const base = round2(Number.isFinite(price) && price > 0 ? price : 0);
    return { best: base, worst: base, isFixed: true };
  }

  const best = getAbsorbedFees(currency, price, htgExchangeRate, "wallet").net;
  const worst = getAbsorbedFees(currency, price, htgExchangeRate, "card").net;
  return { best, worst, isFixed: best === worst };
}

// ── Digital sales, absorbed ───────────────────────────────────────────────────

/**
 * A sale's surcharge is a single all-in figure rather than a fee stack, so
 * absorbing it is a one-line reversal: the buyer pays the listed price and the
 * seller is credited what is left after the surcharge.
 *
 *   net = price − max(floor, 12% × price)
 *
 * Mirrors `getAbsorbedSaleNet` in the API.
 */
export function getAbsorbedSaleNet(currency: string, price: number): number {
  const listed = Number.isFinite(price) && price > 0 ? price : 0;
  const surcharge = Math.max(getSaleFeeFloor(currency), SALE_FEE_RATE * listed);
  return round2(listed - surcharge);
}

/** The floor is flat below ~$25, so half-the-price reduces to twice the floor. */
export function getMinAbsorbedSalePrice(currency: string): number {
  return round2(getSaleFeeFloor(currency) / ABSORBED_MIN_NET_SHARE);
}

/**
 * The all-in price to quote for one unit, whichever way the fees fall.
 *
 * In absorb mode that is simply the organiser's price — which is the whole
 * point of the mode, and why every quoting surface can call this instead of
 * branching on its own.
 */
export function getBuyerUnitTotal(
  currency: string,
  price: number,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
  route: PaymentRoute = getDefaultRoute(currency),
  feeMode: FeeMode = "pass_on",
): number {
  if (feeMode === "absorb") {
    return round2(Number.isFinite(price) && price > 0 ? price : 0);
  }
  return getUnitPriceBreakdown(currency, price, htgExchangeRate, route).total;
}

// ── Discount codes and Ticketwaze bonus ──────────────────────────────────────

/**
 * TWO REDUCTIONS, FUNDED BY DIFFERENT PEOPLE — the browser's copy of the rule.
 *
 * Mirrors `app/services/checkout_discounts.ts` and
 * `app/controllers/utils/discounted_pricing.ts` in the API, which is what
 * actually charges the buyer. Everything here exists only so the checkout can
 * quote a figure before the payment handler recomputes it; a divergence means
 * the buyer is shown a total they are not charged.
 *
 *   A DISCOUNT CODE is the ORGANISER'S. It comes off the base price, while the
 *   fee stack stays pinned to the FACE price — so the buyer's bill drops by
 *   exactly the headline discount and the fee category never changes.
 *
 *   TICKETWAZE BONUS is OURS. It comes off the grand total after fees. It is
 *   held in gourdes (it used to be "tokens", two to the gourde), and the
 *   functions below keep their old "token" names: read them as "bonus HTG".
 *
 * The order matters and is not interchangeable.
 */

/** The bonus is held in gourdes, one to one. */
export const TOKENS_PER_HTG = 1;

const floor2 = (n: number) => Math.floor(n * 100 + 1e-9) / 100;

/**
 * What one gourde of bonus is worth, UNROUNDED, in the currency asked for.
 *
 * Unrounded because one gourde is worth about $0.0074 and rounding it to the
 * cent gives zero — which would make the clamp below conclude that no bonus
 * can be spent on a USD-priced activity.
 */
export function unitTokenValue(
  currency: string,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
): number {
  if (currency !== "USD") return 1 / TOKENS_PER_HTG;
  const rate =
    htgExchangeRate > 0 ? htgExchangeRate : FALLBACK_HTG_EXCHANGE_RATE;
  return 1 / TOKENS_PER_HTG / rate;
}

/** What an amount of bonus is worth as money, floored to the cent like the API. */
export function tokenValue(
  tokens: number,
  currency: string,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
): number {
  return floor2(
    Math.max(0, Number(tokens) || 0) * unitTokenValue(currency, htgExchangeRate),
  );
}

/**
 * The most bonus (in HTG) worth spending on a bill of `billAmount`.
 *
 * Clamped at the bill as well as the balance, because the excess is not
 * refundable as money — spending 400 to clear a 300 bill would quietly
 * destroy the difference. The slider in the checkout uses this as its
 * maximum, so a buyer cannot even drag past the point of waste.
 */
export function maxSpendableTokens(
  availableTokens: number,
  billAmount: number,
  currency: string,
  htgExchangeRate: number = FALLBACK_HTG_EXCHANGE_RATE,
): number {
  const available = floor2(Math.max(0, Number(availableTokens) || 0));
  const unit = unitTokenValue(currency, htgExchangeRate);
  if (available <= 0 || !(billAmount > 0) || !(unit > 0)) return 0;
  return Math.min(available, floor2(billAmount / unit));
}

export interface DiscountQuote {
  /** The code's headline reduction, off the BASE price. */
  discount: number;
  /** The subtotal after the discount. */
  discountedSubtotal: number;
  /** Fees on the FACE subtotal: what the buyer is actually charged. */
  fees: number;
  /** Total after the discount, before tokens. */
  totalBeforeTokens: number;
  /** Money taken off by tokens. */
  tokenValue: number;
  /** What the buyer pays. */
  total: number;
  /** How much the bill fell: the discount plus any tokens. */
  totalSaved: number;
}

/**
 * What a cart comes to once a discount and some tokens are applied.
 *
 * `feesFor` is the caller's own fee function — events and sales
 * each have their own schedule, and passing it in is what keeps
 * this from having to know which is which. It is only ever called with the
 * FACE subtotal; its fees are then added to the discounted one.
 */
export function quoteWithReductions(options: {
  subtotal: number;
  discount?: number;
  tokens?: number;
  currency: string;
  htgExchangeRate?: number;
  /** Face subtotal in, all-in charge out. */
  totalFor: (subtotal: number) => number;
}): DiscountQuote {
  const subtotal = Math.max(0, Number(options.subtotal) || 0);
  const rate = options.htgExchangeRate ?? FALLBACK_HTG_EXCHANGE_RATE;

  // A discount can zero a cart but never invert it.
  const discount = Math.min(
    subtotal,
    Math.max(0, Number(options.discount) || 0),
  );
  const discountedSubtotal = round2(subtotal - discount);

  // Fees are taken on the FACE subtotal and never re-quoted on the discounted
  // one, so a code cannot move a cart into a cheaper fee band.
  const undiscountedTotal = round2(options.totalFor(subtotal));
  const totalBeforeTokens = round2(
    discountedSubtotal + (undiscountedTotal - subtotal),
  );

  const tokens = maxSpendableTokens(
    Number(options.tokens) || 0,
    totalBeforeTokens,
    options.currency,
    rate,
  );
  const applied = tokenValue(tokens, options.currency, rate);

  const total = Math.max(0, round2(totalBeforeTokens - applied));

  return {
    discount,
    discountedSubtotal,
    fees: round2(totalBeforeTokens - discountedSubtotal),
    totalBeforeTokens,
    tokenValue: applied,
    total,
    totalSaved: round2(undiscountedTotal - total),
  };
}

// ── Admin fee overrides ───────────────────────────────────────────────────────

/**
 * AN ADMIN'S OVERRIDE OF AN ACTIVITY'S FEE SCHEDULE — the browser's copy.
 *
 * Mirrors `app/controllers/utils/fee_override.ts` in the API, which is what
 * charges. An override replaces whichever schedule the activity kind normally
 * uses (event bands, the sale surcharge) with one formula per payment route:
 *
 *   fees      = serviceRate × price + flatFee
 *   processor = processorRate × (price + fees)
 *   total     = price + fees + processor
 *
 * `cancelled` zeroes all of it. Never applied when the organiser absorbs the
 * fees — there is no buyer-side fee to override.
 */
export type {
  FeeOverride,
  RouteFeeComponents,
} from "@ticketwaze/typescript-config";
import type {
  FeeOverride,
  RouteFeeComponents,
} from "@ticketwaze/typescript-config";

/** Every route an override is stored against. */
export const FEE_ROUTES: PaymentRoute[] = [
  "moncash",
  "natcash",
  "card",
  "wallet",
];

/**
 * WHAT AN ADMIN ACTUALLY SETS — one schedule per provider.
 *
 * Moncash (2.5% ordinary processor rate), Natcash (4%), card and wallet are each
 * priced from their own components. The wallet moves a balance that is already
 * inside Ticketwaze, so no processor takes a cut of it — it carries a service
 * fee and a flat fee, never a processor rate.
 *
 * Moncash and Natcash used to be one "mobile" group. An override saved back then
 * holds Natcash components equal to Moncash's, so it keeps pricing as it did.
 *
 * Mirrors `FEE_GROUPS` in the API's `utils/fee_override.ts`.
 */
export const FEE_GROUPS = ["moncash", "natcash", "card", "wallet"] as const;

export type FeeGroup = (typeof FEE_GROUPS)[number];

/** The schedule a route is priced by. */
export function getRouteFeeGroup(route: PaymentRoute): FeeGroup {
  return route;
}

/** The route whose stored components ARE the group's. */
export const FEE_GROUP_ROUTE: Record<FeeGroup, PaymentRoute> = {
  moncash: "moncash",
  natcash: "natcash",
  card: "card",
  wallet: "wallet",
};

/** Which routes a group sets. */
export const FEE_GROUP_ROUTES: Record<FeeGroup, PaymentRoute[]> = {
  moncash: ["moncash"],
  natcash: ["natcash"],
  card: ["card"],
  wallet: ["wallet"],
};

/**
 * The four stored routes as the schedules require them: the wallet carries no
 * processor rate, every other route keeps what was typed. Mirrors
 * `normalizeFeeRoutes` in the API, which normalizes on both read and write.
 */
export function normalizeFeeRoutes(
  routes: Record<PaymentRoute, RouteFeeComponents>,
): Record<PaymentRoute, RouteFeeComponents> {
  return {
    moncash: { ...routes.moncash },
    natcash: { ...routes.natcash },
    card: { ...routes.card },
    wallet: { ...routes.wallet, processorRate: 0 },
  };
}

/** The override that applies to a checkout on this activity, or null. */
export function getActiveFeeOverride(activity: {
  feeOverride?: FeeOverride | null;
  absorbFees?: boolean | null;
}): FeeOverride | null {
  if (activity.absorbFees === true) return null;
  const override = activity.feeOverride;
  if (
    !override ||
    (override.mode !== "cancelled" && override.mode !== "custom")
  ) {
    return null;
  }
  return override;
}

export interface OverrideUnitFees {
  serviceFee: number;
  flatFee: number;
  processorFee: number;
  /** What the buyer pays for one unit, rounded once like the API. */
  total: number;
}

/**
 * One unit's fees at `price` (in the activity's currency) under an override.
 * A free unit carries nothing. Mirrors `overrideUnitFees` in the API.
 */
export function getOverrideUnitFees(
  override: FeeOverride,
  route: PaymentRoute,
  price: number,
): OverrideUnitFees {
  const base = Number.isFinite(price) && price > 0 ? price : 0;
  if (override.mode === "cancelled" || base <= 0) {
    return { serviceFee: 0, flatFee: 0, processorFee: 0, total: round2(base) };
  }
  const c = override.routes?.[route] ?? {
    serviceRate: 0,
    flatFee: 0,
    processorRate: 0,
  };
  const serviceRate = Math.max(0, Number(c.serviceRate) || 0);
  const flatFee = Math.max(0, Number(c.flatFee) || 0);
  // No processor is involved in a wallet payment, so none of its cut can be
  // quoted — even when an override written before the fee groups existed still
  // carries a rate against the route. The API zeroes it the same way.
  const processorRate =
    route === "wallet" ? 0 : Math.max(0, Number(c.processorRate) || 0);
  const serviceFee = serviceRate * base;
  const processorFee = processorRate * (base + serviceFee + flatFee);
  return {
    serviceFee,
    flatFee,
    processorFee,
    total: round2(base + serviceFee + flatFee + processorFee),
  };
}

/**
 * The fee on one unit in BOTH currencies, for surfaces that display a route in
 * a currency other than the activity's (a card payment on an HTG event is
 * shown in USD). Computed in the activity's own currency — the one the flat
 * fee was typed in — and converted at the day's rate. Mirrors
 * `overrideUnitMargin` in the API.
 */
export function getOverrideUnitMargin(
  override: FeeOverride,
  input: {
    currency: string;
    faceHtg: number;
    faceUsd: number;
    route: PaymentRoute;
    htgExchangeRate: number;
  },
): { htg: number; usd: number } {
  const isUsd = input.currency === "USD";
  const face = Math.max(0, Number(isUsd ? input.faceUsd : input.faceHtg) || 0);
  const margin =
    getOverrideUnitFees(override, input.route, face).total - round2(face);
  const rate =
    input.htgExchangeRate > 0
      ? input.htgExchangeRate
      : FALLBACK_HTG_EXCHANGE_RATE;
  return isUsd
    ? { htg: margin * rate, usd: margin }
    : { htg: margin, usd: margin / rate };
}
