"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { usePathname, useSearchParams } from "next/navigation";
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
  const mainRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const searchParamsString = useSearchParams().toString();

  // <main> is a single persistent element shared across every route in
  // this layout group — it never unmounts on navigation, so its scrollTop
  // just carries over unchanged from whatever page you were on before
  // (Next's built-in scroll-to-top-on-navigate only targets native window
  // scrolling, which this app doesn't use). Without this, scrolling deep
  // into one page and then navigating anywhere else lands you wherever
  // that leftover scrollTop happens to clip the new, differently-sized
  // content — in practice, often near its very bottom.
  //
  // Re-syncs on EVERY navigation, including search-param-only ones (a
  // Properties/Listings-style ?edit=/back= popup never changes the
  // pathname) — Next's own navigation handling nudges <main>'s scrollTop
  // on those too, which otherwise left the dimmed background behind an
  // opening popup showing the wrong part of the list for a moment. The
  // sessionStorage key itself stays pathname-only (not search params) so
  // every ?edit= variant of a page still shares the same remembered
  // position, restored fresh each time this fires.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const storageKey = `scrollPos:page:${pathname}`;
    try {
      const saved = sessionStorage.getItem(storageKey);
      el.scrollTop = saved ? Number(saved) : 0;
    } catch {
      el.scrollTop = 0;
    }
    const persist = () => {
      try {
        sessionStorage.setItem(storageKey, String(el.scrollTop));
      } catch {}
    };
    el.addEventListener("scroll", persist, { passive: true });
    // Deliberately NOT also persisting in this cleanup (unlike
    // useScrollRestoration's popup-content fix) — Next's own navigation
    // handling scrolls <main> to an unrelated, large value of its own
    // right as a route change begins (observed directly: moving to a
    // contact's detail view changed this page's saved position from a
    // genuine 1500 to a bogus ~25700, well before this effect's own
    // cleanup runs). Persisting there would capture that corrupted value
    // instead of the real one the live listener above already saved.
    return () => el.removeEventListener("scroll", persist);
  }, [pathname, searchParamsString]);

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
    const props = ["--accent", "--accent-rgb", "--accent-ring", "--bg", "--panel-2", "--border", "--border-soft"];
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
    // The default palette pairs a warm bg (hue ~40) with a teal accent
    // (hue ~175) — a ~135° split that makes buttons/links pop against
    // the canvas. Tinting bg/panel-2/border at the SAME hue as the
    // accent (as an earlier version of this did) collapses that
    // separation and accents disappear into the background. Using the
    // complementary hue (+180°) for surfaces instead keeps that same
    // "canvas vs. action color" contrast for any workspace color, while
    // --panel is left untouched (always near-white/near-black) so body
    // text always sits on a fully neutral card regardless of theme.
    const surfaceHue = (hue + 180) % 360;
    if (isDark) {
      root.style.setProperty("--bg", hslToHex(surfaceHue, 25, 7));
      root.style.setProperty("--panel-2", hslToHex(surfaceHue, 22, 15));
      root.style.setProperty("--border", hslToHex(surfaceHue, 27, 22));
      root.style.setProperty("--border-soft", hslToHex(surfaceHue, 27, 17));
    } else {
      root.style.setProperty("--bg", hslToHex(surfaceHue, 48, 92));
      root.style.setProperty("--panel-2", hslToHex(surfaceHue, 48, 88));
      root.style.setProperty("--border", hslToHex(surfaceHue, 36, 75));
      root.style.setProperty("--border-soft", hslToHex(surfaceHue, 45, 83));
    }
    return () => { for (const p of props) root.style.removeProperty(p); };
  }, [activeWorkspace, isDark]);

  return (
    <div className="flex h-screen">
      <Sidebar />
      <main ref={mainRef} className="flex-1 p-8 overflow-y-auto overflow-x-hidden min-h-0">{children}</main>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConvexClientProvider>
      {/* ThemedShell reads useSearchParams() (for the <main> scroll fix) —
          Next.js requires a Suspense boundary around that for pages it can
          still statically prerender, or the production build fails outright. */}
      <Suspense fallback={null}>
        <ThemedShell>{children}</ThemedShell>
      </Suspense>
    </ConvexClientProvider>
  );
}
