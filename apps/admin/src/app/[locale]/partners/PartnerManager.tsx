"use client";
import { useState } from "react";
import { useSession } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowRight2, Copy, TickCircle, Warning2 } from "iconsax-reactjs";
import { Badge, HEADER_PILL, PILL_TONE } from "@/components/shared/DataTable";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, TextArea } from "@/components/shared/Inputs";
import { ButtonPrimary } from "@/components/shared/buttons";
import LoadingCircleSmall from "@/components/shared/LoadingCircleSmall";
import { useRouter } from "@/i18n/navigation";
import formatDate from "@/lib/FormatDate";
import { cn } from "@/lib/utils";
import OrganisationPicker, { type OrganisationOption } from "./OrganisationPicker";
import type { PartnerFee } from "./partnerShared";

export type ManagedPartner = {
  partnerId: string;
  slug: string;
  name: string;
  active: boolean;
  /** The organisation this account pays into; null for a legacy partner. */
  organisationId: string | null;
  organisationName: string | null;
  /** What each method costs this partner, and whether that is its own fee. */
  fee: PartnerFee;
  apiKeyPrefix: string;
  webhookUrl: string | null;
  hasWebhookSecret: boolean;
  returnOrigins: string[];
  payments: number;
  createdAt: string;
  updatedAt: string | null;
};

/** What the API answers once, right after making them. */
type Credentials = { apiKey?: string; webhookSecret?: string };

/** An answer of /admin/partners: the partner and, once, its credentials. */
type Answer = {
  status?: string;
  code?: string;
  partner: ManagedPartner;
  credentials?: Credentials;
};

type Confirm = "pause" | "resume" | "rotate-key" | "rotate-secret" | "delete";

/** The refusals the API names; anything else is the generic error. */
const KNOWN_CODES = [
  "SLUG_TAKEN",
  "WEBHOOK_NOT_HTTPS",
  "ORIGIN_NOT_HTTPS",
  "INVALID_URL",
  "INVALID_FIELDS",
  "PARTNER_HAS_PAYMENTS",
  "ORGANISATION_NOT_FOUND",
];

