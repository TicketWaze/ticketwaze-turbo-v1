"use client";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CreateHook, UpdateHook } from "@/actions/PayActions";
import { Dialog } from "@/components/ui/dialog";
import ModalShell from "@/components/shared/ModalShell";
import { ButtonPrimary } from "@/components/shared/buttons";
import { Input, TextArea } from "@/components/shared/Inputs";
import {
  parseList,
  type PayCredentials,
  type PayHook,
} from "@/lib/pay";

/**
 * Creating a hook, or editing one: its name, where customers come back to after
 * paying, and optionally where we confirm a payment. The API refuses anything
 * that is not https (localhost aside) and answers a code for each reason. A
 * created hook answers its key and secret once; the caller shows them.
 */
export default function HookFormDialog({
  open,
  onOpenChange,
  hook,
  canWebhooks,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set when editing. */
  hook?: PayHook;
  canWebhooks: boolean;
  onSaved: (hook: PayHook, credentials?: PayCredentials) => void;
}) {
  const t = useTranslations("Finance.pay");
  const locale = useLocale();
  const [name, setName] = useState(hook?.name ?? "");
  const [origins, setOrigins] = useState(hook?.returnOrigins.join("\n") ?? "");
  const [webhook, setWebhook] = useState(hook?.webhookUrl ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const editing = Boolean(hook);

  const submit = () => {
    setError("");
    const returnOrigins = parseList(origins);
    if (name.trim().length < 2) return setError(t("errors.name_required"));
    if (returnOrigins.length === 0)
      return setError(t("errors.origins_required"));
    start(async () => {
      const webhookUrl = webhook.trim() || null;
      const result = hook
        ? await UpdateHook(
            hook.hookId,
            {
              name: name.trim(),
              returnOrigins,
              // Only sent when the member may change it, and only if it did.
              ...(canWebhooks && webhookUrl !== hook.webhookUrl
                ? { webhookUrl }
                : {}),
            },
            locale,
          )
        : await CreateHook(
            {
              name: name.trim(),
              returnOrigins,
              webhookUrl: canWebhooks ? webhookUrl : null,
            },
            locale,
          );
      if (!result.ok) {
        setError(
          result.code && t.has(`errors.${result.code}`)
            ? t(`errors.${result.code}`)
            : t("errors.generic"),
        );
        return;
      }
      if (!result.hook) return setError(t("errors.generic"));
      onSaved(result.hook, result.credentials);
      onOpenChange(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ModalShell
        title={editing ? t("form.edit_title") : t("form.create_title")}
        description={editing ? undefined : t("form.create_description")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="w-full flex flex-col gap-4"
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={pending}
            maxLength={120}
            autoComplete="off"
          >
            {t("form.name")}
          </Input>
          <TextArea
            value={origins}
            onChange={(e) => setOrigins(e.target.value)}
            disabled={pending}
            spellCheck={false}
          >
            {t("form.origins")}
          </TextArea>
          <p className="font-sans text-[1.3rem] leading-[2rem] text-neutral-600 px-8 -mt-2">
            {t("form.origins_hint")}
          </p>
          <Input
            value={webhook}
            onChange={(e) => setWebhook(e.target.value)}
            disabled={pending || !canWebhooks}
            type="url"
            autoComplete="off"
            spellCheck={false}
          >
            {t("form.webhook")}
          </Input>
          <p className="font-sans text-[1.3rem] leading-[2rem] text-neutral-600 px-8 -mt-2">
            {canWebhooks ? t("form.webhook_hint") : t("form.webhook_locked")}
          </p>
          {error && (
            <p role="alert" className="font-sans text-[1.3rem] text-failure px-8">
              {error}
            </p>
          )}
          <ButtonPrimary type="submit" disabled={pending} className="w-full">
            {pending
              ? editing
                ? t("form.saving")
                : t("form.creating")
              : editing
                ? t("save")
                : t("create_hook")}
          </ButtonPrimary>
        </form>
      </ModalShell>
    </Dialog>
  );
}
