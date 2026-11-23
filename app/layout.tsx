import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Net Lease CRM",
  description: "CRE brokerage CRM for net lease and sale-leaseback deals",
};

// Deliberately minimal — the (app) route group's own layout adds the
// Sidebar and Convex provider for gated pages. /login must NOT get those:
// Sidebar fires live Convex queries (task counts, recently viewed, contact
// groups) that would leak real data to anyone hitting the URL before
// they've entered the password (see proxy.ts).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        {/* Sets data-theme before hydration so an explicit saved choice
            applies on first paint instead of flashing light, then dark, a
            beat later. No stored choice at all just leaves this alone —
            @media (prefers-color-scheme) in globals.css handles that case
            on its own, no JS needed. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {`try {
            var t = localStorage.getItem("netLeaseCrm:theme");
            if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
          } catch (e) {}`}
        </Script>
      </head>
      <body className="bg-[var(--bg)] text-[var(--text)] antialiased">{children}</body>
    </html>
  );
}
