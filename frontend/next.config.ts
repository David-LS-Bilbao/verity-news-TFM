import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config"; // Sprint 15: Sentry integration

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  // Allow Firebase Auth popups (Google Sign-In) without COOP warnings
  async headers() {
    return [
      {
        source: '/api/internal/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
    ];
  },
};

// 🔍 Sprint 15: Wrap config with Sentry for error tracking and performance monitoring
export default withSentryConfig(nextConfig, {
  telemetry: false,
  // Sentry org (set in .env or leave empty for auto-detection)
  org: process.env.SENTRY_ORG || undefined,

  // Sentry project
  project: process.env.SENTRY_PROJECT || undefined,

  // Auth token for uploading source maps (optional, increases reliability)
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Automatically tree-shake Sentry logger statements to reduce bundle size
  silent: false,

  // Tunnel for CSP compatibility
  tunnelRoute: "/monitoring",

  // Source maps configuration
  sourcemaps: {
    disable: false, // Upload source maps for better error tracking
  },
});
