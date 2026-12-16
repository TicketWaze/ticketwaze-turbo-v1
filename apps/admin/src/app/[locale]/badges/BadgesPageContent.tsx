"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Personalcard, Add } from "iconsax-reactjs";
import { PAGE_SCROLLER } from "@/components/shared/PageTitle";
import FilterPill from "@/components/shared/FilterPill";
import SearchField from "@/components/shared/SearchField";
import TablePagination from "@/components/shared/TablePagination";
import ModalShell from "@/components/shared/ModalShell";
import { Reveal } from "@/components/shared/motion";
import { Dialog } from "@/components/ui/dialog";
import { usePathname, useRouter } from "@/i18n/navigation";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import type { Badge, BadgeRole, BadgeStatus } from "./BadgeCard";

export type BadgesData = {
  badges: Badge[];
  meta: { total: number; page: number; perPage: number; lastPage: number };
};

const ROLES: BadgeRole[] = ["employee", "member", "staff"];
const STATUSES: BadgeStatus[] = ["active", "suspended", "revoked"];

const STATUS_BADGE: Record<BadgeStatus, string> = {
  active: "bg-success/10 text-success",
  suspended: "bg-warning/15 text-[#C98A00]",
  revoked: "bg-neutral-100 text-neutral-700",
};

const field =
  "w-full bg-neutral-100 rounded-[10px] px-6 py-5 text-[1.5rem] leading-8 text-deep-200 outline-none border border-transparent focus:border-primary-500";

/**
 * Admin → Badges: the QR badges of Ticketwaze's employees, members and staff.
 * One badge opens every activity; here an admin creates it (with a photo),
 * prints it, and can suspend, revoke or re-issue it. See the API's
 * AdminBadgesController and services/badges.
 */
