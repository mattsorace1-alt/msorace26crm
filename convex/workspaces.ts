import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";

// Pinning a contact or a property to a workspace also pulls in whatever's
// directly tied to it — a contact's own company, and every deal that
// contact is the buyer/seller contact on (and that deal's own account);
// or a deal's own contact and account — so a broker pinning one record
// doesn't have to separately go pin the other two by hand. One hop only
// (the newly-pinned account/deal doesn't itself cascade out further),
// and additive only: unpinning one of these never auto-unpins the others,
// since a contact/deal can still belong here via some other link.
async function cascadeForContact(ctx: MutationCtx, contactId: string) {
  const extraAccountIds = new Set<string>();
  const extraDealIds = new Set<string>();
  const contact = await ctx.db.get(contactId as Id<"contacts">);
  if (contact?.companyId) extraAccountIds.add(contact.companyId);
  const deals = await ctx.db
    .query("deals")
    .withIndex("by_contact", (q) => q.eq("contactId", contactId as Id<"contacts">))
    .collect();
  for (const d of deals) {
    extraDealIds.add(d._id);
    if (d.accountId) extraAccountIds.add(d.accountId);
  }
  return { extraAccountIds, extraDealIds };
}

async function cascadeForDeal(ctx: MutationCtx, dealId: string) {
  const extraContactIds = new Set<string>();
  const extraAccountIds = new Set<string>();
  const deal = await ctx.db.get(dealId as Id<"deals">);
  if (deal?.contactId) extraContactIds.add(deal.contactId);
  if (deal?.accountId) extraAccountIds.add(deal.accountId);
  return { extraContactIds, extraAccountIds };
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
    const adding = !current.includes(recordId);
    const next = adding ? [...current, recordId] : current.filter((x) => x !== recordId);
    const patch: Record<string, string[]> = { [field]: next };

    if (adding && kind === "contact") {
      const { extraAccountIds, extraDealIds } = await cascadeForContact(ctx, recordId);
      if (extraAccountIds.size) patch.pinnedAccountIds = Array.from(new Set([...(ws.pinnedAccountIds ?? []), ...extraAccountIds]));
      if (extraDealIds.size) patch.pinnedDealIds = Array.from(new Set([...(ws.pinnedDealIds ?? []), ...extraDealIds]));
    } else if (adding && kind === "deal") {
      const { extraContactIds, extraAccountIds } = await cascadeForDeal(ctx, recordId);
      if (extraContactIds.size) patch.pinnedContactIds = Array.from(new Set([...(ws.pinnedContactIds ?? []), ...extraContactIds]));
      if (extraAccountIds.size) patch.pinnedAccountIds = Array.from(new Set([...(ws.pinnedAccountIds ?? []), ...extraAccountIds]));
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

    if (kind === "contact") {
      const extraAccountIds = new Set<string>(ws.pinnedAccountIds ?? []);
      const extraDealIds = new Set<string>(ws.pinnedDealIds ?? []);
      for (const recordId of recordIds) {
        const { extraAccountIds: a, extraDealIds: d } = await cascadeForContact(ctx, recordId);
        a.forEach((x) => extraAccountIds.add(x));
        d.forEach((x) => extraDealIds.add(x));
      }
      patch.pinnedAccountIds = Array.from(extraAccountIds);
      patch.pinnedDealIds = Array.from(extraDealIds);
    } else if (kind === "deal") {
      const extraContactIds = new Set<string>(ws.pinnedContactIds ?? []);
      const extraAccountIds = new Set<string>(ws.pinnedAccountIds ?? []);
      for (const recordId of recordIds) {
        const { extraContactIds: c, extraAccountIds: a } = await cascadeForDeal(ctx, recordId);
        c.forEach((x) => extraContactIds.add(x));
        a.forEach((x) => extraAccountIds.add(x));
      }
      patch.pinnedContactIds = Array.from(extraContactIds);
      patch.pinnedAccountIds = Array.from(extraAccountIds);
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
