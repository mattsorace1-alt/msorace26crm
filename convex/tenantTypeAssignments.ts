// Per-tenant Type/Subtype overrides, editable from Manage Lists -> Tenants
// (see lib/tenantTypes.ts for the built-in seed these merge over, and how
// the merged map feeds the Type/Subtype filters on Buyer Needs/Properties).
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { DEFAULT_TENANT_TYPES, TenantTypeMap } from "../lib/tenantTypes";

export const getMap = query({
  args: {},
  handler: async (ctx): Promise<TenantTypeMap> => {
    const rows = await ctx.db.query("tenantTypeAssignments").collect();
    const map: TenantTypeMap = { ...DEFAULT_TENANT_TYPES };
    for (const row of rows) {
      map[row.tenant.trim().toLowerCase()] = { type: row.type ?? "", subtype: row.subtype ?? "" };
    }
    return map;
  },
});

// Always takes the full {type, subtype} pair (not a partial patch) — the
// Manage Lists UI always has both current values in hand when committing
// an edit to either one, so there's no ambiguity about what the other
// field should become.
export const setTenantType = mutation({
  args: { tenant: v.string(), type: v.optional(v.string()), subtype: v.optional(v.string()) },
  handler: async (ctx, { tenant, type, subtype }) => {
    const key = tenant.trim();
    if (!key) return;
    const existing = await ctx.db
      .query("tenantTypeAssignments")
      .withIndex("by_tenant", (q) => q.eq("tenant", key))
      .unique();
    if (existing) await ctx.db.patch(existing._id, { type, subtype });
    else await ctx.db.insert("tenantTypeAssignments", { tenant: key, type, subtype });
  },
});
