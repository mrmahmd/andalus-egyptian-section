import type { Metadata } from "next";
import "./globals.css";
import LanguageSwitcher from "./language-switcher";
import MobileNavigation from "./mobile-navigation";
import { isParentDemo } from "../lib/parent-demo";

export const metadata: Metadata = {
  title: "Weekly Study Plan | AlAndalus Private Schools",
  description: "Weekly lessons, homework, and teacher notes for AlAndalus Private Schools — Egyptian Section.",
  ...(isParentDemo && { robots: { index: false, follow: false } }),
};

const supabaseOrigin = (() => {
  try { return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : ""; }
  catch { return ""; }
})();

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {supabaseOrigin && <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@400;500;600;700;800&family=Cairo:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body><LanguageSwitcher>{children}<MobileNavigation /></LanguageSwitcher></body>
    </html>
  );
}
