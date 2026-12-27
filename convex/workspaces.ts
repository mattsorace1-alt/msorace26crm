import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

// Pinning (or unpinning) a contact, account, or property keeps whatever's
// directly tied to it in sync — a contact's own company and every deal
// it's the buyer/seller contact on; an account's own contacts and deals;
// or a deal's own contact and account — so a broker touching one record's
// pin doesn't have to separately go update the others by hand. One hop
// only (the newly-touched account/deal/contact doesn't itself cascade out
// further) and symmetric: pinning adds the related records, unpinning
// removes them again.
type PinnableKind = "contact" | "account" | "deal";
type CascadeField = "pinnedContactIds" | "pinnedAccountIds" | "pinnedDealIds";

async function cascadeExtras(ctx: MutationCtx, kind: PinnableKind, recordId: string): Promise<Partial<Record<CascadeField, Set<string>>>> {
  if (kind === "contact") {
    const extraAccountIds = new Set<string>();
    const extraDealIds = new Set<string>();
    const contact = await ctx.db.get(recordId as Id<"contacts">);
    if (contact?.companyId) extraAccountIds.add(contact.companyId);
    const deals = await ctx.db
      .query("deals")
      .withIndex("by_contact", (q) => q.eq("contactId", recordId as Id<"contacts">))
      .collect();
    for (const d of deals) {
      extraDealIds.add(d._id);
      if (d.accountId) extraAccountIds.add(d.accountId);
    }
    return { pinnedAccountIds: extraAccountIds, pinnedDealIds: extraDealIds };
  }

  if (kind === "deal") {
    const extraContactIds = new Set<string>();
    const extraAccountIds = new Set<string>();
    const deal = await ctx.db.get(recordId as Id<"deals">);
    if (deal?.contactId) extraContactIds.add(deal.contactId);
    if (deal?.accountId) extraAccountIds.add(deal.accountId);
    return { pinnedContactIds: extraContactIds, pinnedAccountIds: extraAccountIds };
  }

  // kind === "account"
  const extraContactIds = new Set<string>();
  const extraDealIds = new Set<string>();
  const contacts = await ctx.db
    .query("contacts")
    .withIndex("by_company", (q) => q.eq("companyId", recordId as Id<"accounts">))
    .collect();
  for (const c of contacts) extraContactIds.add(c._id);
  const deals = await ctx.db
    .query("deals")
    .withIndex("by_account", (q) => q.eq("accountId", recordId as Id<"accounts">))
    .collect();
  for (const d of deals) extraDealIds.add(d._id);
  return { pinnedContactIds: extraContactIds, pinnedDealIds: extraDealIds };
}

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
    linkedDealId: v.optional(v.id("deals")),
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
    linkedDealId: v.optional(v.union(v.id("deals"), v.null())),
  },
  handler: async (ctx, { id, ...rest }) => {
    const patch: Record<string, unknown> = { ...rest };
    if ("minCapRate" in patch && patch.minCapRate === null) patch.minCapRate = undefined;
    if ("linkedDealId" in patch && patch.linkedDealId === null) patch.linkedDealId = undefined;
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
    const adding = !current.includes(recordId);
    const next = adding ? [...current, recordId] : current.filter((x) => x !== recordId);
    const patch: Record<string, string[]> = { [field]: next };

    if (kind !== "task") {
      const extras = await cascadeExtras(ctx, kind, recordId);
      for (const [extraField, ids] of Object.entries(extras) as [CascadeField, Set<string>][]) {
        if (!ids.size) continue;
        const merged = new Set((ws[extraField] as string[] | undefined) ?? []);
        if (adding) ids.forEach((x) => merged.add(x));
        else ids.forEach((x) => merged.delete(x));
        patch[extraField] = Array.from(merged);
      }
    }

    await ctx.db.patch(id, patch);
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
    const patch: Record<string, string[]> = { [field]: next };

    if (kind !== "task") {
      const merged: Partial<Record<CascadeField, Set<string>>> = {};
      for (const recordId of recordIds) {
        const extras = await cascadeExtras(ctx, kind, recordId);
        for (const [extraField, ids] of Object.entries(extras) as [CascadeField, Set<string>][]) {
          const set = merged[extraField] ?? new Set((ws[extraField] as string[] | undefined) ?? []);
          ids.forEach((x) => set.add(x));
          merged[extraField] = set;
        }
      }
      for (const [extraField, set] of Object.entries(merged) as [CascadeField, Set<string>][]) {
        patch[extraField] = Array.from(set);
      }
    }

    await ctx.db.patch(id, patch);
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
