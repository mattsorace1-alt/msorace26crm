import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import { lastContactedForContact } from "./helpers";
import { dealTitle } from "../lib/dealDisplay";
import { LISTING_INTEREST_LEVELS } from "../lib/constants";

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
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    return await ctx.db.insert("listingActivity", { ...args, createdAt: now, updatedAt: now });
  },
});

export const update = mutation({
  args: {
    id: v.id("listingActivity"),
    interestLevel: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, { ...rest, updatedAt: new Date().toISOString() });
  },
});

export const remove = mutation({
  args: { id: v.id("listingActivity") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});

// Runs daily (see convex/crons.ts): finds listingActivity rows sitting at
// "Awaiting Feedback (Follow Up)" for 14+ days since that level was last
// set (updatedAt, not createdAt — a row created long ago but only just
// moved to this level shouldn't immediately look stuck) and creates a
// follow-up task for each, skipping any that already have one open so
// this doesn't pile up duplicate tasks every day.
const STUCK_DAYS = 14;
const STUCK_LEVEL = "Awaiting Feedback (Follow Up)";

export const checkForStuckInterest = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!LISTING_INTEREST_LEVELS.includes(STUCK_LEVEL)) return { created: 0 };
    const cutoff = new Date(Date.now() - STUCK_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const rows = await ctx.db.query("listingActivity").collect();
    const stuck = rows.filter((r) => r.interestLevel === STUCK_LEVEL && (r.updatedAt ?? r.createdAt) <= cutoff);
    if (stuck.length === 0) return { created: 0 };

    let created = 0;
    for (const row of stuck) {
      const alreadyAlerted = await ctx.db
        .query("tasks")
        .filter((q) =>
          q.and(
            q.eq(q.field("dealId"), row.dealId),
            q.eq(q.field("contactId"), row.contactId),
            q.eq(q.field("source"), "stuck-interest"),
            q.eq(q.field("done"), false)
          )
        )
        .first();
      if (alreadyAlerted) continue;

      const deal = await ctx.db.get(row.dealId);
      const contact = await ctx.db.get(row.contactId);
      await ctx.db.insert("tasks", {
        desc: `Follow up: ${contact?.name ?? "a contact"} still "Awaiting Feedback" on ${deal ? `${dealTitle(deal)} - ${deal.address ?? ""}` : "a listing"}`,
        priority: "Medium",
        done: false,
        dealId: row.dealId,
        contactId: row.contactId,
        source: "stuck-interest",
        createdAt: new Date().toISOString(),
      });
      created++;
    }
    return { created };
  },
});
