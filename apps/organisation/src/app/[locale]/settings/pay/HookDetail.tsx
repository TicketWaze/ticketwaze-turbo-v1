"use client";
import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import {
  DeleteHook,
  RotateHookKey,
  RotateHookSecret,
  UpdateHook,
  type PayResult,
} from "@/actions/PayActions";
import ModalShell from "@/components/shared/ModalShell";
import { ButtonPill } from "@/components/shared/buttons";
import { Reveal } from "@/components/shared/motion";
import MountOnOpen from "@/components/shared/MountOnOpen";
import { Metric, Unit } from "@/app/[locale]/analytics/parts";
import { useRouter } from "@/i18n/navigation";
import { formatMoney } from "@/lib/financeFigures";
import {
  inCurrency,
  payGuideUrl,
  type PayCredentials,
  type PayHook,
  type PayPaymentsPage,
} from "@/lib/pay";
import { cn } from "@/lib/utils";
import { SettingsHeader } from "../parts";
import PayPaymentsTable from "./PayPaymentsTable";

const HookFormDialog = dynamic(() => import("./HookFormDialog"));
const PayCredentialsDialog = dynamic(() => import("./PayCredentialsDialog"));

const kpiTiles = [
  "max-lg:pr-6 max-lg:pb-8 max-lg:border-r lg:pr-[2.5rem] lg:pb-10",
  "max-lg:pl-6 max-lg:pb-8 lg:px-[2.5rem] lg:pb-10",
  "max-lg:pr-6 max-lg:pt-8 max-lg:border-r max-lg:border-t lg:px-[2.5rem] lg:pb-10",
  "max-lg:pl-6 max-lg:pt-8 max-lg:border-t lg:pl-[2.5rem] lg:pb-10",
].map((c) => cn(c, "border-neutral-100"));

