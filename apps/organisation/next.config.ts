import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import {
  securityHeaders,
  mergeCsp,
  CSP_SOURCES,
  connectForApi,
} from "@ticketwaze/security-headers";

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
const cdn = process.env.NEXT_PUBLIC_CLOUDFRONT_HOSTNAME;

// Report-only: violations are logged to the API, never blocked. Tune, then enforce.
const csp = mergeCsp(
  CSP_SOURCES.stripe,
  CSP_SOURCES.googleAuth,
  CSP_SOURCES.googleMaps,
  CSP_SOURCES.googleAnalytics,
  CSP_SOURCES.posthog,
  {
    imgSrc: cdn ? [`https://${cdn}`] : [],
    connectSrc: connectForApi(apiUrl),
    reportUri: apiUrl ? `${apiUrl}/csp-report` : undefined,
    reportOnly: true,
  },
);

const nextConfig: NextConfig = {
  reactCompiler: true,
  // PostHog's addresses end with a slash (see tw-relay): no detour for them.
  // Every other one still loses it, as Next does by itself.
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      {
        source: "/:path((?!tw-relay/).+)/",
        destination: "/:path",
        permanent: true,
      },
    ];
  },
  experimental: {
    // Create forms post images through server actions, whose default body limit
    // is 1MB — less than a single phone photo. Images are downscaled in the
    // browser first (see lib/compressImage.ts), so this ceiling is headroom for
    // a handful of photos rather than an invitation to send raw files.
    // Keep in step with the API's multipart limit in config/bodyparser.ts.
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({ csp, allow: ["camera"], noindex: true }),
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: String(process.env.NEXT_PUBLIC_CLOUDFRONT_HOSTNAME!),
      },
      {
        protocol: "https",
        hostname: "maps.googleapis.com",
      },
    ],
  },
};

const withNextIntl = createNextIntlPlugin();
export default withNextIntl(nextConfig);
