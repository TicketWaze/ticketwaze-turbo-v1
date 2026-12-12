"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Warning2 } from "iconsax-reactjs";
import { formatMoney } from "@ticketwaze/currency";
import BackButton from "@/components/shared/BackButton";
import { ButtonNeutral, ButtonPrimary, ButtonRed } from "@/components/shared/buttons";
import LoadingCircleSmall from "@/components/shared/LoadingCircleSmall";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Link, useRouter } from "@/i18n/navigation";
import formatDate from "@/lib/FormatDate";
import { cn } from "@/lib/utils";
import {
  PRINT_BADGE,
  shortOrderId,
  type PrintOrder,
} from "../PrintOrdersPageContent";

export type PrintOrderFull = PrintOrder & {
  requestedBy: { name: string; email: string } | null;
};

/**
 * One printed-tickets order, laid out like a withdrawal request: a back link,
 * the title with its status, the actions at the top right, then a grid of
 * cards. What an admin can do depends on where the order is: quote a custom
 * design, move a paid order to printing then delivered, download the print run,
 * or cancel (a paid order cancelled here is flagged for a manual refund).
 */
export default function PrintOrderDetail({ order }: { order: PrintOrderFull | null }) {
  const t = useTranslations("PrintOrders.detail");
  const tStatus = useTranslations("PrintOrders.status");
  const locale = useLocale();
  const router = useRouter();
  const { data: session } = useSession();
  const token = session?.user.accessToken ?? "";
  const api = `${process.env.NEXT_PUBLIC_API_URL}/admin`;
  const [busy, setBusy] = useState<string | null>(null);

  if (!order) {
    return (
      <div className="flex flex-col gap-6 h-full overflow-y-auto">
        <BackButton text={t("back")} />
        <div className="flex items-center justify-center h-full text-neutral-500 text-[1.6rem]">
          {t("not_found")}
        </div>
      </div>
    );
  }

  const nextStep =
    order.status === "paid" ? "printing" : order.status === "printing" ? "delivered" : null;
  const cancellable = order.status !== "delivered" && order.status !== "cancelled";

  async function post(key: string, path: string, body: unknown): Promise<boolean> {
    if (busy) return false;
    setBusy(key);
    try {
      const res = await fetch(`${api}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (result.status !== "success") throw new Error(result.message);
      toast.success(t("toasts.saved"));
      router.refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t("toasts.error"));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (!order?.batchId || busy) return;
    setBusy("pdf");
    try {
      const res = await fetch(`${api}/event/${order.eventId}/print/batches/${order.batchId}`, {
        headers: { Authorization: `Bearer ${token}`, "Accept-Language": locale },
      });
      if (!res.ok || !res.headers.get("content-type")?.includes("pdf")) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? t("toasts.error"));
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `printed-tickets-${shortOrderId(order.orderId)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("toasts.error"));
    } finally {
      setBusy(null);
    }
  }

  const waDigits = order.whatsapp.replace(/\D/g, "");
  const actions = (full: boolean) => {
    const size = full ? "w-full py-[12px] text-[1.5rem]" : "py-[7.5px] text-[1.4rem]";
    return (
      <>
        {order.status === "quote_requested" && (
          <QuoteDialog
            quantity={order.quantity}
            busy={busy === "quote"}
            t={t}
            onConfirm={(unitPriceHtg) =>
              post("quote", `/print-orders/${order.orderId}/quote`, { unitPriceHtg })
            }
            trigger={<ButtonPrimary className={size}>{t("quote")}</ButtonPrimary>}
          />
        )}
        {order.status === "awaiting_payment" && order.paymentMethod === "cash" && (
          <ButtonPrimary
            className={size}
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm(t("confirm_cash_prompt"))) {
                post("confirm-cash", `/print-orders/${order.orderId}/confirm-cash`, {});
              }
            }}
          >
            {busy === "confirm-cash" ? <LoadingCircleSmall /> : t("confirm_cash")}
          </ButtonPrimary>
        )}
        {order.batchId && (
          <ButtonNeutral className={size} disabled={busy !== null} onClick={downloadPdf}>
            {busy === "pdf" ? <LoadingCircleSmall /> : t("download_pdf")}
          </ButtonNeutral>
        )}
        {nextStep === "printing" && (
          <PrintingDialog
            totalHtg={order.totalHtg ?? 0}
            busy={busy === "printing"}
            t={t}
            onConfirm={(printCostHtg) =>
              post("printing", `/print-orders/${order.orderId}/status`, {
                status: "printing",
                printCostHtg,
              })
            }
            trigger={
              <ButtonPrimary className={size} disabled={busy !== null}>
                {t("mark.printing")}
              </ButtonPrimary>
            }
          />
        )}
        {nextStep === "delivered" && (
          <ButtonPrimary
            className={size}
            disabled={busy !== null}
            onClick={() =>
              post("delivered", `/print-orders/${order.orderId}/status`, { status: "delivered" })
            }
          >
            {busy === "delivered" ? <LoadingCircleSmall /> : t("mark.delivered")}
          </ButtonPrimary>
        )}
        {cancellable && (
          <CancelDialog
            paid={Boolean(order.paidAt)}
            busy={busy === "cancelled"}
            t={t}
            onConfirm={(adminNote) =>
              post("cancelled", `/print-orders/${order.orderId}/status`, {
                status: "cancelled",
                adminNote: adminNote || undefined,
              })
            }
            trigger={<ButtonRed className={size}>{t("cancel")}</ButtonRed>}
          />
        )}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6 h-full overflow-y-auto">
      <BackButton text={t("back")} />

      <div className="flex items-center justify-between gap-4">
        <h2 className="font-primary font-medium text-[2rem] lg:text-[2.2rem] leading-10 text-black flex items-center gap-3 flex-wrap">
          {t("title", { id: shortOrderId(order.orderId) })}
          <span
            className={cn(
              "py-[0.3rem] text-[1.1rem] font-bold leading-6 uppercase px-2 rounded-[30px] whitespace-nowrap",
              PRINT_BADGE[order.status],
            )}
          >
            {tStatus(order.status)}
          </span>
        </h2>
        <div className="hidden md:flex gap-3 items-center shrink-0">{actions(false)}</div>
      </div>

      {order.status === "awaiting_payment" && order.paymentMethod === "cash" && (
        <p className="rounded-[1.5rem] bg-amber-50 px-6 py-4 text-[1.4rem] leading-8 text-amber-700">
          {t("cash_waiting")}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
        <Card title={t("cards.organisation")}>
          <Row label={t("fields.organisation")} value={order.organisationName ?? "—"} />
          <Row label={t("fields.email")} value={order.organisationEmail ?? "—"} />
          {order.requestedBy && (
            <Row
              label={t("fields.requested_by")}
              value={`${order.requestedBy.name} · ${order.requestedBy.email}`}
            />
          )}
        </Card>

        <Card title={t("cards.activity")}>
          <div className="flex flex-col gap-1">
            <span className="text-[1.2rem] leading-5 text-neutral-400 uppercase font-medium tracking-wide">
              {t("fields.activity")}
            </span>
            <Link
              href={`/activities/${order.eventId}`}
              className="text-[1.5rem] leading-8 text-primary-500 font-medium break-words"
            >
              {order.eventName ?? order.eventId}
            </Link>
          </div>
          <Row label={t("fields.ticket_type")} value={order.ticketType ?? "—"} />
          <Row label={t("fields.quantity")} value={String(order.quantity)} />
        </Card>

        <Card title={t("cards.order")}>
          <Row label={t("fields.type")} value={t(`kind.${order.kind}`)} />
          <Row
            label={t("fields.unit_price")}
            value={order.unitPriceHtg != null ? formatMoney(order.unitPriceHtg, "HTG", locale) : "—"}
          />
          <Row
            label={t("fields.total")}
            value={order.totalHtg != null ? formatMoney(order.totalHtg, "HTG", locale) : t("no_price")}
          />
          {order.printCostHtg != null && (
            <>
              <Row
                label={t("fields.print_cost")}
                value={formatMoney(order.printCostHtg, "HTG", locale)}
              />
              {order.totalHtg != null && (
                <Row
                  label={t("fields.margin")}
                  value={formatMoney(order.totalHtg - order.printCostHtg, "HTG", locale)}
                />
              )}
            </>
          )}
          {order.paymentMethod && (
            <Row label={t("fields.payment_method")} value={t(`payment.${order.paymentMethod}`)} />
          )}
          {order.paidAt && (
            <Row label={t("fields.paid_at")} value={formatDate(order.paidAt, locale, "local")} />
          )}
          <Row label={t("fields.created")} value={formatDate(order.createdAt, locale, "local")} />
          <Row label={t("fields.reference")} value={order.orderId} />
        </Card>

        <Card title={t("cards.delivery")}>
          <Row label={t("fields.recipient")} value={order.delivery.name} />
          <Row
            label={t("fields.address")}
            value={`${order.delivery.address}, ${order.delivery.city}, ${order.delivery.country}`}
          />
          <div className="flex flex-col gap-1">
            <span className="text-[1.2rem] leading-5 text-neutral-400 uppercase font-medium tracking-wide">
              {t("fields.whatsapp")}
            </span>
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[1.5rem] leading-8 text-primary-500 font-medium break-all"
            >
              {order.whatsapp}
            </a>
          </div>
        </Card>

        {(order.brief || order.designImages.length > 0) && (
          <Card title={t("cards.brief")}>
            {order.brief && (
              <p className="text-[1.5rem] leading-8 text-neutral-800 whitespace-pre-wrap break-words">
                {order.brief}
              </p>
            )}
            {order.designImages.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[1.2rem] leading-5 text-neutral-400 uppercase font-medium tracking-wide">
                  {t("fields.design_images")}
                </span>
                <div className="flex flex-wrap gap-3">
                  {order.designImages.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-[12rem] h-[12rem] rounded-[12px] overflow-hidden bg-neutral-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </Card>
        )}

        {order.adminNote && (
          <div
            className={cn(
              "flex flex-col gap-4 rounded-[16px] p-5 lg:p-6",
              order.status === "cancelled" ? "bg-[#FCE5EA]" : "bg-neutral-50",
            )}
          >
            <span
              className={cn(
                "text-[1.2rem] font-bold uppercase tracking-wide",
                order.status === "cancelled" ? "text-failure" : "text-neutral-400",
              )}
            >
              {t("cards.note")}
            </span>
            <p className="text-[1.5rem] leading-8 text-neutral-800 whitespace-pre-wrap break-words">
              {order.adminNote}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 md:hidden pb-4">{actions(true)}</div>
    </div>
  );
}

function QuoteDialog({
  quantity,
  busy,
  onConfirm,
  trigger,
  t,
}: {
  quantity: number;
  busy: boolean;
  onConfirm: (unitPriceHtg: number) => Promise<boolean>;
  trigger: React.ReactNode;
  t: ReturnType<typeof useTranslations>;
}) {
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const unit = Number(price);
  const valid = Number.isFinite(unit) && unit > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPrice("");
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <div className="flex flex-col items-center gap-6 text-center">
          <DialogTitle className="pb-0">{t("quote_dialog.title")}</DialogTitle>
          <p className="text-[1.5rem] leading-8 text-neutral-700">
            {t("quote_dialog.description")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-[1.3rem] leading-6 text-neutral-500 uppercase font-medium tracking-wide px-2">
            {t("quote_dialog.price_label")}
          </label>
          <input
            type="number"
            inputMode="decimal"
            min={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="bg-neutral-100 rounded-[3rem] px-6 py-5 text-[1.5rem] leading-8 text-deep-200 outline-none border border-transparent focus:border-primary-500 transition-colors"
          />
          {valid && (
            <span className="px-2 text-[1.3rem] leading-6 text-neutral-500">
              {t("quote_dialog.total", {
                quantity,
                total: (unit * quantity).toLocaleString(undefined, { maximumFractionDigits: 2 }),
              })}
            </span>
          )}
        </div>
        <DialogFooter className="mt-2">
          <DialogClose asChild>
            <ButtonNeutral className="flex-1">{t("quote_dialog.cancel")}</ButtonNeutral>
          </DialogClose>
          <ButtonPrimary
            className="flex-1"
            disabled={!valid || busy}
            onClick={async () => {
              if (await onConfirm(unit)) setOpen(false);
            }}
          >
            {busy ? <LoadingCircleSmall /> : t("quote_dialog.confirm")}
          </ButtonPrimary>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Moving a paid order to printing records what the run costs Ticketwaze. */
function PrintingDialog({
  totalHtg,
  busy,
  onConfirm,
  trigger,
  t,
}: {
  totalHtg: number;
  busy: boolean;
  onConfirm: (printCostHtg: number) => Promise<boolean>;
  trigger: React.ReactNode;
  t: ReturnType<typeof useTranslations>;
}) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [cost, setCost] = useState("");
  const amount = Number(cost);
  const valid = cost.trim() !== "" && Number.isFinite(amount) && amount >= 0;
  const margin = totalHtg - amount;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setCost("");
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <div className="flex flex-col items-center gap-6 text-center">
          <DialogTitle className="pb-0">{t("printing_dialog.title")}</DialogTitle>
          <p className="text-[1.5rem] leading-8 text-neutral-700">
            {t("printing_dialog.description")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-[1.3rem] leading-6 text-neutral-500 uppercase font-medium tracking-wide px-2">
            {t("printing_dialog.cost_label")}
          </label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="bg-neutral-100 rounded-[3rem] px-6 py-5 text-[1.5rem] leading-8 text-deep-200 outline-none border border-transparent focus:border-primary-500 transition-colors"
          />
          {valid && (
            <span
              className={cn(
                "px-2 text-[1.3rem] leading-6",
                margin < 0 ? "text-failure" : "text-neutral-500",
              )}
            >
              {t(margin < 0 ? "printing_dialog.loss" : "printing_dialog.margin", {
                total: formatMoney(totalHtg, "HTG", locale),
                margin: formatMoney(Math.abs(margin), "HTG", locale),
              })}
            </span>
          )}
        </div>
        <DialogFooter className="mt-2">
          <DialogClose asChild>
            <ButtonNeutral className="flex-1">{t("printing_dialog.cancel")}</ButtonNeutral>
          </DialogClose>
          <ButtonPrimary
            className="flex-1"
            disabled={!valid || busy}
            onClick={async () => {
              if (await onConfirm(amount)) setOpen(false);
            }}
          >
            {busy ? <LoadingCircleSmall /> : t("printing_dialog.confirm")}
          </ButtonPrimary>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({
  paid,
  busy,
  onConfirm,
  trigger,
  t,
}: {
  paid: boolean;
  busy: boolean;
  onConfirm: (note: string) => Promise<boolean>;
  trigger: React.ReactNode;
  t: ReturnType<typeof useTranslations>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setNote("");
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <div className="flex flex-col items-center gap-6 text-center">
          <div className="flex items-center justify-center w-20 h-20 rounded-full bg-[#FCE5EA] shrink-0">
            <Warning2 size={36} color="#E53935" variant="Bulk" />
          </div>
          <DialogTitle className="pb-0">{t("cancel_dialog.title")}</DialogTitle>
          <p className="text-[1.5rem] leading-8 text-neutral-700">
            {t("cancel_dialog.description")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label className="text-[1.3rem] leading-6 text-neutral-500 uppercase font-medium tracking-wide px-2">
            {t("cancel_dialog.note_label")}
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={3}
            className="bg-neutral-100 rounded-[1.5rem] px-6 py-5 text-[1.5rem] leading-8 text-deep-200 outline-none border border-transparent focus:border-failure resize-none transition-colors"
          />
        </div>
        {paid && (
          <div className="w-full rounded-[12px] bg-[#FCE5EA] px-6 py-4 flex items-start gap-3">
            <Warning2 size={18} color="#E53935" variant="Bulk" className="shrink-0 mt-[2px]" />
            <p className="text-[1.4rem] leading-7 text-failure text-left font-medium">
              {t("cancel_dialog.paid_warning")}
            </p>
          </div>
        )}
        <DialogFooter className="mt-2">
          <DialogClose asChild>
            <ButtonNeutral className="flex-1">{t("cancel_dialog.keep")}</ButtonNeutral>
          </DialogClose>
          <ButtonRed
            className="flex-1"
            disabled={busy}
            onClick={async () => {
              if (await onConfirm(note.trim())) setOpen(false);
            }}
          >
            {busy ? <LoadingCircleSmall /> : t("cancel_dialog.confirm")}
          </ButtonRed>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 bg-neutral-50 rounded-[16px] p-5 lg:p-6">
      <span className="text-[1.2rem] font-bold uppercase text-neutral-400 tracking-wide">
        {title}
      </span>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[1.2rem] leading-5 text-neutral-400 uppercase font-medium tracking-wide">
        {label}
      </span>
      <span className="text-[1.5rem] leading-8 text-neutral-900 font-medium break-all">
        {value}
      </span>
    </div>
  );
}
