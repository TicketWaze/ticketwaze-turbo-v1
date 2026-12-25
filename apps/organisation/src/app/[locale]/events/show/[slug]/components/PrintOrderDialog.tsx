"use client";
import { useOpenMethods } from "@/lib/useOpenMethods";
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { toast } from "sonner";
import { motion } from "motion/react";
import { loadStripe } from "@stripe/stripe-js";
import {
  EmbeddedCheckout,
  EmbeddedCheckoutProvider,
} from "@stripe/react-stripe-js";
import {
  ArrowRight2,
  Card,
  Wallet2,
  MoneyRecive,
  DocumentDownload,
  Gallery,
  CloseCircle,
} from "iconsax-reactjs";
import { Event } from "@ticketwaze/typescript-config";
import { formatMoney } from "@ticketwaze/currency";
import { Dialog } from "@/components/ui/dialog";
import {
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ModalShell from "@/components/shared/ModalShell";
import { ButtonNeutral, ButtonPrimary } from "@/components/shared/buttons";
import { Input, TextArea } from "@/components/shared/Inputs";
import LoadingCircleSmall from "@/components/shared/LoadingCircleSmall";
import { cn } from "@/lib/utils";
import moncash from "@/assets/icons/moncash.svg";
import natcash from "@/assets/icons/natcash.png";
import { NATCASH_ENABLED } from "@/lib/paymentMethods";

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
);

/** Mirrors the API's services/physical_ticket_orders. */
const MAX_QUANTITY = 500;
const BASIC_PRICE_HTG = 75;
const BRIEF_MIN = 10;
const MAX_DESIGN_IMAGES = 3;
const MAX_DESIGN_BYTES = 8 * 1024 * 1024;
const DESIGN_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Kind = "basic" | "custom";
type PayMethod = "balance" | "moncash" | "natcash" | "stripe" | "cash";
type Status =
  | "quote_requested"
  | "awaiting_payment"
  | "paid"
  | "printing"
  | "delivered"
  | "cancelled";

type PrintOrder = {
  orderId: string;
  kind: Kind;
  status: Status;
  quantity: number;
  unitPriceHtg: number | null;
  totalHtg: number | null;
  /** The ticket type's name, as printed. */
  ticketType: string;
  brief: string | null;
  designImages?: string[];
  /** "cash" once the organisation asked to pay in cash (we confirm it by hand). */
  paymentMethod?: string | null;
  createdAt: string;
};

const STATUS_STYLE: Record<Status, string> = {
  quote_requested: "bg-amber-50 text-amber-700",
  awaiting_payment: "bg-primary-50 text-primary-500",
  paid: "bg-blue-50 text-blue-700",
  printing: "bg-blue-50 text-blue-700",
  delivered: "bg-green-50 text-green-700",
  cancelled: "bg-neutral-100 text-neutral-600",
};

/**
 * ORDER PRINTED TICKETS, from the event's ⋯ menu.
 *
 * Two kinds of order. BASIC is the platform's own ticket, built from the
 * activity's information, at a flat price per ticket and paid at once (balance,
 * Moncash or card). CUSTOM is the organisation's own shape, colours or design:
 * it describes what it wants, an admin quotes a price, and only then does it
 * pay. Either way the tickets are delivered to the address given here, and the
 * team arranges the hand-over on WhatsApp.
 */
