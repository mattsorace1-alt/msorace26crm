import { internalMutation } from "./_generated/server";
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
