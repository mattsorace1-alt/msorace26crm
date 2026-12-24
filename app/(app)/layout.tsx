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

  // Written straight onto <html> (not a wrapper div's inline style) because
  // globals.css's `body { background: var(--bg) }` reads --bg from its
  // ancestor chain — a div-scoped override lower in the tree never reaches
  // upward to repaint body's own background, which is exactly how an
  // earlier version of this re-theme silently failed to recolor the page
  // background at all despite correctly recoloring every accent.
  useEffect(() => {
    const root = document.documentElement;
    const props = ["--accent", "--accent-rgb", "--accent-ring", "--bg", "--panel", "--panel-2", "--border", "--border-soft"];
    if (!activeWorkspace) {
      for (const p of props) root.style.removeProperty(p);
      return;
    }
    const hue = hexToHue(activeWorkspace.color);
    // Fill color behind white button text — dark enough to stay
    // readable regardless of page theme, same role as the default
    // fixed --accent.
    const fill = hslToHex(hue, 55, 27);
    root.style.setProperty("--accent", fill);
    root.style.setProperty("--accent-rgb", hexToRgbString(fill));
    // Text/border role — needs to read against --panel, which flips
    // from near-white to near-black between themes, so its lightness
    // has to flip too (unlike the fill above, which doesn't depend on
    // page theme since it supplies its own background).
    root.style.setProperty("--accent-ring", hslToHex(hue, isDark ? 65 : 42, isDark ? 72 : 34));
    // Recolors the page background/panels/borders toward the same hue —
    // each keeps the exact saturation/lightness the neutral beige/dark
    // palette already used for that role (see globals.css), just with the
    // hue swapped in, so contrast and "which surface is which" stay
    // identical to the default theme and only the color shifts.
    if (isDark) {
      root.style.setProperty("--bg", hslToHex(hue, 25, 7));
      root.style.setProperty("--panel", hslToHex(hue, 22, 12));
      root.style.setProperty("--panel-2", hslToHex(hue, 22, 15));
      root.style.setProperty("--border", hslToHex(hue, 27, 22));
      root.style.setProperty("--border-soft", hslToHex(hue, 27, 17));
    } else {
      root.style.setProperty("--bg", hslToHex(hue, 48, 92));
      root.style.setProperty("--panel", hslToHex(hue, 30, 97));
      root.style.setProperty("--panel-2", hslToHex(hue, 48, 88));
      root.style.setProperty("--border", hslToHex(hue, 36, 75));
      root.style.setProperty("--border-soft", hslToHex(hue, 45, 83));
    }
    return () => { for (const p of props) root.style.removeProperty(p); };
  }, [activeWorkspace, isDark]);

  return (
    <div className="flex h-screen">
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
