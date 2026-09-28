"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

// Rule 11: following a cross-reference link into another record's detail
// view shows a "← Back" control that returns to the previous record (not
// just closes everything). Every link built with `withBack()` carries the
// current location forward as `?back=`.
export function withBack(href: string, currentPathWithQuery: string, label?: string) {
  const params = new URLSearchParams();
  params.set("back", currentPathWithQuery);
  if (label) params.set("backLabel", label);
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}${params.toString()}`;
}

export default function BackLink() {
  const params = useSearchParams();
  const back = params.get("back");
  const label = params.get("backLabel");
  if (!back) return null;
  return (
    <Link href={back} className="detail-back-btn">
      <ArrowLeft size={14} /> Back{label ? ` to ${label}` : ""}
    </Link>
  );
}
