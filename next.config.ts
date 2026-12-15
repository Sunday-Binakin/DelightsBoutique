import type { NextConfig } from "next";
import path from "path";

// Server-side only (never exposed to the browser) — the real backend host that /api/*
// gets proxied to. Set this in production so the browser only ever talks to this site's
// own domain: the session cookie from /api/auth/verify-otp then lands as first-party
// instead of a cross-site cookie, which Safari and an increasing share of Chrome block
// outright. Leave unset locally — NEXT_PUBLIC_API_URL already points straight at the
// dev backend there, so no proxy is needed.
const backendApiUrl = process.env.BACKEND_API_URL?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  async rewrites() {
    if (!backendApiUrl) return [];
    return [{ source: "/api/:path*", destination: `${backendApiUrl}/api/:path*` }];
  },
  // The backend sends no Cache-Control header of its own, so this rewrite's responses
  // have no explicit freshness signal — Vercel's edge network and the browser are each
  // otherwise free to apply their own default heuristics to a proxied GET, which is
  // exactly how an admin's edit/delete can go live on the real DB immediately and still
  // appear stale through this domain. /api/* is always live, mutable data; it must never
  // be cached by any layer between the browser and the backend. This doesn't touch page
  // (HTML) caching/ISR for the storefront — only the data-fetching channel itself.
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
