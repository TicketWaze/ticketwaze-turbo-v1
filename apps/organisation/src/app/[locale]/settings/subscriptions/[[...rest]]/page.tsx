import { redirect } from "next/navigation";

/** Memberships ended: old links and e-mails land on Settings. */
export default function SubscriptionsPage() {
  redirect("/settings");
}
