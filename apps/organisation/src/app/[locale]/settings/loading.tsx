import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { Sk } from "@/components/shared/Skeleton";

/** Mirrors Settings: the title and the grid of section cards. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-10 pb-16 flex-1 min-h-0 overflow-hidden">
        <Sk className="h-12 w-[16rem] rounded-xl" />
        <ul className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
          {Array.from({ length: 9 }, (_, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-4 rounded-[1.2rem] bg-neutral-100 px-6 py-8 lg:py-10"
            >
              <span className="flex items-center gap-5">
                <Sk className="size-[2.4rem] rounded-lg bg-neutral-200" />
                <Sk className="h-6 w-[12rem] rounded-lg" />
              </span>
              <Sk className="size-[3.2rem] rounded-full" />
            </li>
          ))}
        </ul>
      </div>
    </OrganizerLayout>
  );
}
