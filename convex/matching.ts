import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { isBuyerNeedMatch } from "./buyerNeeds";
import { dealTitle } from "./helpers";

// Runs daily (see convex/crons.ts): scans every active listing against every
// active buyer need using the same deterministic rule as the on-demand
// "Matching Buyer Needs" panel on the Properties page, and creates a task for
// any pairing that hasn't already been surfaced (an open buyer-match task
// exists) or actioned (already added to listing activity) — so new matches
// show up as a task without anyone having to reopen every listing to check.
export const checkForNewMatches = internalMutation({
  args: {},
  handler: async (ctx) => {
    const deals = await ctx.db.query("deals").collect();
    const activeListings = deals.filter((d) => d.isListing && d.stage !== "Closed" && d.stage !== "Dead");
    if (activeListings.length === 0) return { created: 0 };

    const buyerNeeds = await ctx.db
      .query("buyerNeeds")
      .filter((q) => q.eq(q.field("status"), "Active"))
      .collect();
    if (buyerNeeds.length === 0) return { created: 0 };

    let created = 0;
    for (const deal of activeListings) {
      const matches = buyerNeeds.filter((n) => n.buyerContactId && isBuyerNeedMatch(deal, n));
      for (const need of matches) {
        const contactId = need.buyerContactId!;

        const alreadyActioned = await ctx.db
          .query("listingActivity")
          .withIndex("by_deal", (q) => q.eq("dealId", deal._id))
          .filter((q) => q.eq(q.field("contactId"), contactId))
          .first();
        if (alreadyActioned) continue;

        const alreadyAlerted = await ctx.db
          .query("tasks")
          .filter((q) =>
            q.and(
              q.eq(q.field("dealId"), deal._id),
              q.eq(q.field("contactId"), contactId),
              q.eq(q.field("source"), "buyer-match"),
              q.eq(q.field("done"), false)
            )
          )
          .first();
        if (alreadyAlerted) continue;

        const contact = await ctx.db.get(contactId);
        await ctx.db.insert("tasks", {
          desc: `New buyer match: ${contact?.name ?? "a buyer"} for ${dealTitle(deal)} - ${deal.address || ""}`,
          priority: "Medium",
          done: false,
          dealId: deal._id,
          contactId,
          source: "buyer-match",
          createdAt: new Date().toISOString(),
        });
        created++;
      }
    }
    return { created };
  },
});

// Read-side context for the on-demand "Analyze fit with AI" button
// (convex/matchReasoning.ts) — the same rule-matched candidate pool the
// Matching Buyer Needs panel already shows, handed to Claude so it can
// reason about the free-text parts of buyerNeedText the deterministic
// rule above can't see (exclusions, cap rate floors, etc).
export const getFitContext = internalQuery({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const deal = await ctx.db.get(dealId);
    if (!deal) return null;
    const rows = await ctx.db.query("buyerNeeds").collect();
    const matches = rows.filter((r) => isBuyerNeedMatch(deal, r));
    const candidates = await Promise.all(
      matches.map(async (r) => {
        const contact = r.buyerContactId ? await ctx.db.get(r.buyerContactId) : null;
        return {
          contactId: r.buyerContactId,
          contactName: contact?.name ?? "",
          buyerNeedText: r.buyerNeedText,
          geography: r.geography,
          propertyTypes: r.propertyTypes,
          subtypes: r.subtypes,
        };
      })
    );
    return {
      deal: {
        property: deal.property,
        tenant: deal.tenant,
        propertyType: deal.propertyType,
        subtype: deal.subtype,
        state: deal.state,
        price: deal.price,
        noi: deal.noi,
        capRate: deal.capRate,
      },
      candidates,
    };
  },
});