/** One call to /admin/partners; null when the API cannot be reached. */
function usePartnerCall() {
  const locale = useLocale();
  const { data: session } = useSession();
  const [busy, setBusy] = useState(false);

  async function call(method: string, path: string, body?: unknown) {
    setBusy(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/admin/partners${path}`, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${session?.user.accessToken}`,
          "Accept-Language": locale,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return (await response.json().catch(() => null)) as Answer | null;
    } catch {
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { call, busy };
}

function useRefusal() {
  const t = useTranslations("PartnersList.manage");
  return (data: Answer | null) =>
    data?.code && KNOWN_CODES.includes(data.code) ? t(`errors.${data.code}`) : t("errors.generic");
}

/**
 * Admin › Partners › Add partner. A partner is an organisation's Ticketwaze Pay
 * account, so the person must already have an organisation: it is picked first,
 * and what the partner collects is paid into it. The API key and the webhook
 * secret are shown ONCE, in the dialog that follows (the key is stored hashed
 * and the secret is never served again). On `partners.manage`.
 */
export function AddPartnerButton() {
  const t = useTranslations("PartnersList.manage");
  const router = useRouter();
  const { call, busy } = usePartnerCall();
  const refusal = useRefusal();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{ partner: ManagedPartner; credentials: Credentials } | null>(
    null,
  );

  async function save(values: PartnerFormValues) {
    const data = await call("POST", "", values);
    if (data?.status !== "success") return refusal(data);
    setOpen(false);
    setCreated({ partner: data.partner, credentials: data.credentials ?? {} });
    toast.success(t("created", { name: data.partner.name }));
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(HEADER_PILL, PILL_TONE.primary, "flex-none")}
      >
        {t("new")}
      </button>
      {open && (
        <PartnerFormDialog
          partner={null}
          busy={busy}
          onClose={() => setOpen(false)}
          onSave={save}
        />
      )}
      <CredentialsDialog
        credentials={created?.credentials ?? null}
        partnerName={created?.partner.name ?? ""}
        onClose={() => {
          const id = created?.partner.partnerId;
          setCreated(null);
          if (id) router.push(`/partners/${id}`);
        }}
      />
    </>
  );
}

/**
 * A partner's settings card: its identifiers, webhook and return origins, and
 * with `partners.manage` the actions on it (edit, re-key, pause, delete). Pausing
 * answers the partner's calls with 401 at once, without touching its keys;
 * payments already under way still complete and are still confirmed. A partner
 * that took any payment cannot be deleted, only paused: that history is money
 * collected on its behalf.
 */
export function PartnerSettings({
  partner,
  canManage,
}: {
  partner: ManagedPartner;
  canManage: boolean;
}) {
  const t = useTranslations("PartnersList.manage");
  const locale = useLocale();
  const router = useRouter();
  const { call, busy } = usePartnerCall();
  const refusal = useRefusal();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  async function save(values: PartnerFormValues) {
    const data = await call("PATCH", `/${partner.partnerId}`, {
      name: values.name,
      webhookUrl: values.webhookUrl,
      returnOrigins: values.returnOrigins,
    });
    if (data?.status !== "success") return refusal(data);
    setEditing(false);
    toast.success(t("saved"));
    router.refresh();
    return null;
  }

  async function confirmAction() {
    if (!confirm) return;
    const id = partner.partnerId;
    const data =
      confirm === "pause" || confirm === "resume"
        ? await call("PATCH", `/${id}`, { active: confirm === "resume" })
        : confirm === "delete"
          ? await call("DELETE", `/${id}`)
          : await call("POST", `/${id}/${confirm}`);

    if (data?.status !== "success") {
      toast.error(refusal(data));
      return;
    }
    setConfirm(null);
    if (confirm === "delete") {
      toast.success(t("deleted"));
      router.push("/partners");
      return;
    }
    router.refresh();
    if (data.credentials) setCredentials(data.credentials);
    else toast.success(t(confirm === "pause" ? "paused" : "resumed"));
  }

  const detailRow = (label: string, value: React.ReactNode) => (
    <p className="flex justify-between items-start gap-8 text-[1.4rem] leading-8 text-neutral-600">
      <span className="shrink-0">{label}</span>
      <span className="text-deep-100 font-medium text-right min-w-0 break-all">{value}</span>
    </p>
  );

  const action = (label: string, onClick: () => void, tone?: "danger") => (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex items-center justify-between gap-4 rounded-[1rem] px-5 py-4 text-[1.4rem] font-medium cursor-pointer transition-colors",
        tone === "danger"
          ? "bg-[#FFF1F1] hover:bg-[#FCE5EA] text-failure"
          : "bg-neutral-100 hover:bg-neutral-200 text-deep-100",
      )}
    >
      {label}
      <ArrowRight2 size="16" color={tone === "danger" ? "#D32F2F" : "#737C8A"} />
    </button>
  );

  return (
    <div className="flex flex-col gap-6">
      {!partner.active && (
        <p className="flex items-start gap-3 rounded-[1rem] bg-[#FFF7E6] px-5 py-4 text-[1.4rem] leading-7 text-[#B76E00]">
          <Warning2 size="18" variant="Bulk" color="#B76E00" className="shrink-0 mt-1" />
          {t("drawer.paused_alert")}
        </p>
      )}
      {detailRow(t("fields.slug"), partner.slug)}
      {partner.organisationName && detailRow(t("fields.organisation"), partner.organisationName)}
      {detailRow(
        t("columns.status"),
        <Badge tone={partner.active ? "success" : "warning"}>
          {partner.active ? t("active") : t("paused_badge")}
        </Badge>,
      )}
      {detailRow(t("columns.key"), <span className="font-mono">{partner.apiKeyPrefix}…</span>)}
      {detailRow(t("drawer.created"), formatDate(partner.createdAt, locale, "local"))}
      <div className="h-[2px] w-full bg-neutral-100" />
      {detailRow(t("fields.webhook"), partner.webhookUrl ?? t("none"))}
      {detailRow(
        t("fields.origins"),
        partner.returnOrigins.length ? (
          <span className="flex flex-col items-end">
            {partner.returnOrigins.map((origin) => (
              <span key={origin}>{origin}</span>
            ))}
          </span>
        ) : (
          t("none")
        ),
      )}
      {!partner.webhookUrl && (
        <p className="text-[1.3rem] leading-6 text-[#B76E00]">{t("drawer.no_webhook")}</p>
      )}

      {canManage && (
        <>
          <div className="h-[2px] w-full bg-neutral-100" />
          <div className="flex flex-col gap-3">
            {action(t("drawer.edit"), () => setEditing(true))}
            {action(t("drawer.rotate_key"), () => setConfirm("rotate-key"))}
            {action(t("drawer.rotate_secret"), () => setConfirm("rotate-secret"))}
            {partner.active
              ? action(t("drawer.pause"), () => setConfirm("pause"), "danger")
              : action(t("drawer.resume"), () => setConfirm("resume"))}
            {partner.payments === 0 && action(t("drawer.delete"), () => setConfirm("delete"), "danger")}
          </div>
          {partner.payments > 0 && (
            <p className="text-[1.3rem] leading-6 text-neutral-500">{t("drawer.cannot_delete")}</p>
          )}
        </>
      )}

      {editing && (
        <PartnerFormDialog
          partner={partner}
          busy={busy}
          onClose={() => setEditing(false)}
          onSave={save}
        />
      )}

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <DialogContent>
          {confirm && (
            <>
              <DialogTitle>{t(`confirm.${confirm}.title`)}</DialogTitle>
              <DialogDescription className="text-[1.5rem] text-neutral-600 leading-8">
                {t(`confirm.${confirm}.body`, { name: partner.name })}
              </DialogDescription>
              <DialogFooter className="mt-2 flex gap-4">
                <button
                  type="button"
                  onClick={() => setConfirm(null)}
                  className={cn(HEADER_PILL, PILL_TONE.neutral)}
                >
                  {t("confirm.cancel")}
                </button>
                <button
                  type="button"
                  onClick={confirmAction}
                  disabled={busy}
                  className={cn(
                    HEADER_PILL,
                    "text-white text-[1.4rem] min-w-[14rem]",
                    confirm === "resume"
                      ? "bg-primary-500 hover:bg-primary-600"
                      : "bg-failure hover:bg-failure/90",
                  )}
                >
                  {busy ? <LoadingCircleSmall /> : t(`confirm.${confirm}.action`)}
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <CredentialsDialog
        credentials={credentials}
        partnerName={partner.name}
        onClose={() => setCredentials(null)}
      />
    </div>
  );
}

export type PartnerFormValues = {
  organisationId?: string;
  slug: string;
  name: string;
  webhookUrl: string | null;
  returnOrigins: string[];
};

/** "BTI Admission" → "bti-admission", what the slug field starts from. */
const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

/**
 * Register a partner, or edit one. The slug is fixed once created: it names
 * the partner in filters and in `ace partner:create`. Return origins are one
 * per line; the API keeps only `scheme://host[:port]` of each.
 */
function PartnerFormDialog({
  partner,
  busy,
  onClose,
  onSave,
}: {
  partner: ManagedPartner | null;
  busy: boolean;
  onClose: () => void;
  /** Answers the error to show, or null when saved. */
  onSave: (values: PartnerFormValues) => Promise<string | null>;
}) {
  const t = useTranslations("PartnersList.manage");
  const [name, setName] = useState(partner?.name ?? "");
  const [slug, setSlug] = useState(partner?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  const [webhook, setWebhook] = useState(partner?.webhookUrl ?? "");
  const [origins, setOrigins] = useState((partner?.returnOrigins ?? []).join("\n"));
  const [organisation, setOrganisation] = useState<OrganisationOption | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Picking the organisation names the partner after it, until the name is typed over. */
  function pick(option: OrganisationOption) {
    setOrganisation(option);
    setError(null);
    if (!name.trim() || name === organisation?.name) {
      setName(option.name);
      if (!slugTouched) setSlug(slugify(option.name));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!partner && !organisation) {
      setError(t("errors.ORGANISATION_REQUIRED"));
      return;
    }
    if (name.trim().length < 2 || (!partner && !/^[a-z0-9-]{2,40}$/.test(slug))) {
      setError(t("errors.INVALID_FIELDS"));
      return;
    }
    setError(
      await onSave({
        organisationId: organisation?.organisationId,
        slug,
        name: name.trim(),
        webhookUrl: webhook.trim() || null,
        returnOrigins: origins
          .split(/[\s,]+/)
          .map((o) => o.trim())
          .filter(Boolean),
      }),
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle className="font-primary font-medium text-[2.4rem] leading-12 text-black pr-12">
          {partner ? t("form.edit_title") : t("form.create_title")}
        </DialogTitle>
        <DialogDescription className="text-[1.4rem] leading-8 text-neutral-600 -mt-2">
          {partner ? t("form.edit_description") : t("form.create_description")}
        </DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6 pt-4">
          {!partner && <OrganisationPicker value={organisation} onChange={pick} />}
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!partner && !slugTouched) setSlug(slugify(e.target.value));
              setError(null);
            }}
            autoComplete="off"
            autoFocus={Boolean(partner)}
          >
            {t("fields.name")}
          </Input>
          {!partner && (
            <div className="flex flex-col gap-2">
              <Input
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value.toLowerCase());
                  setSlugTouched(true);
                  setError(null);
                }}
                autoCapitalize="none"
                autoComplete="off"
              >
                {t("fields.slug")}
              </Input>
              <span className="px-8 text-[1.2rem] leading-6 text-neutral-500">
                {t("fields.slug_hint")}
              </span>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Input
              type="url"
              value={webhook}
              onChange={(e) => {
                setWebhook(e.target.value);
                setError(null);
              }}
              autoCapitalize="none"
              autoComplete="off"
            >
              {t("fields.webhook")}
            </Input>
            <span className="px-8 text-[1.2rem] leading-6 text-neutral-500">
              {t("fields.webhook_hint")}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <label className="px-2 text-[1.3rem] font-medium text-deep-100">
              {t("fields.origins")}
            </label>
            <TextArea
              value={origins}
              onChange={(e) => {
                setOrigins(e.target.value);
                setError(null);
              }}
              textareaClassName="min-h-[12rem] pt-6 font-mono text-[1.3rem]"
              autoCapitalize="none"
              spellCheck={false}
            >
              {null}
            </TextArea>
            <span className="px-8 text-[1.2rem] leading-6 text-neutral-500">
              {t("fields.origins_hint")}
            </span>
          </div>
          {error && (
            <p className="rounded-[1rem] bg-[#FFF1F1] px-5 py-4 text-[1.4rem] leading-7 text-failure">
              {error}
            </p>
          )}
          <ButtonPrimary type="submit" disabled={busy} className="w-full h-[5.6rem]">
            {busy ? <LoadingCircleSmall /> : partner ? t("form.save") : t("form.create")}
          </ButtonPrimary>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The one time a key or secret is readable. Closing needs the button: a click
 * beside the card or Escape would lose them for good.
 */
function CredentialsDialog({
  credentials,
  partnerName,
  onClose,
}: {
  credentials: Credentials | null;
  partnerName: string;
  onClose: () => void;
}) {
  const t = useTranslations("PartnersList.manage.credentials");
  const [copied, setCopied] = useState<string | null>(null);

  const lines = [
    credentials?.apiKey && { label: t("key"), env: "TICKETWAZE_PAY_KEY", value: credentials.apiKey },
    credentials?.webhookSecret && {
      label: t("secret"),
      env: "TICKETWAZE_PAY_WEBHOOK_SECRET",
      value: credentials.webhookSecret,
    },
  ].filter(Boolean) as { label: string; env: string; value: string }[];

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      toast.error(t("copy_failed"));
    }
  }

  return (
    <Dialog open={credentials !== null}>
      <DialogContent
        className="[&>[data-slot=dialog-close]]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle className="font-primary font-medium text-[2.4rem] leading-12 text-black">
          {t("title", { name: partnerName })}
        </DialogTitle>
        <DialogDescription asChild>
          <p className="flex items-start gap-3 rounded-[1rem] bg-[#FFF7E6] px-5 py-4 text-[1.4rem] leading-7 text-[#B76E00]">
            <Warning2 size="18" variant="Bulk" color="#B76E00" className="shrink-0 mt-1" />
            {t("warning")}
          </p>
        </DialogDescription>
        <div className="flex flex-col gap-5 pt-2">
          {lines.map((line) => (
            <div key={line.env} className="flex flex-col gap-2">
              <span className="text-[1.3rem] font-medium text-deep-100">{line.label}</span>
              <div className="flex items-center gap-3 rounded-[1rem] bg-neutral-100 pl-5 pr-2 py-2">
                <code className="flex-1 min-w-0 break-all font-mono text-[1.3rem] leading-7 text-deep-100">
                  {line.env}={line.value}
                </code>
                <button
                  type="button"
                  onClick={() => copy(line.env, `${line.env}=${line.value}`)}
                  aria-label={t("copy")}
                  className="w-[3.6rem] h-[3.6rem] shrink-0 rounded-full bg-white flex items-center justify-center cursor-pointer hover:bg-neutral-200 transition-colors"
                >
                  {copied === line.env ? (
                    <TickCircle size="18" variant="Bulk" color="#1E8E4E" />
                  ) : (
                    <Copy size="18" variant="Bulk" color="#454A53" />
                  )}
                </button>
              </div>
            </div>
          ))}
          {lines.length > 1 && (
            <button
              type="button"
              onClick={() => copy("all", lines.map((l) => `${l.env}=${l.value}`).join("\n"))}
              className={cn(HEADER_PILL, PILL_TONE.neutral, "self-start")}
            >
              {copied === "all" ? t("copied") : t("copy_all")}
            </button>
          )}
          <p className="text-[1.3rem] leading-6 text-neutral-600">{t("where")}</p>
        </div>
        <ButtonPrimary
          type="button"
          className="w-full h-[5.6rem] mt-2"
          onClick={() => {
            setCopied(null);
            onClose();
          }}
        >
          {t("done")}
        </ButtonPrimary>
      </DialogContent>
    </Dialog>
  );
}
