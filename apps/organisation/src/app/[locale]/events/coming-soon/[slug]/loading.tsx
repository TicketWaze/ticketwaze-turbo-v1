import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import {
  Sk,
  SkBack,
  SkStatRow,
  SkTable,
  SkTopBar,
} from "@/components/shared/Skeleton";

/** Mirrors a teaser page: title and actions, three numbers, the reservations list. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-12 overflow-hidden">
        <SkBack />
        <SkTopBar actions={["w-[12rem]", "w-[4.5rem]"]} />
        <SkStatRow count={3} />
        <div className="flex items-center justify-between gap-6">
          <Sk className="h-6 w-[18rem] rounded-lg" />
          <Sk className="hidden lg:block h-[3.5rem] w-[24.3rem] rounded-[3rem]" />
        </div>
        <SkTable rows={7} cols={5} />
      </div>
    </OrganizerLayout>
  );
}
