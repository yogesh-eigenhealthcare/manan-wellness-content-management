import type { NextConfig } from "next";

const firebaseProjectId =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "manan-content-management";
const firebaseHostingOrigin = `https://${firebaseProjectId}.firebaseapp.com`;

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // The Docs API reads markdown from src/contents at request time, so ship
  // those files with the serverless functions on Vercel.
  outputFileTracingIncludes: {
    "/api/docs": ["./src/contents/**/*"],
    "/api/docs/[...slug]": ["./src/contents/**/*"],
  },
  async rewrites() {
    // Serve Firebase's OAuth helper on the app origin so redirect sign-in can
    // recover its session in browsers that block third-party storage.
    return [
      {
        source: "/__/auth/:path*",
        destination: `${firebaseHostingOrigin}/__/auth/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
