import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

// Flattens the grouped duplicate-detection result (convex/duplicates.ts)
// into a plain set of record ids, so a list page can just ask "is this row
// one of them" per row instead of re-deriving the group membership itself.
function toIdSet(groups: { items: { _id: string }[] }[] | undefined): Set<string> {
  const ids = new Set<string>();
  for (const g of groups ?? []) for (const item of g.items) ids.add(item._id);
  return ids;
}

export function useDuplicateContactIds(): Set<string> {
  return toIdSet(useQuery(api.duplicates.contactDuplicates));
}

export function useDuplicateAccountIds(): Set<string> {
  return toIdSet(useQuery(api.duplicates.accountDuplicates));
}

export function useDuplicateDealIds(): Set<string> {
  return toIdSet(useQuery(api.duplicates.dealDuplicates));
}
