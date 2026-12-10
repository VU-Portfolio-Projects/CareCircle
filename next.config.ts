import type { NextConfig } from "next";

/*
 * Cache Components is off on purpose: every screen is per-person and changes
 * with the time of day (a dose becomes "due", then "missed"), so there is
 * nothing worth prerendering past the welcome page. Pages render per request.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // This folder is the project root (a stray lockfile in the home folder would otherwise be picked up).
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
