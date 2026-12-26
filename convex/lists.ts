// Manage Lists (BUILD_SPEC §0 rule 9). Effective options for the four
// user-editable master lists = seed defaults ∪ values in use on real
// records ∪ extra, minus deleted.
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  DEFAULT_TAGS,
  DEFAULT_TENANTS,
  PROPERTY_TYPES,
  PROPERTY_SUBTYPES,
  ACCOUNT_CONTACT_TYPES,
} from "../lib/constants";

export type ListName = "tags" | "tenants" | "propertyTypes" | "subtypes" | "types";
const LIST_NAMES: ListName[] = ["tags", "tenants", "propertyTypes", "subtypes", "types"];

function seedFor(name: ListName): string[] {
  switch (name) {
    case "tags":
      return DEFAULT_TAGS;
    case "tenants":
      return DEFAULT_TENANTS;
    case "propertyTypes":
      return PROPERTY_TYPES;
    case "subtypes":
      return PROPERTY_SUBTYPES;
    case "types":
      return ACCOUNT_CONTACT_TYPES;
  }
}

async function inUseFor(ctx: { db: any }, name: ListName): Promise<string[]> {
  if (name === "tags") {
    const contacts = await ctx.db.query("contacts").collect();
    const set = new Set<string>();
    for (const c of contacts) for (const t of c.tags ?? []) set.add(t);
    return Array.from(set);
  }
  if (name === "types") {
    // Type is shared/synced between a contact and its linked account (rule
    // 8), but the contact side is authoritative, so scanning contacts alone
    // captures every value actually in use.
    const contacts = await ctx.db.query("contacts").collect();
    const set = new Set<string>();
    for (const c of contacts) if (c.type) set.add(c.type);
    return Array.from(set);
  }
  const deals = await ctx.db.query("deals").collect();
  const field = name === "tenants" ? "tenant" : name === "propertyTypes" ? "propertyType" : "subtype";
  const set = new Set<string>();
  for (const d of deals) if (d[field]) set.add(d[field]);
  // A tenant is also "in use" when some developer contact is building for
  // it (contacts.developerTenants), not just when it's an actual
  // property's tenant on a deal — missing this made the Tenants list show
  // stale/incorrect "not used on any records" impact for tenants that were
  // very much tied to a developer's buyer need.
  if (name === "tenants") {
    const contacts = await ctx.db.query("contacts").collect();
    for (const c of contacts) for (const t of c.developerTenants ?? []) set.add(t);
  }
  // A Type/Subtype typed fresh into a tenant's Manage Lists -> Tenants
  // assignment (not yet used on any actual deal) should still register as
  // a real option in the Property Types/Subtypes lists right away.
  if (name === "propertyTypes" || name === "subtypes") {
    const assignments = await ctx.db.query("tenantTypeAssignments").collect();
    const field = name === "propertyTypes" ? "type" : "subtype";
    for (const a of assignments) if (a[field]) set.add(a[field]!);
  }
  return Array.from(set);
}

async function getRow(ctx: { db: any }, name: ListName) {
  return await ctx.db
    .query("lists")
    .withIndex("by_name", (q: any) => q.eq("name", name))
    .unique();
}

export const getMasterLists = query({
  args: {},
  handler: async (ctx) => {
    const result: Record<ListName, string[]> = { tags: [], tenants: [], propertyTypes: [], subtypes: [], types: [] };
    for (const name of LIST_NAMES) {
      const row = await getRow(ctx, name);
      const extra: string[] = row?.extra ?? [];
      const deleted = new Set<string>(row?.deleted ?? []);
      const inUse = await inUseFor(ctx, name);
      const union = new Set<string>([...seedFor(name), ...inUse, ...extra]);
      for (const d of deleted) union.delete(d);
      result[name] = Array.from(union).sort();
    }
    return result;
  },
});

export const addListValue = mutation({
  args: { name: v.string(), value: v.string() },
  handler: async (ctx, { name, value }) => {
    const listName = name as ListName;
    const row = await getRow(ctx, listName);
    const v2 = value.trim();
    if (!v2) return;
    if (row) {
      const extra = Array.from(new Set([...(row.extra ?? []), v2]));
      const deleted = (row.deleted ?? []).filter((d: string) => d !== v2);
      await ctx.db.patch(row._id, { extra, deleted });
    } else {
      await ctx.db.insert("lists", { name: listName, extra: [v2], deleted: [] });
    }
  },
});

