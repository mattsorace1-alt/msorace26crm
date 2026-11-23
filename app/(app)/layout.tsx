"use client";

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import ConvexClientProvider from "../ConvexClientProvider";
import Sidebar from "@/components/Sidebar";
import { hexToHue, hslToHex, hexToRgbString } from "@/lib/color";

// Re-themes the whole app toward the active workspace's color, not just
// the sidebar — every button, link, stat number, focus ring, and table
// row hover accent reads --accent/--accent-ring/--accent-rgb, so
// overriding them once here (instead of in Sidebar, which only reaches
// its own subtree) recolors all of it at once. Pulls only the hue out
// of the workspace color and re-renders it at fixed, already-readable
// saturation/lightness for each role, rather than painting raw
// full-brightness accent everywhere.
function ThemedShell({ children }: { children: React.ReactNode }) {
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("netLeaseCrm:theme");
    if (stored === "dark" || stored === "light") setIsDark(stored === "dark");
    else setIsDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);

  const style: React.CSSProperties & Record<string, string> = {};
  if (activeWorkspace) {
    const hue = hexToHue(activeWorkspace.color);
    // Fill color behind white button text — dark enough to stay
    // readable regardless of page theme, same role as the default
    // fixed --accent.
    const fill = hslToHex(hue, 55, 27);
    style["--accent"] = fill;
    style["--accent-rgb"] = hexToRgbString(fill);
    // Text/border role — needs to read against --panel, which flips
    // from near-white to near-black between themes, so its lightness
    // has to flip too (unlike the fill above, which doesn't depend on
    // page theme since it supplies its own background).
    style["--accent-ring"] = hslToHex(hue, isDark ? 65 : 42, isDark ? 72 : 34);
  }

  return (
    <div className="flex h-screen" style={style}>
      <Sidebar />
      <main className="flex-1 p-8 overflow-y-auto overflow-x-hidden min-h-0">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConvexClientProvider>
      <ThemedShell>{children}</ThemedShell>
    </ConvexClientProvider>
  );
}
