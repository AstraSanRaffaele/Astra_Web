import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/profile", "/dashboard", "/login", "/signup", "/forgot-password", "/update-password", "/callback", "/maintenance"],
    },
    sitemap: "https://www.astrasanraffaele.it/sitemap.xml",
  };
}
