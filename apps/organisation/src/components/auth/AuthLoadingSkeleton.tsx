import { Sk } from "@/components/shared/Skeleton";

/**
 * What an auth screen looks like while its data (an invitation, the KYC state)
 * loads: the organisation badge, a two-line heading and two full-width pills,
 * in the same centred column as the real screen.
 */
export default function AuthLoadingSkeleton() {
  return (
    <div
      aria-hidden
      className="w-full h-full flex items-center justify-center px-6"
    >
      <div className="w-full max-w-[42rem] flex flex-col items-center gap-16">
        <Sk className="size-[9rem] rounded-full" />
        <div className="w-full flex flex-col items-center gap-4">
          <Sk className="h-10 w-[70%] rounded-xl" />
          <Sk className="h-6 w-[90%] rounded-lg" />
          <Sk className="h-6 w-[60%] rounded-lg" />
        </div>
        <div className="w-full flex flex-col gap-6">
          <Sk className="h-[6rem] w-full rounded-[5rem]" />
          <Sk className="h-[6rem] w-full rounded-[5rem]" />
        </div>
      </div>
    </div>
  );
}
