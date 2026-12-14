import OrganizerLayout from "@/components/Layouts/OrganizerLayout";
import {
  SkCreateFooter,
  SkCreateHeader,
  SkField,
  SkSection,
} from "@/components/shared/Skeleton";

/** Mirrors the create wizard: header and stepper, then the Basic Details cards. */
export default function Loading() {
  return (
    <OrganizerLayout title="" className="h-full w-full flex flex-col overflow-hidden">
      <div className="flex flex-col gap-10 h-full">
        <SkCreateHeader />
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-12">
          <SkSection>
            <SkField />
          </SkSection>
          <SkSection>
            <SkField />
            <SkField tall />
          </SkSection>
          <SkSection>
            <SkField />
            <SkField />
            <div className="flex gap-6">
              <SkField />
              <SkField />
            </div>
          </SkSection>
        </div>
        <SkCreateFooter />
      </div>
    </OrganizerLayout>
  );
}
