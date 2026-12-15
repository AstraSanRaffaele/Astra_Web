import { siteFonts } from "@/app/site-fonts";
import type { ReactNode } from "react";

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
        body { font-family: var(--astra-sans), sans-serif; background: #F8F7F3; color: #08102A; overflow-x: hidden; }
      `}</style>
      {children}
    </>
  );
}