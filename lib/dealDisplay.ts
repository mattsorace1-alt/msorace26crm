// Properties with no single tenant ("Multi-Tenant" as Concept) have nothing
// meaningful to headline by name — the Property Description carries the
// actual identity instead (e.g. "Shopping center anchored by Publix").
export function dealTitle(d: { tenant?: string | null; property?: string | null }): string {
  return (d.tenant === "Multi-Tenant" ? d.property : d.tenant) || "Untitled";
}
