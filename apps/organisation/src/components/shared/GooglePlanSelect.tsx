"use client";
import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GOOGLE_PLANS,
  GOOGLE_PLAN_LIMITS,
  WORKSPACE_PLANS,
  type GoogleAccountType,
  type GooglePlan,
  sellableSeats,
} from "@/lib/googleMeetPlans";

/**
 * WHICH GOOGLE PLAN THIS ACCOUNT IS ON.
 *
 * The sign-in tells us the account TYPE, so only what is left open is asked:
 * a personal account has exactly one plan and is shown it, not asked; a
 * Workspace account chooses among the Workspace tiers, because Google will not
 * tell us the edition.
 *
 * The limits sit in the option text on purpose. The failure this exists to stop
 * is an organiser who does not know their free Gmail cuts a group call off after
 * an hour, and a bare list of plan names would teach them nothing — they would
 * pick the right plan and still schedule a three-hour event. Seeing "60 minutes"
 * beside "Free" at the moment of choosing is most of the fix.
 */
export default function GooglePlanSelect({
  value,
  onChange,
  disabled,
  accountType,
}: {
  value: GooglePlan | null;
  onChange: (plan: GooglePlan) => void;
  disabled?: boolean;
  /** Narrows the choices. Null or absent (an older connection): every plan. */
  accountType?: GoogleAccountType | null;
}) {
  const t = useTranslations("Settings.integrations.google.plans");
  const plans: readonly GooglePlan[] =
    accountType === "workspace"
      ? WORKSPACE_PLANS
      : accountType === "personal"
        ? ["free"]
        : GOOGLE_PLANS;

  /**
   * A personal account has nothing to choose, so it is not offered a dropdown:
   * the line says what it gets and why, which is the point of showing it.
   */
  if (accountType === "personal") {
    return (
      <div className="bg-neutral-100 w-full rounded-[5rem] px-12 py-8 text-[1.5rem] leading-8 text-deep-200">
        {t("option", {
          name: t("free"),
          seats: sellableSeats("free"),
          duration: formatDuration(GOOGLE_PLAN_LIMITS.free.maxMeetingMinutes, t),
        })}
      </div>
    );
  }

  return (
    <Select
      value={value ?? undefined}
      onValueChange={(next) => onChange(next as GooglePlan)}
      disabled={disabled}
    >
      <SelectTrigger className="bg-neutral-100 w-full rounded-[5rem] p-12 text-[1.5rem] leading-8 placeholder:text-neutral-600 text-deep-200 outline-none border border-transparent focus:border-primary-500">
        <SelectValue placeholder={t("placeholder")} />
      </SelectTrigger>
      {/*
        Bounded to the viewport rather than to the label. "Workspace Business
        Standard · 149 tickets · 24 hours" is a long line, and inside the
        360px-wide create dialog an unbounded menu would run off the screen.
      */}
      <SelectContent className="max-w-[min(90vw,480px)]">
        {plans.map((plan) => (
          <SelectItem
            key={plan}
            value={plan}
            // Wraps instead of overflowing: the limits are the reason this
            // dropdown exists, so they must stay readable at any width.
            className="text-[1.5rem] leading-8 text-deep-200 whitespace-normal"
          >
            {t("option", {
              name: t(plan),
              seats: sellableSeats(plan),
              duration: formatDuration(
                GOOGLE_PLAN_LIMITS[plan].maxMeetingMinutes,
                t,
              ),
            })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Minutes below two hours, hours above.
 *
 * "1 hour" for the free tier would read as a rounding artefact; 60 minutes is
 * how Google states it and how an organiser will recognise it.
 */
export function formatDuration(
  minutes: number,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  return minutes < 120
    ? t("durationMinutes", { minutes })
    : t("durationHours", { hours: Math.floor(minutes / 60) });
}
