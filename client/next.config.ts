import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  async rewrites() {
    const apiProxyTarget = process.env.API_PROXY_TARGET?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";

    if (!apiProxyTarget) {
      return [];
    }

    return [
      {
        source: "/api/auth/:path*",
        destination: `${apiProxyTarget}/api/auth/:path*`,
      },      {
        source: "/api/categories/active",
        destination: `${apiProxyTarget}/api/categories/active`,
      },
    ];
  },
};

export default nextConfig;
