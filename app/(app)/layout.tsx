import ConvexClientProvider from "../ConvexClientProvider";
import Sidebar from "@/components/Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConvexClientProvider>
      <div className="flex h-screen">
        <Sidebar />
        <main className="flex-1 p-8 overflow-y-auto overflow-x-hidden min-h-0">{children}</main>
      </div>
    </ConvexClientProvider>
  );
}
