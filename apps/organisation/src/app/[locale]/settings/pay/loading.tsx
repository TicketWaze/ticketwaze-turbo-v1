import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { TableSkeleton } from "../../finance/loading";

const pulse = "bg-neutral-200 animate-pulse";

/** Mirrors Settings › Ticketwaze Pay (and a hook's page): back, title, four figures, tables. */
export default function Loading() {
  return (
    <OrganizerLayout title="">
      <div className="flex flex-col gap-12 lg:gap-16">
        <div className="flex flex-col gap-8">
          <div className={`${pulse} w-[9rem] h-[3.5rem] rounded-full`} />
          <div className="flex items-center justify-between">
            <div className={`${pulse} w-[18rem] h-12 rounded-xl`} />
            <div
              className={`${pulse} hidden lg:block w-[12rem] h-[3.5rem] rounded-[3rem]`}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 border-b border-neutral-100 pb-10">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-3">
              <div className={`${pulse} w-28 h-6 rounded-lg`} />
              <div className={`${pulse} w-36 h-10 rounded-lg`} />
            </div>
          ))}
        </div>
        <TableSkeleton />
        <TableSkeleton />
      </div>
    </OrganizerLayout>
  );
}
