import type { Metadata } from "next";
import "./globals.css";
import ConvexClientProvider from "./ConvexClientProvider";
import Sidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "Net Lease CRM",
  description: "CRE brokerage CRM for net lease and sale-leaseback deals",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#EEF1F4] text-[#0F2135] antialiased">
        <ConvexClientProvider>
          <div className="flex h-screen">
            <Sidebar />
            <main className="flex-1 p-8 overflow-y-auto overflow-x-hidden min-h-0">{children}</main>
          </div>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
