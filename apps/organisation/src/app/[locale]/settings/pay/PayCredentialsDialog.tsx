"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, TickCircle, Warning2 } from "iconsax-reactjs";
import { Dialog } from "@/components/ui/dialog";
import ModalShell from "@/components/shared/ModalShell";
import { ButtonPrimary } from "@/components/shared/buttons";
import type { PayCredentials } from "@/lib/pay";

function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useTranslations("Finance.pay");
  const [copied, setCopied] = useState(false);
  return (
    <div className="w-full flex flex-col gap-2">
      <span className="font-sans text-[1.3rem] leading-6 text-neutral-600">
        {label}
      </span>
      <div className="flex items-center gap-3 bg-neutral-100 rounded-[2rem] pl-6 pr-3 py-3">
        <code className="flex-1 min-w-0 break-all font-mono text-[1.3rem] leading-6 text-deep-200 select-all">
          {value}
        </code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            } catch {
              /* the value stays selectable; nothing else to do */
            }
          }}
          className="shrink-0 inline-flex items-center gap-2 rounded-[3rem] px-4 py-2 bg-white border border-neutral-200 font-sans text-[1.3rem] cursor-pointer hover:bg-neutral-50"
        >
          {copied ? (
            <TickCircle size="16" variant="Bold" color="#349C2E" aria-hidden />
          ) : (
            <Copy size="16" color="#2E3237" aria-hidden />
          )}
          {copied ? t("copied") : t("copy")}
        </button>
      </div>
    </div>
  );
}

/**
 * The key and the webhook secret, shown ONCE: the API stores the key hashed and
 * cannot read either back. Closing needs a deliberate click so it is not
 * dismissed by accident with nothing copied.
 */
export default function PayCredentialsDialog({
  credentials,
  onClose,
}: {
  credentials: PayCredentials | null;
  onClose: () => void;
}) {
  const t = useTranslations("Finance.pay");
  return (
    <Dialog
      open={credentials !== null}
      onOpenChange={(open) => {
        // Only the button below closes it.
        if (!open) return;
      }}
    >
      <ModalShell title={t("credentials.title")} description={t("credentials.description")}>
        {credentials?.apiKey && (
          <CopyRow label={t("credentials.api_key")} value={credentials.apiKey} />
        )}
        {credentials?.webhookSecret && (
          <CopyRow
            label={t("credentials.webhook_secret")}
            value={credentials.webhookSecret}
          />
        )}
        <p className="w-full flex items-start gap-3 rounded-[2rem] bg-warning/15 px-6 py-4 font-sans text-[1.3rem] leading-[2rem] text-neutral-800">
          <Warning2 size="20" variant="Bulk" color="#EA961C" aria-hidden className="shrink-0 mt-[.1rem]" />
          {t("credentials.warning")}
        </p>
        <ButtonPrimary type="button" onClick={onClose} className="w-full">
          {t("credentials.done")}
        </ButtonPrimary>
      </ModalShell>
    </Dialog>
  );
}