// Returns how many records currently use this value, so the UI can show a
// confirm dialog stating the impact before deleting.
export const listValueImpact = query({
  args: { name: v.string(), value: v.string() },
  handler: async (ctx, { name, value }) => {
    const listName = name as ListName;
    if (listName === "tags") {
      const contacts = await ctx.db.query("contacts").collect();
      return contacts.filter((c) => (c.tags ?? []).includes(value)).length;
    }
    if (listName === "types") {
      const contacts = await ctx.db.query("contacts").collect();
      return contacts.filter((c) => c.type === value).length;
    }
    const field = listName === "tenants" ? "tenant" : listName === "propertyTypes" ? "propertyType" : "subtype";
    const deals = await ctx.db.query("deals").collect();
    let count = deals.filter((d: any) => d[field] === value).length;
    // Tenants are also tied to a developer contact via developerTenants
    // ("Tenants This Developer Builds For") — a tenant can show 0 deals
    // but still be fully in use there, so it has to count too.
    if (listName === "tenants") {
      const contacts = await ctx.db.query("contacts").collect();
      count += contacts.filter((c) => (c.developerTenants ?? []).includes(value)).length;
      // A workspace's tenantMatch is a free-text search phrase (lib/
      // workspaceMatch.ts), not a structured reference, so it's counted
      // here (for the delete-confirmation warning) but deliberately left
      // out of inUseFor (which drives actual dropdown option visibility —
      // a stray substring hit in unrelated free text shouldn't make a word
      // selectable as a tenant) and out of the rename/delete cascades
      // below (mangling a free-text phrase automatically would do more
      // harm than leaving it as-is).
      const workspaces = await ctx.db.query("workspaces").collect();
      count += workspaces.filter((w) => (w.tenantMatch ?? "").toLowerCase().includes(value.toLowerCase())).length;
      const assignment = await ctx.db
        .query("tenantTypeAssignments")
        .withIndex("by_tenant", (q) => q.eq("tenant", value))
        .unique();
      if (assignment) count += 1;
    }
    if (listName === "propertyTypes" || listName === "subtypes") {
      const assignField = listName === "propertyTypes" ? "type" : "subtype";
      const assignments = await ctx.db.query("tenantTypeAssignments").collect();
      count += assignments.filter((a) => a[assignField] === value).length;
    }
    return count;
  },
});

// Renames a list value everywhere it's used — the master list entry and
// every record currently set to the old value, so an in-use value never
// has to be deleted-and-recreated (which would silently clear it off
// every record) just to fix a typo or reword it.
export const renameListValue = mutation({
  args: { name: v.string(), oldValue: v.string(), newValue: v.string() },
  handler: async (ctx, { name, oldValue, newValue }) => {
    const listName = name as ListName;
    const next = newValue.trim();
    if (!next || next === oldValue) return;

    const row = await getRow(ctx, listName);
    // Same bookkeeping as delete (suppress the old value from the seed ∪
    // in-use ∪ extra union) plus the add-value bookkeeping for the new one
    // (so it shows up even if nothing ends up using it), run together.
    const extra = Array.from(new Set([...(row?.extra ?? []).filter((v2: string) => v2 !== oldValue), next]));
    const deleted = Array.from(new Set([...(row?.deleted ?? []).filter((d: string) => d !== next), oldValue]));
    if (row) await ctx.db.patch(row._id, { extra, deleted });
    else await ctx.db.insert("lists", { name: listName, extra: [next], deleted: [oldValue] });

    // Cascade: point every record currently using the old value at the new
    // one instead — mirrors deleteListValue's per-list-type field mapping.
    if (listName === "tags") {
      const contacts = await ctx.db.query("contacts").collect();
      for (const c of contacts) {
        if ((c.tags ?? []).includes(oldValue)) {
          const tags = Array.from(new Set(c.tags!.map((t: string) => (t === oldValue ? next : t))));
          await ctx.db.patch(c._id, { tags });
        }
      }
    } else if (listName === "types") {
      const contacts = await ctx.db.query("contacts").collect();
      for (const c of contacts) {
        if (c.type === oldValue) await ctx.db.patch(c._id, { type: next });
      }
      const accounts = await ctx.db.query("accounts").collect();
      for (const a of accounts) {
        if (a.type === oldValue) await ctx.db.patch(a._id, { type: next });
      }
    } else {
      const field = listName === "tenants" ? "tenant" : listName === "propertyTypes" ? "propertyType" : "subtype";
      const deals = await ctx.db.query("deals").collect();
      for (const d of deals) {
        if ((d as any)[field] === oldValue) {
          await ctx.db.patch(d._id, { [field]: next });
        }
      }
      if (listName === "tenants") {
        const contacts = await ctx.db.query("contacts").collect();
        for (const c of contacts) {
          if ((c.developerTenants ?? []).includes(oldValue)) {
            const developerTenants = Array.from(
              new Set(c.developerTenants!.map((t: string) => (t === oldValue ? next : t)))
            );
            await ctx.db.patch(c._id, { developerTenants });
          }
        }
        // The Type/Subtype assignment is keyed by the tenant's own name
        // (convex/tenantTypeAssignments.ts), so a rename has to follow it
        // or the assignment silently orphans under the old name.
        const oldAssignment = await ctx.db
          .query("tenantTypeAssignments")
          .withIndex("by_tenant", (q) => q.eq("tenant", oldValue))
          .unique();
        if (oldAssignment) {
          const nextAssignment = await ctx.db
            .query("tenantTypeAssignments")
            .withIndex("by_tenant", (q) => q.eq("tenant", next))
            .unique();
          // Renaming onto an existing tenant is a merge (same as the
          // Modal's "saving will merge the two" warning) — the surviving
          // row's own assignment wins, so just drop the old one rather
          // than risk two rows keyed to the same tenant name.
          if (nextAssignment) await ctx.db.delete(oldAssignment._id);
          else await ctx.db.patch(oldAssignment._id, { tenant: next });
        }
      } else if (listName === "propertyTypes" || listName === "subtypes") {
        const assignField = listName === "propertyTypes" ? "type" : "subtype";
        const assignments = await ctx.db.query("tenantTypeAssignments").collect();
        for (const a of assignments) {
          if (a[assignField] === oldValue) await ctx.db.patch(a._id, { [assignField]: next });
        }
      }
    }
  },
});

