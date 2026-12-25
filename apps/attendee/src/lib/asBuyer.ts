/** `visitorHeader()` of the page: a server action has no visitor of its own. */
export type Visitor = Record<string, string>;

/**
 * Whose purchase this is, for product analytics. The payment ends in another
 * request, from the provider: the key is what ties the two.
 */
export const asBuyer = (visitor?: Visitor): Record<string, string> =>
  visitor?.["X-Analytics-Id"]
    ? {
        "X-Analytics-Id": visitor["X-Analytics-Id"],
        "X-Idempotency-Key": crypto.randomUUID(),
      }
    : {};
