import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import { Sk, SkBack, SkTopBar } from "@/components/shared/Skeleton";

/** Mirrors the category picker: Back, title + search, the grid of cards. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-8 overflow-hidden">
        <div className="flex flex-col gap-8">
          <SkBack />
          <SkTopBar titleClassName="w-[22rem] lg:w-[30rem]" actions={["w-[24.3rem]"]} />
        </div>
        <ul className="list py-2 px-2">
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i}>
              <Sk className="h-[16.5rem] lg:h-[28rem] rounded-2xl" />
            </li>
          ))}
        </ul>
      </div>
    </OrganizerLayout>
  );
}
