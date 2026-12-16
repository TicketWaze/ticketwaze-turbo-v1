import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { Sk, SkBack, SkField } from "@/components/shared/Skeleton";

/** Mirrors Profile: Back, title and Edit, the photo, then the column of fields. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-12 pb-16 flex-1 min-h-0 overflow-hidden">
        <div className="flex flex-col gap-8 shrink-0">
          <SkBack />
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <Sk className="h-12 w-[20rem] rounded-xl" />
            <Sk className="h-[4.8rem] w-[11rem] rounded-[3rem]" />
          </div>
        </div>
        <div className="w-full max-w-[54rem] mx-auto flex flex-col gap-6">
          <div className="flex items-center gap-6">
            <Sk className="size-[10rem] rounded-full" />
            <Sk className="h-[4.8rem] w-[14rem] rounded-[3rem]" />
          </div>
          <Sk className="h-7 w-[16rem] rounded-lg" />
          <SkField />
          <SkField />
          <SkField />
          <SkField />
        </div>
      </div>
    </OrganizerLayout>
  );
}
