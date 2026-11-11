import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      ...["/api/:path*", "/admin/:path*", "/profile/:path*", "/dashboard/:path*", "/login", "/signup/:path*", "/forgot-password", "/update-password", "/callback", "/maintenance"].map(source => ({
        source,
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      })),
    ];
  },
  async rewrites() {
    return {
      beforeFiles: process.env.MAINTENANCE_MODE === "true" ? [{
        source: "/:path((?!api(?:/|$)|_next(?:/|$)|images(?:/|$)|icons(?:/|$)|maintenance(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)",
        destination: "/maintenance",
      }] : [],
    };
  },
};

export default nextConfig;
