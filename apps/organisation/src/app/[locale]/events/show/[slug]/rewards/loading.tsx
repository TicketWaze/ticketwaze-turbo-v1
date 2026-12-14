import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { Sk, SkTable, SkTopBar } from "@/components/shared/Skeleton";

/** Mirrors the rewards page: title and Create button, intro, cost notice, reward card, grants. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-8 overflow-hidden">
        <SkTopBar titleClassName="w-[22rem] lg:w-[28rem]" actions={["w-[16rem]"]} />
        <Sk className="h-6 w-full max-w-[70rem] rounded-lg" />
        <Sk className="h-[6rem] w-full rounded-[15px]" />
        <div className="flex flex-col gap-6 rounded-[30px] border border-neutral-200 p-[2.5rem]">
          <div className="flex items-start justify-between gap-6">
            <div className="flex flex-col gap-3">
              <Sk className="h-9 w-[24rem] rounded-lg" />
              <Sk className="h-6 w-[32rem] rounded-lg" />
            </div>
            <Sk className="h-[3.5rem] w-[11rem] rounded-[3rem]" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }, (_, i) => (
              <Sk key={i} className="h-[7rem] rounded-2xl" />
            ))}
          </div>
        </div>
        <SkTable rows={4} cols={4} />
      </div>
    </OrganizerLayout>
  );
}