export const deleteListValue = mutation({
  args: { name: v.string(), value: v.string() },
  handler: async (ctx, { name, value }) => {
    const listName = name as ListName;
    const row = await getRow(ctx, listName);
    const extra = (row?.extra ?? []).filter((v2: string) => v2 !== value);
    const deleted = Array.from(new Set([...(row?.deleted ?? []), value]));
    if (row) await ctx.db.patch(row._id, { extra, deleted });
    else await ctx.db.insert("lists", { name: listName, extra: [], deleted });

    // Cascade: clear the value off every record currently using it.
    if (listName === "tags") {
      const contacts = await ctx.db.query("contacts").collect();
      for (const c of contacts) {
        if ((c.tags ?? []).includes(value)) {
          await ctx.db.patch(c._id, { tags: c.tags!.filter((t: string) => t !== value) });
        }
      }
    } else if (listName === "types") {
      // Type is shared/synced between a contact and its account (rule 8) —
      // clear it on both sides.
      const contacts = await ctx.db.query("contacts").collect();
      for (const c of contacts) {
        if (c.type === value) await ctx.db.patch(c._id, { type: undefined });
      }
      const accounts = await ctx.db.query("accounts").collect();
      for (const a of accounts) {
        if (a.type === value) await ctx.db.patch(a._id, { type: undefined });
      }
    } else {
      const field = listName === "tenants" ? "tenant" : listName === "propertyTypes" ? "propertyType" : "subtype";
      const deals = await ctx.db.query("deals").collect();
      for (const d of deals) {
        if ((d as any)[field] === value) {
          await ctx.db.patch(d._id, { [field]: undefined });
        }
      }
      if (listName === "tenants") {
        const contacts = await ctx.db.query("contacts").collect();
        for (const c of contacts) {
          if ((c.developerTenants ?? []).includes(value)) {
            await ctx.db.patch(c._id, { developerTenants: c.developerTenants!.filter((t: string) => t !== value) });
          }
        }
        // The tenant is gone entirely — its Type/Subtype assignment has
        // nothing left to describe, so drop it rather than leave an
        // orphaned row keyed to a tenant name that no longer exists.
        const assignment = await ctx.db
          .query("tenantTypeAssignments")
          .withIndex("by_tenant", (q) => q.eq("tenant", value))
          .unique();
        if (assignment) await ctx.db.delete(assignment._id);
      } else if (listName === "propertyTypes" || listName === "subtypes") {
        const assignField = listName === "propertyTypes" ? "type" : "subtype";
        const assignments = await ctx.db.query("tenantTypeAssignments").collect();
        for (const a of assignments) {
          if (a[assignField] === value) await ctx.db.patch(a._id, { [assignField]: undefined });
        }
      }
    }
  },
});
