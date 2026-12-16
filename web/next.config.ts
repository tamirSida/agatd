import type { NextConfig } from "next";

// End-to-end tests run the real app against in-memory stand-ins for Firebase, in a separate build folder.
const e2e = process.env.E2E === "1" && !process.env.VERCEL;

const config: NextConfig = {
  ...(e2e && { distDir: ".next-e2e" }),
  poweredByHeader: false,
  turbopack: {
    root: import.meta.dirname,
    ...(e2e && { resolveAlias: { "firebase/firestore": "./e2e/fake/firestore.ts", "firebase/auth": "./e2e/fake/auth.ts" } }),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      { source: "/products/(.*)", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
    ];
  },
};
export default config;
