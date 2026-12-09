import type { ReactNode } from "react";

/**
 * ROOT LAYOUT FOR THE LOCALE-LESS OAUTH LANDING PAGES.
 *
 * `google-connected` and `zoom-connected` live outside `[locale]` (see their
 * pages for why), so they are not covered by the root layout in
 * `[locale]/layout.tsx`. Next refuses to build a page that has no root layout,
 * and the check is strict on Next 16. Both pages only redirect into
 * `/[locale]/...`, so the layout stays bare: no providers, fonts or styles.
 */
export default function OAuthLandingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html>
      <body>{children}</body>
    </html>
  );
}
