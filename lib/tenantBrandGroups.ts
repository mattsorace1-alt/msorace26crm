// Some tenants in the master list are tagged with their parent company in
// parentheses — e.g. "Olive Garden (Darden)", "LongHorn Steakhouse
// (Darden)". Selecting one of these in a developer's "Tenants This
// Developer Builds For" field should pull in every other tenant sharing
// that same parent tag, since a developer who builds for one Darden
// concept typically builds for the whole restaurant group.
//
// Only expands on an actual addition (something in `next` that wasn't in
// `prev`) — never on removal, so unchecking one sibling doesn't get it
// silently re-added just because the others are still selected.
export function withBrandGroupExpansion(prev: string[], next: string[], allOptions: string[]): string[] {
  const added = next.filter((v) => !prev.includes(v));
  if (added.length === 0) return next;

  const result = new Set(next);
  for (const item of added) {
    const match = item.match(/\(([^)]+)\)\s*$/);
    if (!match) continue;
    const parent = match[1];
    for (const opt of allOptions) {
      const optMatch = opt.match(/\(([^)]+)\)\s*$/);
      if (optMatch && optMatch[1] === parent) result.add(opt);
    }
  }
  return Array.from(result);
}
