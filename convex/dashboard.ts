import { query } from "./_generated/server";
import { dealTitle } from "./helpers";

function daysAgo(dateStr: string | undefined): number | null {
  if (!dateStr) return null;
  const ms = Date.now() - new Date(dateStr).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

// Same "last Call/Email" definition used by search.ts's searchContacts —
// duplicated locally rather than shared since it's a one-liner and each
// Convex file here stays self-contained (matches the codebase's existing
// per-file addDays-style duplication pattern).
function lastContactedOf(activityLog: Array<{ date: string; type: string }> | undefined) {
  const calls = (activityLog ?? []).filter((a) => a.type === "Call" || a.type === "Email");
  if (!calls.length) return undefined;
  return calls.reduce((latest, a) => (a.date > latest ? a.date : latest), calls[0].date);
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Same at-risk rule as exchanges.ts's exchangeAtRisk — duplicated locally
// per this codebase's per-file convention (see lastContactedOf above).
const AT_RISK_DAYS_45 = 10;
const AT_RISK_DAYS_180 = 14;

function exchangeAtRiskReason(r: {
  status: string;
  deadline45?: string;
  deadline180?: string;
  replacementProperty?: string;
  replacementCloseDate?: string;
}): string | null {
  if (r.status.startsWith("Closed") || r.status.startsWith("Failed")) return null;
  const cutoff45 = addDaysISO(AT_RISK_DAYS_45);
  const cutoff180 = addDaysISO(AT_RISK_DAYS_180);
  if (r.deadline45 && !r.replacementProperty && r.deadline45 <= cutoff45) {
    return "45-day ID deadline is close — no replacement property identified";
  }
  if (r.deadline180 && !r.replacementCloseDate && r.deadline180 <= cutoff180) {
    return "180-day close deadline is close — no closing date set";
  }
  return null;
}

// Deterministic (no LLM call) morning-digest aggregation for the Dashboard:
// deadlines due in the next 7 days, contacts who've gone quiet 60+ days,
// and listings expiring within 45 days with zero logged buyer activity.
export const digest = query({
  args: {},
  handler: async (ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    const weekAhead = addDaysISO(7);
    const fortyFiveDaysAhead = addDaysISO(45);

    const tasks = await ctx.db.query("tasks").collect();
    const openTasks = tasks.filter((t) => !t.done);
    const dueThisWeek = openTasks
      .filter((t) => t.due && t.due > today && t.due <= weekAhead)
      .sort((a, b) => (a.due! < b.due! ? -1 : 1))
      .map((t) => ({ _id: t._id, desc: t.desc, due: t.due, dueTime: t.dueTime }));

    const contacts = await ctx.db.query("contacts").collect();
    // Only contacts with an actual logged Call/Email that's gone stale —
    // someone never contacted at all isn't "gone quiet", they just haven't
    // started, so they're deliberately excluded here (unlike the old
    // behavior, which lumped both cases together).
    const quietContactRows = contacts
      .map((c) => ({ _id: c._id, name: c.name, daysSinceContact: daysAgo(lastContactedOf(c.activityLog)) }))
      .filter((c): c is { _id: typeof c._id; name: string; daysSinceContact: number } => c.daysSinceContact !== null && c.daysSinceContact >= 60);
    const quietContacts = [...quietContactRows].sort((a, b) => b.daysSinceContact - a.daysSinceContact).slice(0, 10);

    const deals = await ctx.db.query("deals").collect();

    // A sharper cut of "gone quiet" — someone who's actually tied to a
    // listing you're trying to sell right now (via listingActivity), not
    // just quiet in general. These are the highest-cost people to let go
    // cold, since every day without a follow-up is a day that listing's
    // buyer pool isn't moving.
    const activeListingIds = new Set(
      deals.filter((d) => d.isListing && d.stage !== "Closed" && d.stage !== "Dead").map((d) => d._id)
    );
    const quietListingContacts: { _id: string; name: string; daysSinceContact: number; dealId: string; dealLabel: string }[] = [];
    if (quietContactRows.length > 0 && activeListingIds.size > 0) {
      const quietById = new Map(quietContactRows.map((c) => [c._id, c]));
      const activity = await ctx.db.query("listingActivity").collect();
      for (const a of activity) {
        if (!activeListingIds.has(a.dealId)) continue;
        const quiet = quietById.get(a.contactId);
        if (!quiet) continue;
        const deal = deals.find((d) => d._id === a.dealId);
        if (!deal) continue;
        quietListingContacts.push({
          _id: quiet._id,
          name: quiet.name,
          daysSinceContact: quiet.daysSinceContact,
          dealId: a.dealId,
          dealLabel: `${dealTitle(deal)} - ${deal.address ?? ""}`,
        });
      }
      quietListingContacts.sort((a, b) => b.daysSinceContact - a.daysSinceContact);
    }

    const soonExpiringListings = deals.filter(
      (d) => d.isListing && d.listingExpiration && d.listingExpiration >= today && d.listingExpiration <= fortyFiveDaysAhead
    );
    const atRiskListings: { _id: string; label: string; listingExpiration: string }[] = [];
    for (const d of soonExpiringListings) {
      const activity = await ctx.db
        .query("listingActivity")
        .withIndex("by_deal", (q) => q.eq("dealId", d._id))
        .collect();
      if (activity.length === 0) {
        atRiskListings.push({ _id: d._id, label: `${dealTitle(d)} - ${d.address ?? ""}`, listingExpiration: d.listingExpiration! });
      }
    }
    atRiskListings.sort((a, b) => (a.listingExpiration < b.listingExpiration ? -1 : 1));

    const exchanges = await ctx.db.query("exchanges").collect();
    const atRiskExchanges = await Promise.all(
      exchanges
        .map((e) => ({ e, reason: exchangeAtRiskReason(e) }))
        .filter((x): x is { e: typeof exchanges[number]; reason: string } => x.reason !== null)
        .map(async ({ e, reason }) => {
          const contact = e.clientContactId ? await ctx.db.get(e.clientContactId) : null;
          return { _id: e._id, contactName: contact?.name ?? "", reason };
        })
    );

    return {
      overdueCount: openTasks.filter((t) => t.due && t.due <= today).length,
      dueThisWeek,
      quietContacts,
      quietListingContacts: quietListingContacts.slice(0, 10),
      atRiskListings,
      atRiskExchanges,
    };
  },
});

function subtractDaysISOTime(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

// Trailing-7-day retrospective — everything here is derived from createdAt /
// dated-log timestamps that already exist on each record, so it's exact
// (not inferred): new properties added, BOVs sent, calls/emails logged,
// new buyer needs written up, and new 1031 exchanges (active + upcoming)
// started. There's no stage-change history in this schema, so "deals that
// moved stage this week" isn't derivable and is deliberately left out
// rather than guessed at.
export const weeklyRecap = query({
  args: {},
  handler: async (ctx) => {
    const weekAgo = subtractDaysISOTime(7);

    const deals = await ctx.db.query("deals").collect();
    const newProperties = deals
      .filter((d) => d.createdAt >= weekAgo)
      .map((d) => ({ _id: d._id, label: `${dealTitle(d)} - ${d.address ?? ""}` }));

    const bovs = await ctx.db.query("bovs").collect();
    const bovsThisWeek = bovs.filter((b) => b.createdAt >= weekAgo);
    const bovsSent = await Promise.all(
      bovsThisWeek.map(async (b) => {
        const deal = await ctx.db.get(b.dealId);
        return { _id: b._id, dealId: b.dealId, label: deal ? `${dealTitle(deal)} - ${deal.address ?? ""}` : "Property" };
      })
    );

    const contacts = await ctx.db.query("contacts").collect();
    let callsLogged = 0;
    let emailsLogged = 0;
    for (const c of contacts) {
      for (const a of c.activityLog ?? []) {
        if (a.date < weekAgo) continue;
        if (a.type === "Call") callsLogged++;
        else if (a.type === "Email") emailsLogged++;
      }
    }

    const buyerNeeds = await ctx.db.query("buyerNeeds").collect();
    const newBuyerNeedsRows = buyerNeeds.filter((b) => b.createdAt >= weekAgo);
    const newBuyerNeeds = await Promise.all(
      newBuyerNeedsRows.map(async (b) => {
        const contact = b.buyerContactId ? await ctx.db.get(b.buyerContactId) : null;
        return { _id: b._id, contactName: contact?.name ?? "" };
      })
    );

    const exchanges = await ctx.db.query("exchanges").collect();
    const upcoming = await ctx.db.query("upcomingExchanges").collect();
    const newExchangesCount = exchanges.filter((e) => e.createdAt >= weekAgo).length;
    const newUpcomingCount = upcoming.filter((u) => u.createdAt >= weekAgo).length;

    return {
      newProperties,
      bovsSent,
      callsLogged,
      emailsLogged,
      newBuyerNeeds,
      newExchangesCount,
      newUpcomingCount,
    };
  },
});
