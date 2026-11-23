import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("workspaces").collect(),
});

export const create = mutation({
  args: {
    name: v.string(),
    color: v.string(),
    tenantMatch: v.optional(v.string()),
    states: v.optional(v.array(v.string())),
    minCapRate: v.optional(v.number()),
  },
  handler: async (ctx, args) =>
    await ctx.db.insert("workspaces", {
      ...args,
      pinnedContactIds: [],
      pinnedAccountIds: [],
      pinnedDealIds: [],
      pinnedTaskIds: [],
      createdAt: new Date().toISOString(),
    }),
});

export const update = mutation({
  args: {
    id: v.id("workspaces"),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
    tenantMatch: v.optional(v.string()),
    states: v.optional(v.array(v.string())),
    // null (not just omitted) is the sentinel for "clear this" — the
    // Convex client strips explicit `undefined` before it reaches the
    // server, so there's no other way to tell "clear the cap rate" apart
    // from "didn't touch the cap rate" once the field's already set.
    minCapRate: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, { id, ...rest }) => {
    const patch: Record<string, unknown> = { ...rest };
    if ("minCapRate" in patch && patch.minCapRate === null) patch.minCapRate = undefined;
    await ctx.db.patch(id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("workspaces") },
  handler: async (ctx, { id }) => {
    const active = await ctx.db.query("appState").first();
    if (active?.activeWorkspaceId === id) await ctx.db.patch(active._id, { activeWorkspaceId: undefined });
    await ctx.db.delete(id);
  },
});

// Pins are the manual escape hatch — a record that doesn't fit the
// tenant/state rule (a referral partner, a buyer who isn't the deal's
// actual contact) but belongs in this workspace anyway.
export const togglePin = mutation({
  args: {
    id: v.id("workspaces"),
    kind: v.union(v.literal("contact"), v.literal("account"), v.literal("deal"), v.literal("task")),
    recordId: v.string(),
  },
  handler: async (ctx, { id, kind, recordId }) => {
    const ws = await ctx.db.get(id);
    if (!ws) return;
    const field = kind === "contact" ? "pinnedContactIds" : kind === "account" ? "pinnedAccountIds" : kind === "deal" ? "pinnedDealIds" : "pinnedTaskIds";
    const current = (ws[field] as string[] | undefined) ?? [];
    const next = current.includes(recordId) ? current.filter((x) => x !== recordId) : [...current, recordId];
    await ctx.db.patch(id, { [field]: next });
  },
});

// Bulk pin for a multi-select action — adds every record not already
// pinned, and leaves already-pinned ones alone (a set union, not a
// toggle), so running it again over a selection that includes some
// already-pinned records can't accidentally unpin them.
export const pinMany = mutation({
  args: {
    id: v.id("workspaces"),
    kind: v.union(v.literal("contact"), v.literal("account"), v.literal("deal"), v.literal("task")),
    recordIds: v.array(v.string()),
  },
  handler: async (ctx, { id, kind, recordIds }) => {
    const ws = await ctx.db.get(id);
    if (!ws) return;
    const field = kind === "contact" ? "pinnedContactIds" : kind === "account" ? "pinnedAccountIds" : kind === "deal" ? "pinnedDealIds" : "pinnedTaskIds";
    const current = (ws[field] as string[] | undefined) ?? [];
    const next = Array.from(new Set([...current, ...recordIds]));
    await ctx.db.patch(id, { [field]: next });
  },
});

export const getActive = query({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("appState").first();
    if (!row?.activeWorkspaceId) return null;
    return await ctx.db.get(row.activeWorkspaceId);
  },
});

export const setActive = mutation({
  args: { workspaceId: v.optional(v.id("workspaces")) },
  handler: async (ctx, { workspaceId }) => {
    const row = await ctx.db.query("appState").first();
    if (row) {
      await ctx.db.patch(row._id, { activeWorkspaceId: workspaceId });
    } else {
      await ctx.db.insert("appState", { activeWorkspaceId: workspaceId });
    }
  },
});
