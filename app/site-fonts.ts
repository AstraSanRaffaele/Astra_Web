import { Cormorant_Garamond, DM_Sans } from "next/font/google";

const sans = DM_Sans({ subsets: ["latin"], axes: ["opsz"], display: "swap" });
const serif = Cormorant_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

export const siteFonts = `
  :root {
    --astra-sans: ${sans.style.fontFamily};
    --astra-serif: ${serif.style.fontFamily};
  }
`;
