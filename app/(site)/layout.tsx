import { siteFonts } from "@/app/site-fonts";
import type { ReactNode } from "react";
import SiteNavigation from "@/components/ui/navbar";
import Footer from "@/components/ui/footer";

export const metadata = {
  title: "ASTRA San Raffaele",
  description: "Community ASTRA San Raffaele: eventi universitari, convenzioni, opportunità e servizi per studenti.",
};

export default function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
    <style>{`
        ${siteFonts}
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: var(--astra-sans), sans-serif; background: #fff; color: var(--astra-ink); overflow-x: hidden; }
      `}</style>
      <SiteNavigation>{children}</SiteNavigation>
      <Footer />
    </>
  );
}