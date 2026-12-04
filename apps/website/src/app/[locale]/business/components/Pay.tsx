"use client";
import { useTranslations } from "next-intl";
import PayPhoto from "@/assets/images/pay-business.jpg";
import PinnedAccordion from "@/components/PinnedAccordion";

/**
 * "Accept payments on your own website or app" (Ticketwaze Pay).
 *
 * The Personal page's orange view (photo on the left, numbered panels opening as
 * the page scrolls), so the two pages read as one family. Three panels, four
 * lines each: how a business accepts payments, how a developer plugs it in, and
 * how and when the money arrives (with the fees, which are explained here and
 * not in the dashboard).
 */
export default function Pay() {
  const t = useTranslations("BusinessPage.pay");
  const panel = (key: string, number: string) => ({
    title: t(`${key}.title`),
    number,
    description: [t(`${key}.1`), t(`${key}.2`), t(`${key}.3`), t(`${key}.4`)],
  });
  return (
    <PinnedAccordion
      title={t("title")}
      image={PayPhoto}
      imageSide="left"
      theme={{
        section: "bg-primary-500",
        collapsedBg: "#af3200",
        collapsedText: "text-primary-50",
        openTitle: "text-primary-500",
        openNumber: "text-primary-900",
        openText: "text-primary-900",
        collapsedHeight: 120,
        columnHeight: 650,
      }}
      panels={[
        panel("first", "01"),
        panel("second", "02"),
        panel("third", "03"),
      ]}
    />
  );
}