function Row({
  label,
  children,
  action,
}: {
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-8 py-6 border-b border-neutral-100 last:border-b-0">
      <span className="lg:w-[22rem] shrink-0 font-sans font-bold text-[1.1rem] leading-6 text-deep-100 uppercase">
        {label}
      </span>
      <div className="flex-1 min-w-0 font-sans text-[1.5rem] leading-8 text-neutral-900 break-words">
        {children}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * One hook's page, laid out like an event's page: its name with Edit, Pause and
 * Delete, four figures (paid payments, gross, net, still pending), its details
 * (key, webhook, addresses), a first request to copy, then its payments.
 *
 * Replacing the key stops the old one at once, so that goes through a
 * confirmation; the new key and secret are shown once, in the credentials dialog.
 * A hook with payments cannot be deleted (pause it); the API says so with a code.
 */
export default function HookDetail({
  hook: initialHook,
  initial,
  canManage,
  canWebhooks,
  currency,
}: {
  hook: PayHook;
  initial: PayPaymentsPage;
  canManage: boolean;
  canWebhooks: boolean;
  currency: "HTG" | "USD";
}) {
  const t = useTranslations("Finance.pay");
  const locale = useLocale();
  const router = useRouter();
  const [hook, setHook] = useState(initialHook);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [form, setForm] = useState({ open: false, n: 0 });
  const [credentials, setCredentials] = useState<PayCredentials | null>(null);
  const [confirm, setConfirm] = useState<"key" | "secret" | "delete" | null>(
    null,
  );

  const amount = (value: number) => formatMoney(value, locale);
  const held = inCurrency(hook.stats.held, currency);
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  const fail = (result: Extract<PayResult, { ok: false }>) =>
    setError(
      result.code && t.has(`errors.${result.code}`)
        ? t(`errors.${result.code}`)
        : t("errors.generic"),
    );

  /** Keeps the figures the page already has when the API answers a bare hook. */
  const take = (next?: PayHook) => next && setHook(next);

  const toggle = () => {
    setError("");
    start(async () => {
      const result = await UpdateHook(
        hook.hookId,
        { active: !hook.active },
        locale,
      );
      if (!result.ok) return fail(result);
      take(result.hook);
    });
  };

  const confirmed = () => {
    const which = confirm;
    if (!which) return;
    setError("");
    start(async () => {
      if (which === "delete") {
        const result = await DeleteHook(hook.hookId, locale);
        setConfirm(null);
        if (!result.ok) return fail(result);
        router.push("/settings/pay");
        return;
      }
      const result =
        which === "key"
          ? await RotateHookKey(hook.hookId, locale)
          : await RotateHookSecret(hook.hookId, locale);
      setConfirm(null);
      if (!result.ok) return fail(result);
      take(result.hook);
      if (result.credentials) setCredentials(result.credentials);
    });
  };

  const actions = canManage && (
    <>
      <ButtonPill
        onClick={() => setForm((f) => ({ open: true, n: f.n + 1 }))}
        disabled={pending}
      >
        {t("edit")}
      </ButtonPill>
      <ButtonPill onClick={toggle} disabled={pending}>
        {hook.active ? t("detail.pause") : t("detail.resume")}
      </ButtonPill>
      <ButtonPill
        onClick={() => setConfirm("delete")}
        disabled={pending}
        className="text-failure"
      >
        {t("detail.delete")}
      </ButtonPill>
    </>
  );

  return (
    <div className="flex flex-col gap-12 lg:gap-16 pb-16 flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
      <SettingsHeader
        title={hook.name}
        backHref="/settings/pay"
        actions={actions}
      />

      {!hook.active && (
        <p className="rounded-[1.5rem] bg-warning/15 px-6 py-4 font-sans text-[1.4rem] leading-[2.2rem] text-neutral-800 -mt-4">
          {t("detail.paused_note")}
        </p>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-neutral-100 divide-neutral-100 lg:divide-x pb-8 lg:pb-0">
        <Reveal className={kpiTiles[0]} delay={0.06}>
          <Metric label={t("kpi.payments")} size="responsive">
            {hook.stats.payments}
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[1]} delay={0.11}>
          <Metric label={t("kpi.gross")} size="responsive">
            {amount(inCurrency(hook.stats.gross, currency))}{" "}
            <Unit>{currency}</Unit>
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[2]} delay={0.16}>
          <Metric label={t("kpi.net")} size="responsive">
            {amount(inCurrency(hook.stats.net, currency))}{" "}
            <Unit>{currency}</Unit>
          </Metric>
        </Reveal>
        <Reveal className={kpiTiles[3]} delay={0.21}>
          <Metric label={t("kpi.pending")} size="responsive">
            {amount(held)} <Unit>{currency}</Unit>
          </Metric>
        </Reveal>
      </div>

      {/* Details */}
      <Reveal delay={0.24} className="flex flex-col gap-2">
        <h2 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
          {t("detail.title")}
        </h2>
        <div className="flex flex-col">
          <Row label={t("detail.status")}>
            <span
              className={cn(
                "inline-block px-2 py-[.3rem] rounded-[3rem] bg-[#f5f5f5] font-bold text-[1.1rem] leading-6 uppercase",
                hook.active ? "text-[#349C2E]" : "text-[#EA961C]",
              )}
            >
              {hook.active ? t("detail.active") : t("detail.paused")}
            </span>
          </Row>
          <Row
            label={t("detail.api_key")}
            action={
              canManage && (
                <ButtonPill
                  disabled={pending}
                  onClick={() => setConfirm("key")}
                >
                  {t("detail.new_key")}
                </ButtonPill>
              )
            }
          >
            <code className="font-mono text-[1.4rem]">{hook.apiKeyPrefix}…</code>
            <p className="mt-1 text-[1.3rem] leading-[2rem] text-neutral-600">
              {t("detail.api_key_hint")}
            </p>
          </Row>
          <Row label={t("detail.origins")}>
            <ul className="flex flex-col">
              {hook.returnOrigins.map((origin) => (
                <li key={origin} className="break-all">
                  {origin}
                </li>
              ))}
            </ul>
          </Row>
          <Row label={t("detail.webhook")}>
            {hook.webhookUrl ? (
              <span className="break-all">{hook.webhookUrl}</span>
            ) : (
              <span className="text-neutral-600">{t("detail.none")}</span>
            )}
          </Row>
          <Row
            label={t("detail.webhook_secret")}
            action={
              canWebhooks && (
                <ButtonPill
                  disabled={pending}
                  onClick={() => setConfirm("secret")}
                >
                  {t("detail.new_secret")}
                </ButtonPill>
              )
            }
          >
            <span className="tracking-[.3em]">••••••••</span>
          </Row>
          <Row label={t("detail.created")}>
            {new Date(hook.createdAt).toLocaleDateString(locale, {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </Row>
        </div>
        {error && (
          <p role="alert" className="font-sans text-[1.3rem] text-failure">
            {error}
          </p>
        )}
      </Reveal>

      {/* A first request */}
      <Reveal delay={0.28} className="flex flex-col gap-4">
        <h2 className="font-primary font-medium text-[1.8rem] leading-10 text-black">
          {t("snippet.title")}
        </h2>
        <p className="font-sans text-[1.4rem] leading-[2.2rem] text-neutral-600 max-w-[64rem]">
          {t("snippet.description")}
        </p>
        <pre className="overflow-x-auto rounded-[2rem] bg-neutral-900 text-neutral-100 p-6 font-mono text-[1.2rem] leading-[2rem]">
          {`curl -X POST ${apiUrl}/partners/v1/payments \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "provider": "moncash",
    "amount": 1000,
    "currency": "HTG",
    "reference": "INVOICE-1001",
    "purpose": "invoice",
    "idempotencyKey": "invoice-1001-attempt-1",
    "returnUrl": "${hook.returnOrigins[0] ?? "https://your-site.com"}/paid"
  }'`}
        </pre>
        <p className="font-sans text-[1.4rem] leading-[2.2rem] text-neutral-600 max-w-[64rem]">
          {t("snippet.response")}{" "}
          <a
            href={payGuideUrl(locale)}
            target="_blank"
            rel="noreferrer"
            className="text-primary-500 underline underline-offset-4"
          >
            {t("snippet.guide")}
          </a>
        </p>
      </Reveal>

      <Reveal delay={0.32}>
        <PayPaymentsTable initial={initial} hookId={hook.hookId} />
      </Reveal>

      {form.open && (
        <HookFormDialog
          key={form.n}
          open
          hook={hook}
          onOpenChange={(open) => !open && setForm((f) => ({ ...f, open: false }))}
          canWebhooks={canWebhooks}
          onSaved={(saved) => take({ ...saved, stats: hook.stats })}
        />
      )}
      <MountOnOpen open={credentials !== null}>
        <PayCredentialsDialog
          credentials={credentials}
          onClose={() => setCredentials(null)}
        />
      </MountOnOpen>

      <Dialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
      >
        <ModalShell
          title={
            confirm === "delete"
              ? t("delete.title")
              : confirm === "secret"
                ? t("rotate.secret_title")
                : t("rotate.key_title")
          }
          description={
            confirm === "delete"
              ? t("delete.description")
              : confirm === "secret"
                ? t("rotate.secret_description")
                : t("rotate.key_description")
          }
        >
          <div className="w-full flex gap-3">
            <ButtonPill
              className="flex-1 py-4"
              disabled={pending}
              onClick={() => setConfirm(null)}
            >
              {t("cancel")}
            </ButtonPill>
            <ButtonPill
              tone="primary"
              className="flex-1 py-4"
              disabled={pending}
              onClick={confirmed}
            >
              {confirm === "delete"
                ? t("delete.confirm")
                : confirm === "secret"
                  ? t("rotate.secret_confirm")
                  : t("rotate.key_confirm")}
            </ButtonPill>
          </div>
        </ModalShell>
      </Dialog>
    </div>
  );
}
