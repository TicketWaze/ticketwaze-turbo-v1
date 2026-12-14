import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { Sk, SkTopBar } from "@/components/shared/Skeleton";

/** Mirrors the form builder: title and Add button, intro line, question cards. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-8 overflow-hidden">
        <SkTopBar titleClassName="w-[22rem] lg:w-[28rem]" actions={["w-[16rem]"]} />
        <Sk className="h-6 w-full max-w-[60rem] rounded-lg" />
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="p-6 rounded-[15px] flex flex-col gap-4 border border-neutral-100"
          >
            <Sk className="h-6 w-[60%] rounded-lg" />
            <Sk className="h-5 w-[14rem] rounded-lg" />
            {i % 2 === 1 && (
              <div className="flex gap-2">
                <Sk className="h-8 w-[8rem] rounded-full" />
                <Sk className="h-8 w-[10rem] rounded-full" />
                <Sk className="h-8 w-[7rem] rounded-full" />
              </div>
            )}
          </div>
        ))}
      </div>
    </OrganizerLayout>
  );
}