export default function PrintOrderDialog({
  event,
  open,
  onOpenChange,
  focusOrderId,
  stripeSessionId,
  paymentFailed,
}: {
  event: Event;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Landing from a payment gateway: the order to show. */
  focusOrderId?: string | null;
  /** Landing from Stripe: settle the order with this checkout session. */
  stripeSessionId?: string | null;
  /** Moncash sent the member back with `payment=failed`. */
  paymentFailed?: boolean;
}) {
  const t = useTranslations("Events.single_event.print_order");
  const methods = useOpenMethods();
  const locale = useLocale();
  const { data: session } = useSession();
  const organisationId = session?.activeOrganisation?.organisationId ?? "";
  const base = `${process.env.NEXT_PUBLIC_API_URL}/organisations/${organisationId}/events/${event.eventId}/print-orders`;

  const [tab, setTab] = useState<"new" | "orders">(
    focusOrderId ? "orders" : "new",
  );
  const [orders, setOrders] = useState<PrintOrder[] | null>(null);
  const [eligible, setEligible] = useState(true);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [unitPrice, setUnitPrice] = useState(BASIC_PRICE_HTG);

  const ticketTypes = event.eventTicketTypes ?? [];
  const [kind, setKind] = useState<Kind>("basic");
  const [ticketTypeId, setTicketTypeId] = useState(
    ticketTypes[0]?.eventTicketTypeId ?? "",
  );
  const [quantity, setQuantity] = useState("100");
  const [brief, setBrief] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("Haiti");
  const [whatsapp, setWhatsapp] = useState("");

  const [busy, setBusy] = useState<string | null>(null);
  // Reference images for a custom design, already uploaded (their URLs).
  const [designImages, setDesignImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  // The order being paid, once it exists.
  const [paying, setPaying] = useState<PrintOrder | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);

  const headers = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${session?.user.accessToken ?? ""}`,
      "Accept-Language": locale,
      origin: process.env.NEXT_PUBLIC_ORGANISATION_URL!,
    }),
    [session?.user.accessToken, locale],
  );

  const load = useCallback(async () => {
    if (!organisationId) return;
    try {
      const res = await fetch(base, { headers: headers() });
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message);
      setOrders(data.orders);
      setEligible(Boolean(data.eligible));
      setBlockedReason(data.blockedReason ?? null);
      if (typeof data.unitPriceHtg === "number")
        setUnitPrice(data.unitPriceHtg);
    } catch {
      setOrders([]);
    }
  }, [base, headers, organisationId]);

  useEffect(() => {
    if (open && session?.user.accessToken) load();
  }, [open, session?.user.accessToken, load]);

  // Back from Moncash with a refused payment.
  useEffect(() => {
    if (!open || !focusOrderId || !paymentFailed) return;
    toast.error(t("payment_failed"));
    // Once per landing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusOrderId, paymentFailed]);

  /**
   * Back from Stripe: settle the order the checkout belongs to.
   *
   * On a slow connection the call below can fail or take a while, and our server
   * may only hear about the payment from Stripe's webhook 30 to 45 seconds
   * later. Meanwhile the order still reads "awaiting payment", which looked like
   * the payment had been lost and invited paying twice. So the page says it is
   * confirming, keeps asking, and only gives up after about a minute.
   */
  const [confirming, setConfirming] = useState(
    Boolean(focusOrderId && stripeSessionId),
  );
  useEffect(() => {
    if (
      !open ||
      !focusOrderId ||
      !stripeSessionId ||
      !session?.user.accessToken
    )
      return;
    let stop = false;
    (async () => {
      for (let attempt = 0; attempt < 12 && !stop; attempt++) {
        try {
          const res = await fetch(`${base}/${focusOrderId}/stripe/finish`, {
            method: "POST",
            headers: headers(),
            body: JSON.stringify({ sessionId: stripeSessionId }),
          });
          const data = await res.json();
          if (data.status === "success") {
            if (!stop) toast.success(t("paid"));
            break;
          }
        } catch {
          // Offline or timed out: try again below.
        }
        // The webhook may have settled it meanwhile.
        try {
          const res = await fetch(base, { headers: headers() });
          const data = await res.json();
          const mine = (data.orders as PrintOrder[] | undefined)?.find(
            (o) => o.orderId === focusOrderId,
          );
          if (mine && mine.status !== "awaiting_payment") {
            if (!stop) toast.success(t("paid"));
            break;
          }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 5000));
        if (attempt === 11 && !stop) toast.info(t("still_confirming"));
      }
      if (!stop) {
        setConfirming(false);
        load();
      }
    })();
    return () => {
      stop = true;
    };
    // Once per landing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusOrderId, stripeSessionId, session?.user.accessToken]);

  const qty = Number(quantity);
  const qtyValid = Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY;
  const deliveryValid =
    name.trim().length > 1 &&
    address.trim().length > 4 &&
    city.trim().length > 1 &&
    country.trim().length > 1 &&
    whatsapp.replace(/\D/g, "").length >= 8;
  const briefValid = kind === "basic" || brief.trim().length >= BRIEF_MIN;
  const canSubmit =
    eligible && qtyValid && deliveryValid && briefValid && !!ticketTypeId;

  const money = (htg: number) => formatMoney(htg, "HTG", locale);

  /** The sheet the basic ticket is printed on, with sample codes. */
  async function preview() {
    if (busy || !ticketTypeId) return;
    setBusy("preview");
    try {
      const res = await fetch(
        `${base}/preview?eventTicketTypeId=${encodeURIComponent(ticketTypeId)}`,
        { headers: headers() },
      );
      if (!res.ok || !res.headers.get("content-type")?.includes("pdf")) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? t("error"));
      }
      const url = URL.createObjectURL(await res.blob());
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("error"));
    } finally {
      setBusy(null);
    }
  }

  /** Sends one reference image; the API keeps it and returns its URL. */
  async function uploadDesign(files: FileList | null) {
    if (!files || uploading) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (designImages.length >= MAX_DESIGN_IMAGES) break;
        if (!DESIGN_TYPES.includes(file.type)) {
          toast.error(t("design_error_type"));
          continue;
        }
        if (file.size > MAX_DESIGN_BYTES) {
          toast.error(t("design_error_size"));
          continue;
        }
        const form = new FormData();
        form.append("design", file);
        const { "Content-Type": _json, ...multipartHeaders } = headers();
        const res = await fetch(`${base}/design-image`, {
          method: "POST",
          headers: multipartHeaders,
          body: form,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.url) throw new Error(data?.message);
        setDesignImages((current) =>
          current.length < MAX_DESIGN_IMAGES
            ? [...current, data.url as string]
            : current,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error && error.message ? error.message : t("error"),
      );
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!canSubmit || busy) return;
    setBusy("create");
    try {
      const res = await fetch(base, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({
          kind,
          eventTicketTypeId: ticketTypeId,
          quantity: qty,
          ...(kind === "custom" ? { brief: brief.trim(), designImages } : {}),
          delivery: {
            name: name.trim(),
            address: address.trim(),
            city: city.trim(),
            country: country.trim(),
          },
          whatsapp: whatsapp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.order) throw new Error(data.message);
      const order = data.order as PrintOrder;
      await load();
      if (order.status === "awaiting_payment") {
        setPaying(order);
      } else {
        toast.success(t("quote_sent"));
        setTab("orders");
      }
    } catch (error) {
      toast.error(
        error instanceof Error && error.message ? error.message : t("error"),
      );
    } finally {
      setBusy(null);
    }
  }

  async function pay(method: PayMethod) {
    if (!paying || busy) return;
    setBusy(method);
    try {
      const res = await fetch(`${base}/${paying.orderId}/pay`, {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ method }),
      });
      const data = await res.json();
      if ((method === "moncash" || method === "natcash") && data.paymentURL) {
        // External gateway: leave Next's router alone.
        window.location.href = data.paymentURL;
        return;
      }
      if (method === "stripe" && data.clientSecret) {
        setClientSecret(data.clientSecret);
        setBusy(null);
        return;
      }
      if (data.status === "success" && data.cashRequested) {
        // Nothing is paid yet: the team is told and will get in touch.
        toast.success(t("cash_requested"));
        setPaying(null);
        setTab("orders");
        await load();
      } else if (data.status === "success") {
        toast.success(t("paid"));
        setPaying(null);
        setTab("orders");
        await load();
      } else {
        toast.error(data.message ?? t("error"));
      }
    } catch {
      toast.error(t("error"));
    }
    setBusy(null);
  }

  async function cancel(order: PrintOrder) {
    if (busy) return;
    setBusy(`cancel-${order.orderId}`);
    try {
      const res = await fetch(`${base}/${order.orderId}/cancel`, {
        method: "POST",
        headers: headers(),
      });
      const data = await res.json();
      if (data.status !== "success") throw new Error(data.message);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error && error.message ? error.message : t("error"),
      );
    } finally {
      setBusy(null);
    }
  }

  const optionClass = (active: boolean) =>
    cn(
      "w-full flex items-center justify-between gap-[1.2rem] rounded-[1.5rem] border px-[1.5rem] py-[1.2rem] text-left cursor-pointer transition-colors",
      active
        ? "border-primary-500 bg-primary-50"
        : "border-neutral-100 bg-white hover:border-neutral-200",
    );

  /* ───────── payment step ───────── */
  if (paying) {
    return (
      <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
        <ModalShell
          title={t("pay_title")}
          description={t("pay_description", {
            total: money(paying.totalHtg ?? 0),
            quantity: paying.quantity,
          })}
        >
          <div className="w-full flex flex-col gap-[1rem]">
            <button
              type="button"
              className={optionClass(false)}
              disabled={busy !== null || !methods.moncash}
              onClick={() => pay("moncash")}
            >
              <span className="flex items-center gap-[1.2rem]">
                <Image src={moncash} alt="Moncash" />
                <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                  {t("pay_moncash")}
                </span>
              </span>
              {busy === "moncash" ? (
                <LoadingCircleSmall />
              ) : methods.moncash ? (
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              ) : (
                <span className="text-[1.3rem] text-neutral-500">
                  {t("pay_paused")}
                </span>
              )}
            </button>
            {NATCASH_ENABLED && (
              <button
                type="button"
                className={optionClass(false)}
                disabled={busy !== null || !methods.natcash}
                onClick={() => pay("natcash")}
              >
                <span className="flex items-center gap-[1.2rem]">
                  <Image src={natcash} alt="Natcash" width={26} height={26} />
                  <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                    {t("pay_natcash")}
                  </span>
                </span>
                {busy === "natcash" ? (
                  <LoadingCircleSmall />
                ) : methods.natcash ? (
                  <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
                ) : (
                  <span className="text-[1.3rem] text-neutral-500">
                    {t("pay_paused")}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              className={optionClass(false)}
              disabled={busy !== null}
              onClick={() => pay("stripe")}
            >
              <span className="flex items-center gap-[1.2rem]">
                <Card size="26" variant="Bulk" color="#E45B00" aria-hidden />
                <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                  {t("pay_card")}
                </span>
              </span>
              {busy === "stripe" ? (
                <LoadingCircleSmall />
              ) : (
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              )}
            </button>
            <button
              type="button"
              className={optionClass(false)}
              disabled={busy !== null}
              onClick={() => pay("cash")}
            >
              <span className="flex items-center gap-[1.2rem]">
                <MoneyRecive
                  size="26"
                  variant="Bulk"
                  color="#E45B00"
                  aria-hidden
                />
                <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                  {t("pay_cash")}
                </span>
              </span>
              {busy === "cash" ? (
                <LoadingCircleSmall />
              ) : (
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              )}
            </button>
            <button
              type="button"
              className={optionClass(false)}
              disabled={busy !== null}
              onClick={() => pay("balance")}
            >
              <span className="flex items-center gap-[1.2rem]">
                <Wallet2 size="26" variant="Bulk" color="#E45B00" aria-hidden />
                <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                  {t("pay_balance")}
                </span>
              </span>
              {busy === "balance" ? (
                <LoadingCircleSmall />
              ) : (
                <ArrowRight2 size="20" color="#0d0d0d" variant="Bulk" />
              )}
            </button>
            <ButtonNeutral
              type="button"
              className="w-full mt-[1rem]"
              disabled={busy !== null}
              onClick={() => setPaying(null)}
            >
              {t("pay_later")}
            </ButtonNeutral>
          </div>

          <Dialog
            open={clientSecret !== null}
            onOpenChange={(o) => {
              if (!o) setClientSecret(null);
            }}
          >
            <DialogContent className="max-w-240 max-h-[90dvh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{t("pay_card")}</DialogTitle>
              </DialogHeader>
              {clientSecret && (
                <EmbeddedCheckoutProvider
                  stripe={stripePromise}
                  options={{ clientSecret }}
                >
                  <EmbeddedCheckout className="w-full" />
                </EmbeddedCheckoutProvider>
              )}
            </DialogContent>
          </Dialog>
        </ModalShell>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <ModalShell title={t("title")} description={t("description")}>
        <div className="flex w-full bg-neutral-100 rounded-full p-1">
          {(
            [
              ["new", t("tab_new")],
              ["orders", t("tab_orders", { count: orders?.length ?? 0 })],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={cn(
                "flex-1 py-[8px] rounded-full text-[1.4rem] font-medium transition-colors cursor-pointer",
                tab === value
                  ? "bg-white text-black shadow-sm"
                  : "text-neutral-500",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "new" ? (
          <div className="w-full flex flex-col gap-[2rem]">
            {!eligible && (
              <p className="rounded-[1.5rem] bg-[#FDECEA] px-[1.5rem] py-[1.2rem] text-[1.3rem] leading-7 text-[#B3261E]">
                {blockedReason ?? t("blocked")}
              </p>
            )}

            <div className="flex flex-col gap-[1rem]">
              <span className="font-medium text-[1.5rem] text-deep-100">
                {t("design")}
              </span>
              {(
                [
                  [
                    "basic",
                    t("basic"),
                    t("basic_hint", { price: money(unitPrice) }),
                  ],
                  ["custom", t("custom"), t("custom_hint")],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  className={optionClass(kind === value)}
                  onClick={() => setKind(value)}
                >
                  <span className="flex flex-col">
                    <span className="font-medium text-[1.5rem] leading-8 text-deep-100">
                      {label}
                    </span>
                    <span className="text-[1.3rem] leading-7 text-neutral-600">
                      {hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-[1rem]">
              <span className="font-medium text-[1.5rem] text-deep-100">
                {t("ticket_type")}
              </span>
              {ticketTypes.map((tier) => (
                <button
                  key={tier.eventTicketTypeId}
                  type="button"
                  className={optionClass(
                    tier.eventTicketTypeId === ticketTypeId,
                  )}
                  onClick={() => setTicketTypeId(tier.eventTicketTypeId)}
                >
                  <span className="font-medium text-[1.5rem] text-deep-100">
                    {tier.ticketTypeName}
                  </span>
                  <span className="text-[1.4rem] text-neutral-600">
                    {formatMoney(
                      event.currency === "USD"
                        ? tier.usdPrice
                        : tier.ticketTypePrice,
                      event.currency === "USD" ? "USD" : "HTG",
                      locale,
                    )}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-[0.5rem]">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_QUANTITY}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                error={
                  qtyValid
                    ? undefined
                    : t("quantity_error", { max: MAX_QUANTITY })
                }
              >
                {t("quantity")}
              </Input>
              {kind === "basic" && qtyValid && (
                <p className="px-8 text-[1.4rem] font-medium text-deep-100">
                  {t("total", { total: money(qty * unitPrice) })}
                </p>
              )}
            </div>

            {kind === "basic" ? (
              <button
                type="button"
                onClick={preview}
                disabled={busy !== null || !ticketTypeId}
                className="self-start flex items-center gap-[0.8rem] text-[1.4rem] font-medium text-primary-500 cursor-pointer disabled:opacity-50"
              >
                {busy === "preview" ? (
                  <LoadingCircleSmall />
                ) : (
                  <DocumentDownload
                    size="18"
                    variant="Bulk"
                    color="#E45B00"
                    aria-hidden
                  />
                )}
                {t("preview")}
              </button>
            ) : (
              <>
                <TextArea
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  maxLength={1500}
                  charCount={brief.length}
                  minChars={BRIEF_MIN}
                  maxChars={1500}
                >
                  {t("brief")}
                </TextArea>

                <div className="flex flex-col gap-[0.8rem]">
                  <span className="font-medium text-[1.5rem] text-deep-100">
                    {t("design_title")}
                  </span>
                  <p className="text-[1.3rem] leading-[1.8rem] text-neutral-600">
                    {t("design_hint", { max: MAX_DESIGN_IMAGES })}
                  </p>
                  <div className="flex flex-wrap items-center gap-[1rem]">
                    {designImages.map((url) => (
                      <div
                        key={url}
                        className="relative w-[9rem] h-[9rem] rounded-[1.2rem] overflow-hidden bg-neutral-100"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={t("design_remove")}
                          onClick={() =>
                            setDesignImages((current) =>
                              current.filter((u) => u !== url),
                            )
                          }
                          className="absolute top-[0.4rem] right-[0.4rem] cursor-pointer rounded-full bg-white"
                        >
                          <CloseCircle
                            size="20"
                            variant="Bold"
                            color="#E53935"
                          />
                        </button>
                      </div>
                    ))}
                    {designImages.length < MAX_DESIGN_IMAGES && (
                      <label
                        className={cn(
                          "w-[9rem] h-[9rem] rounded-[1.2rem] border border-dashed border-neutral-300 flex flex-col items-center justify-center gap-[0.4rem] text-[1.2rem] font-medium text-primary-500 cursor-pointer",
                          uploading && "opacity-60 pointer-events-none",
                        )}
                      >
                        {uploading ? (
                          <LoadingCircleSmall />
                        ) : (
                          <Gallery
                            size="22"
                            variant="Bulk"
                            color="#E45B00"
                            aria-hidden
                          />
                        )}
                        {t("design_add")}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          className="sr-only"
                          disabled={uploading}
                          onChange={(e) => {
                            uploadDesign(e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-col gap-[0.5rem]">
              <span className="font-medium text-[1.5rem] text-deep-100 pb-[0.5rem]">
                {t("delivery")}
              </span>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
              >
                {t("delivery_name")}
              </Input>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={200}
              >
                {t("delivery_address")}
              </Input>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
              >
                {t("delivery_city")}
              </Input>
              <Input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                maxLength={80}
              >
                {t("delivery_country")}
              </Input>
              <Input
                type="tel"
                inputMode="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                maxLength={30}
              >
                {t("whatsapp")}
              </Input>
              <p className="px-8 text-[1.2rem] leading-6 text-neutral-500">
                {t("whatsapp_hint")}
              </p>
            </div>

            <ButtonPrimary
              type="button"
              className="w-full"
              disabled={!canSubmit || busy !== null}
              onClick={submit}
            >
              {busy === "create" ? (
                <LoadingCircleSmall />
              ) : kind === "basic" ? (
                t("continue_to_payment")
              ) : (
                t("request_quote")
              )}
            </ButtonPrimary>
          </div>
        ) : (
          <div className="w-full flex flex-col gap-[1rem]">
            {confirming && (
              <div className="flex items-center gap-[1.2rem] rounded-[1.5rem] bg-primary-50 px-[1.5rem] py-[1.2rem]">
                <LoadingCircleSmall />
                <span className="text-[1.3rem] leading-7 text-deep-100">
                  {t("confirming")}
                </span>
              </div>
            )}
            {orders === null ? (
              <div className="flex justify-center py-6">
                <LoadingCircleSmall />
              </div>
            ) : orders.length === 0 ? (
              <p className="text-center text-[1.4rem] text-neutral-500 py-6">
                {t("no_orders")}
              </p>
            ) : (
              orders.map((order, i) => (
                <motion.div
                  key={order.orderId}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.04 }}
                  className={cn(
                    "rounded-[1.5rem] border px-[1.5rem] py-[1.2rem] flex flex-col gap-[0.8rem]",
                    order.orderId === focusOrderId
                      ? "border-primary-500"
                      : "border-neutral-100",
                  )}
                >
                  <div className="flex items-center justify-between gap-[1rem]">
                    <span className="font-medium text-[1.5rem] text-deep-100">
                      {order.quantity} × {order.ticketType}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-[1rem] py-[0.2rem] text-[1.2rem] font-medium",
                        STATUS_STYLE[order.status],
                      )}
                    >
                      {t(`status.${order.status}`)}
                    </span>
                  </div>
                  <span className="text-[1.3rem] text-neutral-600">
                    {t(`kind.${order.kind}`)} ·{" "}
                    {order.totalHtg != null
                      ? money(order.totalHtg)
                      : t("price_pending")}{" "}
                    ·{" "}
                    {new Date(order.createdAt).toLocaleDateString(locale, {
                      dateStyle: "medium",
                    })}
                  </span>
                  {(order.status === "awaiting_payment" ||
                    order.status === "quote_requested") && (
                    <div className="flex items-center gap-[1.5rem]">
                      {order.status === "awaiting_payment" &&
                        order.paymentMethod === "cash" && (
                          <span className="text-[1.3rem] font-medium text-amber-700">
                            {t("cash_pending")}
                          </span>
                        )}
                      {order.status === "awaiting_payment" &&
                        !(confirming && order.orderId === focusOrderId) && (
                          <button
                            type="button"
                            onClick={() => setPaying(order)}
                            className="text-[1.3rem] font-medium text-primary-500 cursor-pointer"
                          >
                            {t("pay_now")}
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => cancel(order)}
                        className="text-[1.3rem] font-medium text-failure cursor-pointer disabled:opacity-50"
                      >
                        {busy === `cancel-${order.orderId}` ? (
                          <LoadingCircleSmall />
                        ) : (
                          t("cancel_order")
                        )}
                      </button>
                    </div>
                  )}
                </motion.div>
              ))
            )}
          </div>
        )}
      </ModalShell>
    </Dialog>
  );
}
