import AttendeeLayout from "@/components/Layouts/AttendeeLayout";
import PurchaseSuccess from "@/components/PurchaseSuccess";

/**
 * Where a payment lands when every seat in it was for someone else (MonCash
 * return sends the buyer here). They hold no ticket for the event, so the
 * Upcoming page has nothing to show them — this screen stays put instead.
 */
export default function GiftPurchaseSuccess() {
  return (
    <AttendeeLayout className="items-center justify-center" title="">
      <PurchaseSuccess kind="gift" />
    </AttendeeLayout>
  );
}
