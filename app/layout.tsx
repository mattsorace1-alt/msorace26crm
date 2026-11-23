import type { Metadata } from "next";
import { Inter } from "next/font/google";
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
      <body className="bg-[#F6F0E4] text-[#241D14] antialiased">{children}</body>
    </html>
  );
}
