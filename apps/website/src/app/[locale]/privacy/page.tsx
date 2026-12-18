import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import Footer from "@/components/Footer";
import Hero from "../legals/components/Hero";
import TermsSections from "../legals/components/TermsSections";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });

  return pageMetadata({
    locale,
    path: "/privacy",
    title: t("privacy.title"),
    description: t("privacy.description"),
  });
}

/**
 * The privacy policy on its own address, opened on the policy itself.
 *
 * /legals shows the terms of use first, so a crawler or a reviewer that does
 * not click the second tab never sees the policy. This page is the one to give
 * to Google and the app stores.
 */
export default function PrivacyPage() {
  return (
    <>
      <Hero />
      <TermsSections initialDoc="privacy" />
      <Footer />
    </>
  );
}
