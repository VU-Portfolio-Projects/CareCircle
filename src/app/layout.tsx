import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { currentCtx, largeText } from "@/lib/server/session";
import "./globals.css";

/*
 * Atkinson Hyperlegible was designed by the Braille Institute for readers with
 * low vision: letters that are easy to confuse (I, l and 1; O and 0) are drawn
 * to look different.
 */
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--font-atkinson", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: "CareCircle", template: "%s · CareCircle" },
  description: "Medicines and doctor visits for an elderly parent, shared with the family.",
  applicationName: "CareCircle",
  appleWebApp: { capable: true, title: "CareCircle", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#15121a" },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const me = await currentCtx();
  const large = await largeText(me);
  return (
    <html lang="en-IN" data-text={large ? "large" : "normal"} className={atkinson.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
