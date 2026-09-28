import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export type ListName = "tags" | "tenants" | "propertyTypes" | "subtypes" | "types";

export function useMasterList(name: ListName, seedFallback: string[]): string[] {
  const lists = useQuery(api.lists.getMasterLists);
  return lists?.[name] ?? seedFallback;
}
