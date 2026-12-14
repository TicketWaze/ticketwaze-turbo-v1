"use client";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { formatMoney } from "@ticketwaze/currency";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/shared/Inputs";
import { ButtonPrimary } from "@/components/shared/buttons";
import LoadingCircleSmall from "@/components/shared/LoadingCircleSmall";
import { cn } from "@/lib/utils";
import type { ManagedPartner } from "./PartnerManager";
import { feeOn, formatFee, type DefaultFees, type FeeRule } from "./partnerShared";

type Kind = FeeRule["type"];

/** The payment the preview is worked on. */
const SAMPLE_HTG = 750;

/** A fee amount typed in a field, or null when it is not valid for that kind. */
function amountOf(text: string, kind: Kind): number | null {
  const value = Number(text.replace(",", "."));
  if (text.trim() === "" || !Number.isFinite(value) || value < 0) return null;
  if (kind === "percent" && value >= 100) return null;
  return value;
}

/** One of the two ways the fee can be set, with its amount. */
function KindOption({
  kind,
  selected,
  value,
  onSelect,
  onChange,
}: {
  kind: Kind;
  selected: boolean;
  value: string;
  onSelect: () => void;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("PartnersList.fees");
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[1.5rem] border px-6 py-5 transition-colors",
        selected ? "border-primary-500 bg-primary-50" : "border-neutral-100",
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        onClick={onSelect}
        className="flex flex-col gap-1 text-left cursor-pointer"
      >
        <span className="text-[1.5rem] leading-8 font-medium text-deep-100">{t(`${kind}_title`)}</span>
        <span className="text-[1.3rem] leading-6 text-neutral-600">{t(`${kind}_body`)}</span>
      </button>
      <Input
        value={value}
        inputMode="decimal"
        autoComplete="off"
        onFocus={onSelect}
        onChange={(e) => onChange(e.target.value)}
      >
        {kind === "percent" ? t("value_percent") : t("value_fixed")}
      </Input>
    </div>
  );
}

/**
 * Edit Ticketwaze's fee on a Ticketwaze Pay payment. There is one fee, whatever
 * the payment method, and two ways to set it: a percentage (5% by default) or a
 * fixed amount in HTG (100 HTG by default). It comes out of what the partner is
 * credited, and the provider's own fees are inside it: Ticketwaze pays them out
 * of the fee (user decision, 2026-12-14).
 *
 * `default` mode edits the global fee and keeps the value of both kinds, so
 * switching does not lose the other. `partner` mode edits one partner, which can
 * follow the global fee or have its own. A change applies from the next payment;
 * payments already made keep their fee.
 */
export default function FeeEditorDialog({
  mode,
  partner,
  defaults,
  onClose,
  onSaved,
}: {
  mode: "default" | "partner";
  partner?: ManagedPartner;
  /** The global fee: what is edited in `default` mode, what is followed in `partner` mode. */
  defaults: DefaultFees;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("PartnersList.fees");
  const locale = useLocale();
  const { data: session } = useSession();
  const editingPartner = mode === "partner" && partner;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const global = defaults.fee;
  const own = editingPartner && partner.fee.custom ? partner.fee : null;
  const [useDefault, setUseDefault] = useState(Boolean(editingPartner) && !own);
  const [kind, setKind] = useState<Kind>(own?.type ?? global.type);
  const [percent, setPercent] = useState(String(own?.type === "percent" ? own.value : global.percent));
  const [fixed, setFixed] = useState(String(own?.type === "fixed" ? own.value : global.fixedHtg));

  const typed = { percent, fixed };
  const chosen = useDefault ? null : amountOf(typed[kind], kind);
  const rule: FeeRule | null = useDefault
    ? { type: global.type, value: global.type === "percent" ? global.percent : global.fixedHtg }
    : chosen === null
      ? null
      : { type: kind, value: chosen };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    let body: unknown;
    if (editingPartner) {
      if (useDefault) body = { fee: null };
      else if (rule) body = { fee: rule };
      else return setError(t("invalid"));
    } else {
      const pct = amountOf(percent, "percent");
      const fix = amountOf(fixed, "fixed");
      if (pct === null || fix === null) return setError(t("invalid"));
      body = { type: kind, percent: pct, fixedHtg: fix };
    }

    setBusy(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/admin/partners/${editingPartner ? `${partner.partnerId}/` : ""}fees`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.user.accessToken}`,
          },
          body: JSON.stringify(body),
        },
      );
      const data = await response.json().catch(() => null);
      if (data?.status !== "success") {
        setError(t("failed"));
        return;
      }
      toast.success(t("saved"));
      onSaved();
    } catch {
      setError(t("failed"));
    } finally {
      setBusy(false);
    }
  }

  const hint = "text-[1.3rem] leading-6 text-neutral-500";
  const credited = rule ? SAMPLE_HTG - feeOn(rule, SAMPLE_HTG) : null;

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle className="font-primary font-medium text-[2.4rem] leading-12 text-black pr-12">
          {editingPartner ? t("partner_title", { name: partner.name }) : t("default_title")}
        </DialogTitle>
        <DialogDescription className="text-[1.4rem] leading-8 text-neutral-600 -mt-2">
          {editingPartner ? t("partner_intro") : t("default_intro")}
        </DialogDescription>

        <form onSubmit={submit} noValidate className="flex flex-col gap-8 pt-4">
          {editingPartner && (
            <label className="flex items-center gap-3 text-[1.4rem] leading-8 text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={useDefault}
                onChange={(e) => {
                  setUseDefault(e.target.checked);
                  setError(null);
                }}
                className="w-[1.8rem] h-[1.8rem] accent-primary-500"
              />
              {t("use_default", {
                fee: formatFee(
                  { type: global.type, value: global.type === "percent" ? global.percent : global.fixedHtg },
                  locale,
                ),
              })}
            </label>
          )}

          {!useDefault && (
            <div role="radiogroup" className="flex flex-col gap-4">
              <KindOption
                kind="percent"
                selected={kind === "percent"}
                value={percent}
                onSelect={() => setKind("percent")}
                onChange={(value) => {
                  setPercent(value);
                  setError(null);
                }}
              />
              <KindOption
                kind="fixed"
                selected={kind === "fixed"}
                value={fixed}
                onSelect={() => setKind("fixed")}
                onChange={(value) => {
                  setFixed(value);
                  setError(null);
                }}
              />
            </div>
          )}

          {credited !== null && (
            <p className={cn(hint, "px-2")}>
              {t("example", {
                amount: formatMoney(SAMPLE_HTG, "HTG", locale),
                fee: formatMoney(SAMPLE_HTG - credited, "HTG", locale),
                net: formatMoney(credited, "HTG", locale),
              })}
            </p>
          )}
          <p className={cn(hint, "px-2")}>{t("included_note")}</p>

          {error && (
            <p className="rounded-[1rem] bg-[#FFF1F1] px-5 py-4 text-[1.4rem] leading-7 text-failure">
              {error}
            </p>
          )}
          <ButtonPrimary type="submit" disabled={busy} className="w-full h-[5.6rem]">
            {busy ? <LoadingCircleSmall /> : t("save")}
          </ButtonPrimary>
        </form>
      </DialogContent>
    </Dialog>
  );
}
