import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { dealTitle } from "../lib/dealDisplay";

// Stages behind "Negotiating PSA" in the pipeline — accepting an LOI bumps
// a deal forward out of these, but never pulls a deal backward if it's
// already further along (PSA/Under Contract/Closed).
const EARLY_STAGES = new Set(["", "Listed - On Market", "Negotiating LOI"]);

export const list = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("lois").collect(),
});

export const byDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const rows = await ctx.db.query("lois").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
    return await Promise.all(
      rows.map(async (l) => {
        const contact = l.contactId ? await ctx.db.get(l.contactId) : null;
        return { ...l, contactName: contact?.name ?? "" };
      })
    );
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) => {
    const rows = await ctx.db.query("lois").withIndex("by_contact", (q) => q.eq("contactId", contactId)).collect();
    return await Promise.all(
      rows.map(async (l) => {
        const deal = await ctx.db.get(l.dealId);
        return { ...l, deal: deal ? { _id: deal._id, title: dealTitle(deal), address: deal.address ?? "" } : null };
      })
    );
  },
});

export const create = mutation({
  args: {
    dealId: v.id("deals"),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    offerPrice: v.optional(v.number()),
    earnestMoneyDeposit: v.optional(v.number()),
    ddPeriodDays: v.optional(v.number()),
    closingPeriodDays: v.optional(v.number()),
    submittedDate: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, contactId, accountId, ...rest }) => {
    let resolvedAccountId = accountId;
    if (contactId && !resolvedAccountId) {
      const contact = await ctx.db.get(contactId);
      resolvedAccountId = contact?.companyId;
    }
    const id = await ctx.db.insert("lois", {
      dealId,
      contactId,
      accountId: resolvedAccountId,
      ...rest,
      status: "Submitted",
      createdAt: new Date().toISOString(),
    });

    // Keep the lighter-weight "Contacts tied to this listing" interest
    // tracker (convex/listingActivity.ts) in sync — logging an LOI already
    // implies "LOI Submitted" there, so it shouldn't need setting twice.
    if (contactId) {
      const existingActivity = await ctx.db
        .query("listingActivity")
        .withIndex("by_deal", (q) => q.eq("dealId", dealId))
        .filter((q) => q.eq(q.field("contactId"), contactId))
        .first();
      const now = new Date().toISOString();
      if (existingActivity) {
        await ctx.db.patch(existingActivity._id, { interestLevel: "LOI Submitted", updatedAt: now });
      } else {
        await ctx.db.insert("listingActivity", { dealId, contactId, interestLevel: "LOI Submitted", createdAt: now, updatedAt: now });
      }
    }

    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("lois"),
    offerPrice: v.optional(v.number()),
    earnestMoneyDeposit: v.optional(v.number()),
    ddPeriodDays: v.optional(v.number()),
    closingPeriodDays: v.optional(v.number()),
    status: v.optional(v.string()),
    submittedDate: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const existing = await ctx.db.get(id);
    if (!existing) return;
    await ctx.db.patch(id, rest);

    if (rest.status === "Accepted" && existing.status !== "Accepted") {
      // Only one Accepted LOI per listing at a time.
      const siblings = await ctx.db.query("lois").withIndex("by_deal", (q) => q.eq("dealId", existing.dealId)).collect();
      for (const s of siblings) {
        if (s._id !== id && s.status === "Accepted") {
          await ctx.db.patch(s._id, { status: "Submitted" });
        }
      }

      const deal = await ctx.db.get(existing.dealId);
      if (deal) {
        const patch: Record<string, unknown> = {};
        if (existing.contactId) patch.contactId = existing.contactId;
        if (existing.accountId) patch.accountId = existing.accountId;
        if (existing.offerPrice != null) patch.price = existing.offerPrice;
        if (EARLY_STAGES.has(deal.stage ?? "")) patch.stage = "Negotiating PSA";
        if (Object.keys(patch).length > 0) await ctx.db.patch(existing.dealId, patch);
      }
    }
  },
});

export const remove = mutation({
  args: { id: v.id("lois") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});