export default function BadgesPageContent({
  data,
  filters,
}: {
  data: BadgesData | null;
  filters: { role: string | null; status: string | null; search: string };
}) {
  const t = useTranslations("Badges");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { can } = usePermissions();
  const token = session?.user.accessToken ?? "";
  const api = process.env.NEXT_PUBLIC_API_URL;
  const canEdit = can("admins.edit");

  const [pending, startTransition] = useTransition();
  const [term, setTerm] = useState(filters.search);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Badge | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function update(changes: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    }
    if (!("page" in changes)) params.delete("page");
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  useEffect(() => {
    if (term.trim() === filters.search) return;
    const id = setTimeout(() => update({ search: term.trim() || null }), 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const rows = data?.badges ?? [];
  const meta = data?.meta;
  const filtering = Boolean(filters.role || filters.status || filters.search);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function print(ids: string[]) {
    window.open(`/${locale}/badges/print?ids=${ids.join(",")}`, "_blank");
  }

  async function act(badge: Badge, key: "status" | "reissue", body?: { status: BadgeStatus }) {
    if (busy) return;
    setBusy(badge.badgeId + key);
    try {
      const res = await fetch(`${api}/admin/badges/${badge.badgeId}/${key}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const result = await res.json();
      if (result.status !== "success") throw new Error(result.message);
      toast.success(t("toasts.saved"));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t("toasts.error"));
    } finally {
      setBusy(null);
    }
  }

  function setStatus(badge: Badge, status: BadgeStatus) {
    if (status === "revoked" && !window.confirm(t("confirm.revoke", { name: badge.fullName }))) return;
    void act(badge, "status", { status });
  }

  function reissue(badge: Badge) {
    if (!window.confirm(t("confirm.reissue", { name: badge.fullName }))) return;
    void act(badge, "reissue");
  }

  const link = "text-[1.3rem] font-medium text-primary-500 hover:underline cursor-pointer disabled:opacity-50";

  return (
    <div className={cn(PAGE_SCROLLER, "gap-0")} aria-busy={pending}>
      <div className="sticky top-0 z-20 bg-white pb-8 flex items-center justify-between gap-6">
        <h3 className="font-primary font-medium text-[2.6rem] leading-12 text-black">{t("title")}</h3>
        <div className="flex items-center gap-4">
          {selected.size > 0 && (
            <button
              type="button"
              onClick={() => print([...selected])}
              className="px-8 py-4 rounded-[100px] border border-neutral-200 text-[1.4rem] font-medium cursor-pointer hover:bg-neutral-50"
            >
              {t("actions.print_selected", { count: selected.size })}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="px-8 py-4 rounded-[100px] bg-primary-500 text-white text-[1.4rem] font-medium cursor-pointer hover:bg-primary-500/80 flex items-center gap-3"
            >
              <Add size="18" color="#fff" aria-hidden />
              {t("actions.create")}
            </button>
          )}
        </div>
      </div>

      <Reveal className="flex flex-col gap-6 pt-4">
        <p className="max-w-[70rem] text-[1.5rem] leading-8 text-neutral-600">{t("intro")}</p>
        <div className="flex flex-wrap items-center gap-4">
          <FilterPill
            label={t("filters.role_label")}
            value={filters.role ?? "all"}
            defaultValue="all"
            placeholder={t("filters.role")}
            options={[
              { value: "all", label: t("filters.role") },
              ...ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) })),
            ]}
            onChange={(v) => update({ role: v === "all" ? null : v })}
            pending={pending}
          />
          <FilterPill
            label={t("filters.status_label")}
            value={filters.status ?? "all"}
            defaultValue="all"
            placeholder={t("filters.status")}
            options={[
              { value: "all", label: t("filters.status") },
              ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
            ]}
            onChange={(v) => update({ status: v === "all" ? null : v })}
            pending={pending}
          />
          <SearchField
            value={term}
            onChange={setTerm}
            placeholder={t("filters.search")}
            className="flex w-full lg:w-[26rem]"
          />
        </div>

        <div
          className={cn(
            "grid gap-6 sm:grid-cols-2 xl:grid-cols-3 transition-opacity",
            pending && "opacity-60",
          )}
        >
          {rows.map((badge) => (
            <div
              key={badge.badgeId}
              className="border border-neutral-100 rounded-[1.6rem] p-6 flex gap-5 items-start"
            >
              <input
                type="checkbox"
                aria-label={t("actions.select", { name: badge.fullName })}
                checked={selected.has(badge.badgeId)}
                onChange={() => toggle(badge.badgeId)}
                className="mt-2 size-5 accent-[#FF5C00] cursor-pointer"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={badge.photoUrl}
                alt=""
                className="size-[7rem] rounded-full object-cover bg-neutral-100 shrink-0"
              />
              <div className="min-w-0 flex-1 flex flex-col gap-2">
                <span className="truncate text-[1.7rem] font-semibold text-deep-100" title={badge.fullName}>
                  {badge.fullName}
                </span>
                <span className="text-[1.3rem] text-neutral-500 truncate">
                  {t(`roles.${badge.role}`)}
                  {badge.jobTitle ? ` · ${badge.jobTitle}` : ""}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "py-[0.3rem] px-3 rounded-[30px] text-[1.1rem] font-bold uppercase",
                      STATUS_BADGE[badge.status],
                    )}
                  >
                    {t(`status.${badge.status}`)}
                  </span>
                  {badge.expiresAt && (
                    <span
                      className={cn(
                        "text-[1.2rem]",
                        badge.expired ? "text-failure font-medium" : "text-neutral-500",
                      )}
                    >
                      {badge.expired ? t("expired") : t("expires")}{" "}
                      {new Date(badge.expiresAt).toLocaleDateString(locale)}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
                  <button type="button" className={link} onClick={() => print([badge.badgeId])}>
                    {t("actions.print")}
                  </button>
                  {canEdit && (
                    <>
                      <button type="button" className={link} onClick={() => setEditing(badge)}>
                        {t("actions.edit")}
                      </button>
                      {badge.status === "active" && (
                        <button type="button" className={link} disabled={!!busy} onClick={() => setStatus(badge, "suspended")}>
                          {t("actions.suspend")}
                        </button>
                      )}
                      {badge.status === "suspended" && (
                        <button type="button" className={link} disabled={!!busy} onClick={() => setStatus(badge, "active")}>
                          {t("actions.activate")}
                        </button>
                      )}
                      {badge.status !== "revoked" && (
                        <>
                          <button type="button" className={link} disabled={!!busy} onClick={() => reissue(badge)}>
                            {t("actions.reissue")}
                          </button>
                          <button
                            type="button"
                            className={cn(link, "text-failure")}
                            disabled={!!busy}
                            onClick={() => setStatus(badge, "revoked")}
                          >
                            {t("actions.revoke")}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {data === null ? (
          <p className="text-[1.6rem] text-failure leading-10 text-center py-16">{t("load_error")}</p>
        ) : (
          rows.length === 0 &&
          (filtering ? (
            <p className="text-[1.6rem] text-neutral-600 leading-10 text-center py-16">{t("no_results")}</p>
          ) : (
            <div className="flex flex-col items-center gap-10 py-16">
              <div className="rounded-full bg-neutral-100 p-6">
                <div className="rounded-full bg-neutral-200 p-8">
                  <Personalcard size="44" variant="Bulk" color="#454A53" />
                </div>
              </div>
              <p className="max-w-[44rem] text-[1.6rem] text-neutral-600 leading-9 text-center">{t("empty")}</p>
            </div>
          ))
        )}

        {meta && meta.lastPage > 1 && (
          <TablePagination
            page={meta.page}
            count={meta.lastPage}
            onChange={(page) => update({ page: page > 1 ? String(page) : null })}
            prevLabel={t("prev")}
            nextLabel={t("next")}
          />
        )}
      </Reveal>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing !== null && (
          <BadgeForm
            key={editing === "new" ? "new" : editing.badgeId}
            badge={editing === "new" ? null : editing}
            token={token}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function BadgeForm({
  badge,
  token,
  onDone,
}: {
  badge: Badge | null;
  token: string;
  onDone: () => void;
}) {
  const t = useTranslations("Badges");
  const api = process.env.NEXT_PUBLIC_API_URL;
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState(badge?.fullName ?? "");
  const [role, setRole] = useState<BadgeRole>(badge?.role ?? "employee");
  const [jobTitle, setJobTitle] = useState(badge?.jobTitle ?? "");
  const [expiresAt, setExpiresAt] = useState(badge?.expiresAt?.slice(0, 10) ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(badge?.photoUrl ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!badge && !photo) {
      toast.error(t("form.photo_required"));
      return;
    }
    setSaving(true);
    try {
      const body = new FormData();
      body.set("fullName", fullName.trim());
      body.set("role", role);
      body.set("jobTitle", jobTitle.trim());
      body.set("expiresAt", expiresAt);
      if (photo) body.set("photo", photo);
      const res = await fetch(`${api}/admin/badges${badge ? `/${badge.badgeId}` : ""}`, {
        method: badge ? "PATCH" : "POST",
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const result = await res.json();
      if (result.status !== "success") throw new Error(result.message);
      toast.success(t("toasts.saved"));
      onDone();
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t("toasts.error"));
    } finally {
      setSaving(false);
    }
  }

  const label = "text-[1.3rem] font-medium text-neutral-600";

  return (
    <ModalShell title={badge ? t("form.edit_title") : t("form.create_title")}>
      <form onSubmit={submit} className="w-full flex flex-col gap-6">
        <div className="flex items-center gap-6">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-[9rem] rounded-full object-cover bg-neutral-100" />
          ) : (
            <div className="size-[9rem] rounded-full bg-neutral-100 flex items-center justify-center">
              <Personalcard size="36" variant="Bulk" color="#737C8A" />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-8 py-4 rounded-[100px] border border-neutral-200 text-[1.4rem] font-medium cursor-pointer hover:bg-neutral-50 w-fit"
            >
              {preview ? t("form.change_photo") : t("form.choose_photo")}
            </button>
            <span className="text-[1.2rem] text-neutral-500">{t("form.photo_hint")}</span>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
        </div>

        <label className="flex flex-col gap-2">
          <span className={label}>{t("form.full_name")}</span>
          <input
            className={field}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            minLength={2}
            maxLength={120}
          />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-2">
            <span className={label}>{t("form.role")}</span>
            <select className={field} value={role} onChange={(e) => setRole(e.target.value as BadgeRole)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`roles.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2">
            <span className={label}>{t("form.expires")}</span>
            <input type="date" className={field} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </label>
        </div>
        <label className="flex flex-col gap-2">
          <span className={label}>{t("form.job_title")}</span>
          <input className={field} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="px-12 py-6 rounded-[100px] bg-primary-500 disabled:bg-primary-500/50 text-white text-[1.5rem] font-medium cursor-pointer hover:bg-primary-500/80"
        >
          {saving ? t("form.saving") : badge ? t("form.save") : t("form.create")}
        </button>
      </form>
    </ModalShell>
  );
}
