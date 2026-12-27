import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { lastContactedForContact } from "./helpers";
import { dealTitle } from "../lib/dealDisplay";

export const byDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const rows = await ctx.db.query("listingActivity").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
    return await Promise.all(
      rows.map(async (r) => {
        const contact = await ctx.db.get(r.contactId);
        if (!contact) return { ...r, contact: null };
        const company = contact.companyId ? await ctx.db.get(contact.companyId) : null;
        return {
          ...r,
          contact: {
            ...contact,
            companyName: company?.name ?? "",
            lastContacted: await lastContactedForContact(ctx, contact._id),
          },
        };
      })
    );
  },
});

// Used by ListingActivityMultiSelect (the Contacts-list/detail-view
// counterpart to WorkspaceMultiSelect) — joins each row to its deal so the
// UI has a display label without a second round-trip per row.
export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) => {
    const rows = await ctx.db.query("listingActivity").withIndex("by_contact", (q) => q.eq("contactId", contactId)).collect();
    return await Promise.all(
      rows.map(async (r) => {
        const deal = await ctx.db.get(r.dealId);
        return { ...r, deal: deal ? { _id: deal._id, title: dealTitle(deal), address: deal.address ?? "" } : null };
      })
    );
  },
});

export const create = mutation({
  args: {
    dealId: v.id("deals"),
    contactId: v.id("contacts"),
    interestLevel: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => await ctx.db.insert("listingActivity", { ...args, createdAt: new Date().toISOString() }),
});

export const update = mutation({
  args: {
    id: v.id("listingActivity"),
    interestLevel: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, rest);
  },
});

export const remove = mutation({
  args: { id: v.id("listingActivity") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});
