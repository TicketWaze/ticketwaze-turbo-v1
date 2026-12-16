import { cn } from "@/lib/utils";

/*
 * Skeleton pieces for route-level `loading.tsx` files. A skeleton copies the
 * SHAPE of what will show (same sizes, same grid), so nothing jumps when the
 * data arrives; a circle in the middle of an empty page tells you nothing.
 * Server-safe: no hooks, no client code.
 */

export const pulse = "bg-neutral-200 animate-pulse";

/** One grey block. Give it the size and radius of the thing it stands for. */
export function Sk({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div aria-hidden className={cn(pulse, className)} style={style} />;
}

/** "‹ Back": the round arrow and its label (BackButton / SettingsHeader). */
export function SkBack() {
  return (
    <div className="flex items-center gap-4">
      <Sk className="size-[3.5rem] rounded-full" />
      <Sk className="w-20 h-6 rounded-lg" />
    </div>
  );
}

/** TopBar: the page title on the left, action pills on the right. */
export function SkTopBar({
  titleClassName = "w-[26rem] lg:w-[36rem]",
  actions = [],
}: {
  titleClassName?: string;
  /** Widths (Tailwind classes) of the action pills, desktop only. */
  actions?: string[];
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <Sk className={cn("h-12 rounded-xl", titleClassName)} />
      <div className="hidden lg:flex items-center gap-4">
        {actions.map((width, i) => (
          <Sk key={i} className={cn("h-[3.5rem] rounded-[3rem]", width)} />
        ))}
      </div>
    </div>
  );
}

/** The ruled row of headline numbers under an event / sale title. */
export function SkStatRow({ count }: { count: 3 | 4 }) {
  return (
    <ul
      className={cn(
        "grid grid-cols-2 divide-x divide-y divide-neutral-100 border-neutral-100 border-b",
        count === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <li
          key={i}
          className={cn(
            "pb-12 flex flex-col gap-3",
            i > 0 && "pl-10",
            i > 1 && "pt-8 lg:pt-0",
          )}
        >
          <Sk className="w-28 h-5 rounded-lg" />
          <Sk className="w-40 h-9 rounded-lg" />
        </li>
      ))}
    </ul>
  );
}

/** A table's ruled rows. Cell widths vary a little so it reads as text. */
export function SkTable({
  rows = 6,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="grid grid-cols-2 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-6 py-6 border-b border-neutral-100"
          style={{ "--cols": cols } as React.CSSProperties}
        >
          {Array.from({ length: cols }, (_, c) => (
            <Sk
              key={c}
              className={cn("h-6 rounded-lg", c > 1 && "hidden lg:block")}
              style={{ width: `${55 + ((i + c) % 4) * 10}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** The white bordered card of the create wizard (Section in CreateParts). */
export function SkSection({
  title = true,
  children,
}: {
  title?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-[54rem] mx-auto bg-white border border-neutral-100 rounded-[1.5rem] p-6 flex flex-col gap-6">
      {title && <Sk className="w-[18rem] h-6 rounded-lg" />}
      {children}
    </div>
  );
}

/** A grey rounded input field (Input / Select / TextArea). */
export function SkField({ tall = false }: { tall?: boolean }) {
  return (
    <Sk className={cn(tall ? "h-[15rem] rounded-[2rem]" : "h-[6rem] rounded-[5rem]", "w-full")} />
  );
}

/** The create wizard's header: Back, title and the three-step stepper. */
export function SkCreateHeader({ steps = 3 }: { steps?: number }) {
  return (
    <div className="flex flex-col gap-8 shrink-0">
      <SkBack />
      <div className="flex items-center gap-4 pb-4">
        <Sk className="flex-1 max-w-[22rem] h-10 rounded-xl" />
        <div className="hidden lg:flex items-center gap-4 w-[58rem] shrink-0">
          {Array.from({ length: steps }, (_, i) => (
            <div key={i} className="flex items-center gap-4 flex-1 last:flex-none">
              <Sk className="w-[11rem] h-6 rounded-lg" />
              {i < steps - 1 && <Sk className="flex-1 h-[.5rem] rounded-full" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The wizard's Continue button, centred under the cards (desktop). */
export function SkCreateFooter() {
  return (
    <div className="hidden lg:flex w-full max-w-[54rem] mx-auto pt-4 pb-8 shrink-0">
      <Sk className="flex-1 h-[6rem] rounded-[5rem]" />
    </div>
  );
}
