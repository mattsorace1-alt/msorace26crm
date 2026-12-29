import { v } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { lastContactedForContact, developerAccountSiblings } from "./helpers";

// A Buyer Need is a direct input to both the contact's AI Summary and
// (via "its contacts' Buyer Needs") the linked account's — refresh both
// whenever one is written, same as a new note would.
async function scheduleSummaryRefresh(ctx: MutationCtx, contactId: Id<"contacts">) {
  await ctx.db.patch(contactId, { aiSummaryPending: true });
  await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshContactSummary, { contactId });
  const contact = await ctx.db.get(contactId);
  if (contact?.companyId) {
    await ctx.db.patch(contact.companyId, { aiSummaryPending: true });
    await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshAccountSummary, { accountId: contact.companyId });
  }
}

// Shared account-wide Buyer Need (see developerAccountSiblings): every
// other contact at an account with a Developer-tagged contact mirrors
// buyerNeedText/geography/propertyTypes/subtypes/status/notes exactly —
// called after the primary contact's own buyerNeeds row is written, using
// its now-current field values as the source of truth to copy.
async function propagateBuyerNeed(ctx: MutationCtx, contactId: Id<"contacts">, id: Id<"buyerNeeds">) {
  const doc = await ctx.db.get(id);
  if (!doc) return;
  const fields = {
    buyerNeedText: doc.buyerNeedText,
    geography: doc.geography,
    propertyTypes: doc.propertyTypes,
    subtypes: doc.subtypes,
    status: doc.status,
    notes: doc.notes,
  };
  const siblings = await developerAccountSiblings(ctx, contactId);
  for (const sibling of siblings) {
    const existing = await ctx.db
      .query("buyerNeeds")
      .withIndex("by_contact", (q) => q.eq("buyerContactId", sibling._id))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("buyerNeeds", { buyerContactId: sibling._id, ...fields, createdAt: new Date().toISOString() });
    }
  }
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("buyerNeeds").order("desc").collect();
    return await Promise.all(
      rows.map(async (r) => {
        const contact = r.buyerContactId ? await ctx.db.get(r.buyerContactId) : null;
        return {
          ...r,
          contactName: contact?.name ?? "",
          lastContacted: await lastContactedForContact(ctx, r.buyerContactId),
        };
      })
    );
  },
});

export const update = mutation({
  args: {
    id: v.id("buyerNeeds"),
    buyerNeedText: v.optional(v.string()),
    geography: v.optional(v.array(v.string())),
    propertyTypes: v.optional(v.array(v.string())),
    subtypes: v.optional(v.array(v.string())),
    status: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, rest);
    const doc = await ctx.db.get(id);
    if (doc?.buyerContactId) {
      await propagateBuyerNeed(ctx, doc.buyerContactId, id);
      await scheduleSummaryRefresh(ctx, doc.buyerContactId);
    }
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) =>
    await ctx.db.query("buyerNeeds").withIndex("by_contact", (q) => q.eq("buyerContactId", contactId)).unique(),
});

// Find-or-create by buyerContactId — the Buyer Need box on the Contact
// detail page is the primary way this record is created/updated (§1).
export const upsertForContact = mutation({
  args: {
    contactId: v.id("contacts"),
    buyerNeedText: v.optional(v.string()),
    geography: v.optional(v.array(v.string())),
    propertyTypes: v.optional(v.array(v.string())),
    subtypes: v.optional(v.array(v.string())),
    status: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { contactId, status, ...rest }) => {
    const existing = await ctx.db
      .query("buyerNeeds")
      .withIndex("by_contact", (q) => q.eq("buyerContactId", contactId))
      .unique();
    let id: Id<"buyerNeeds">;
    if (existing) {
      await ctx.db.patch(existing._id, { ...rest, ...(status !== undefined ? { status } : {}) });
      id = existing._id;
    } else {
      id = await ctx.db.insert("buyerNeeds", {
        buyerContactId: contactId,
        status: status ?? "Active",
        ...rest,
        createdAt: new Date().toISOString(),
      });
    }
    await propagateBuyerNeed(ctx, contactId, id);
    await scheduleSummaryRefresh(ctx, contactId);
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("buyerNeeds") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});

// Rough US-state → region mapping matching GEOGRAPHY_REGIONS in lib/constants.ts.
// Approximate on purpose — this drives a "candidates to review" match, not a
// legal boundary, so a state landing in a neighboring region is an acceptable
// false-positive (a human still reviews the match before acting on it).
const STATE_TO_REGION: Record<string, string> = {
  CT: "Northeast", ME: "Northeast", MA: "Northeast", NH: "Northeast", RI: "Northeast", VT: "Northeast",
  NY: "Mid-Atlantic", NJ: "Mid-Atlantic", PA: "Mid-Atlantic", DE: "Mid-Atlantic", MD: "Mid-Atlantic", DC: "Mid-Atlantic", WV: "Mid-Atlantic",
  VA: "Southeast", NC: "Southeast", SC: "Southeast", GA: "Southeast", FL: "Southeast", AL: "Southeast", MS: "Southeast", TN: "Southeast", KY: "Southeast", AR: "Southeast", LA: "Southeast",
  OH: "Midwest", IN: "Midwest", IL: "Midwest", MI: "Midwest", WI: "Midwest", MN: "Midwest", IA: "Midwest", MO: "Midwest", ND: "Midwest", SD: "Midwest", NE: "Midwest", KS: "Midwest",
  TX: "Southwest", OK: "Southwest", NM: "Southwest", AZ: "Southwest",
  CO: "West", UT: "West", NV: "West", WY: "West", MT: "West", ID: "West", CA: "West", HI: "West",
  WA: "Pacific Northwest", OR: "Pacific Northwest", AK: "Pacific Northwest",
};

// Shared by matchesForDeal below and the daily proactive-match cron
// (convex/matching.ts) — same deterministic rule, one place to change it.
export function isBuyerNeedMatch(
  deal: { propertyType?: string; state?: string },
  need: { status: string; propertyTypes?: string[]; geography?: string[] }
): boolean {
  if (!deal.propertyType) return false;
  if (need.status !== "Active") return false;
  const types = need.propertyTypes ?? [];
  if (types.length === 0) return false;
  if (!types.some((t) => t.toLowerCase() === deal.propertyType!.toLowerCase())) return false;

  const geo = need.geography ?? [];
  if (geo.length === 0) return false;
  const geoLower = geo.map((g) => g.toLowerCase());
  if (geoLower.includes("national")) return true;
  if (deal.state && geoLower.includes(deal.state.toLowerCase())) return true;
  const region = deal.state ? STATE_TO_REGION[deal.state.toUpperCase()] : undefined;
  if (region && geoLower.includes(region.toLowerCase())) return true;
  return false;
}

// Deterministic (no LLM call — instant, free) candidate matching for "who
// might want to buy this listing": buyer needs whose stated property type(s)
// and geography line up with the deal's. Surfaced as candidates for a human
// to review, not an auto-action.
export const matchesForDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const deal = await ctx.db.get(dealId);
    if (!deal || !deal.propertyType) return [];

    const rows = await ctx.db.query("buyerNeeds").order("desc").collect();
    const matches = rows.filter((r) => isBuyerNeedMatch(deal, r));

    return await Promise.all(
      matches.map(async (r) => {
        const contact = r.buyerContactId ? await ctx.db.get(r.buyerContactId) : null;
        return {
          ...r,
          contactName: contact?.name ?? "",
          contactId: r.buyerContactId,
          lastContacted: await lastContactedForContact(ctx, r.buyerContactId),
        };
      })
    );
  },
});
