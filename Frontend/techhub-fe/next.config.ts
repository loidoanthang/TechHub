import type { NextConfig } from "next";

function getOrigin(url: string | undefined, fallback: string): string {
  try {
    return new URL(url || fallback).origin;
  } catch {
    return fallback;
  }
}

function buildContentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV === "development";
  const apiOrigin = getOrigin(process.env.NEXT_PUBLIC_API_URL, "http://localhost:8081");
  const wsFallback = apiOrigin.replace(/^http/, "ws");
  const wsOrigin = getOrigin(process.env.NEXT_PUBLIC_WS_URL, wsFallback);

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://accounts.google.com https://apis.google.com`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com",
    `img-src 'self' data: blob: ${apiOrigin} https://images.unsplash.com https://lh3.googleusercontent.com https://pub-40c21cebd3a0459bb8ce9747748cb8aa.r2.dev https://*.r2.dev`,
    `media-src 'self' blob: https://pub-40c21cebd3a0459bb8ce9747748cb8aa.r2.dev https://*.r2.dev`,
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src 'self' ${apiOrigin} ${wsOrigin} ws: wss: https://accounts.google.com https://www.googleapis.com https://*.r2.dev https://*.r2.cloudflarestorage.com`,
    "frame-src 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];

  return directives.join("; ");
}

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "pub-40c21cebd3a0459bb8ce9747748cb8aa.r2.dev",
      },
      {
        protocol: "https",
        hostname: "*.r2.dev",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-origin",
          },
          {
            key: "Content-Security-Policy",
            value: buildContentSecurityPolicy(),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
