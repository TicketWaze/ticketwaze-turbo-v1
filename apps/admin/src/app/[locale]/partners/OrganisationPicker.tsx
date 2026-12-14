"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { TickCircle } from "iconsax-reactjs";
import { Badge, type BadgeTone } from "@/components/shared/DataTable";
import SearchField from "@/components/shared/SearchField";
import { cn } from "@/lib/utils";

export type OrganisationOption = {
  organisationId: string;
  name: string;
  email: string | null;
  kycStatus: "unverified" | "pending" | "approved" | "rejected";
  suspended: boolean;
  owner: { email: string; name: string } | null;
};

const KYC_TONE: Record<OrganisationOption["kycStatus"], BadgeTone> = {
  approved: "success",
  pending: "warning",
  unverified: "neutral",
  rejected: "danger",
};

/**
 * Finds the organisation a new partner pays into. A partner is always an
 * organisation's account, so the person behind it must already have one: it is
 * searched by organisation name or by its owner's email, and picked from the list.
 */
export default function OrganisationPicker({
  value,
  onChange,
}: {
  value: OrganisationOption | null;
  onChange: (organisation: OrganisationOption) => void;
}) {
  const t = useTranslations("PartnersList.picker");
  const { data: session } = useSession();
  const [term, setTerm] = useState("");
  const [options, setOptions] = useState<OrganisationOption[] | null>(null);

  useEffect(() => {
    if (!session?.user.accessToken) return;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/admin/partners/organisations?search=${encodeURIComponent(term.trim())}`,
          {
            headers: { Authorization: `Bearer ${session.user.accessToken}` },
            signal: controller.signal,
          },
        );
        const data = await response.json().catch(() => null);
        setOptions(data?.status === "success" ? data.organisations : []);
      } catch {
        // Aborted by a newer search, or the API is unreachable.
      }
    }, 250);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [term, session?.user.accessToken]);

  return (
    <div className="flex flex-col gap-3">
      <span className="px-2 text-[1.3rem] font-medium text-deep-100">{t("label")}</span>
      <SearchField value={term} onChange={setTerm} placeholder={t("search")} className="flex w-full" />
      <ul className="flex flex-col max-h-[22rem] overflow-y-auto rounded-[1.5rem] border border-neutral-100">
        {options === null && <li className="px-5 py-4 text-[1.4rem] text-neutral-500">…</li>}
        {options?.length === 0 && (
          <li className="px-5 py-4 text-[1.4rem] leading-7 text-neutral-600">{t("none")}</li>
        )}
        {options?.map((option) => {
          const selected = value?.organisationId === option.organisationId;
          return (
            <li key={option.organisationId} className="border-b border-neutral-100 last:border-b-0">
              <button
                type="button"
                onClick={() => onChange(option)}
                aria-pressed={selected}
                className={cn(
                  "w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer transition-colors",
                  selected ? "bg-primary-50" : "hover:bg-neutral-50",
                )}
              >
                <span className="flex flex-col min-w-0">
                  <span className="text-[1.5rem] leading-8 font-medium text-deep-100 truncate">
                    {option.name}
                  </span>
                  <span className="text-[1.2rem] leading-6 text-neutral-500 truncate">
                    {option.owner ? option.owner.email : (option.email ?? "—")}
                  </span>
                </span>
                <span className="flex items-center gap-3 shrink-0">
                  {option.suspended ? (
                    <Badge tone="danger">{t("suspended")}</Badge>
                  ) : (
                    <Badge tone={KYC_TONE[option.kycStatus]}>{t(`kyc.${option.kycStatus}`)}</Badge>
                  )}
                  {selected && <TickCircle size="20" variant="Bold" color="#E45B00" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="px-2 text-[1.2rem] leading-6 text-neutral-500">{t("hint")}</p>
    </div>
  );
}
