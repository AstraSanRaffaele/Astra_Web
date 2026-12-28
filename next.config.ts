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
    // Test feed only. Vercel can consume HTTP validators before the route
    // runs. Pass only their presence, never their values, to the fixture.
    const trialChecks = ["if-none-match", "if-modified-since"].map(key => ({
      source: "/api/prova-calendario.ics",
      has: [{ type: "header" as const, key, value: ".+" }],
      destination: "/api/prova-calendario.ics?astraTrialCheck=1",
    }));
    return {
      beforeFiles: process.env.MAINTENANCE_MODE === "true" ? [{
        source: "/:path((?!api(?:/|$)|_next(?:/|$)|images(?:/|$)|icons(?:/|$)|maintenance(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)",
        destination: "/maintenance",
      }] : trialChecks,
    };
  },
};

export default nextConfig;
