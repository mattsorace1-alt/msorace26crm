import { query } from "./_generated/server";
import { v } from "convex/values";
import { dealTitle } from "./helpers";

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

function clampLimit(limit?: number) {
  return Math.max(1, Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT));
}

function stripSystem<T extends { _creationTime: number }>(rows: T[]) {
  return rows.map(({ _creationTime, ...rest }) => rest);
}

function includesCI(haystack: string | undefined, needle: string) {
  return (haystack ?? "").toLowerCase().includes(needle.toLowerCase());
}

function daysAgo(dateStr: string | undefined): number | null {
  if (!dateStr) return null;
  const ms = Date.now() - new Date(dateStr).getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

function lastContactedOf(activityLog: Array<{ date: string; type: string }> | undefined) {
  const calls = (activityLog ?? []).filter((a) => a.type === "Call" || a.type === "Email");
  if (!calls.length) return undefined;
  return calls.reduce((latest, a) => (a.date > latest ? a.date : latest), calls[0].date);
}

// ---------- Contacts ----------
// Keyword matches name/email/city/tags/Contact-Summary AND the dated
// notesLog + activityLog (calls/emails) — this is where "did I talk to this
// person, and when" actually lives, not just the summary field.
export const searchContacts = query({
  args: {
    keyword: v.optional(v.string()),
    state: v.optional(v.string()),
    tag: v.optional(v.string()),
    companyId: v.optional(v.id("accounts")),
    hasNoCompany: v.optional(v.boolean()),
    minDaysSinceContact: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.state
      ? await ctx.db.query("contacts").withIndex("by_state", (q) => q.eq("state", args.state!)).collect()
      : args.companyId
      ? await ctx.db.query("contacts").withIndex("by_company", (q) => q.eq("companyId", args.companyId!)).collect()
      : await ctx.db.query("contacts").collect();

    if (args.tag) rows = rows.filter((r) => (r.tags ?? []).some((t) => t.toLowerCase() === args.tag!.toLowerCase()));
    if (args.hasNoCompany) rows = rows.filter((r) => !r.companyId);

    let matchedNotesByContact = new Map<string, Array<{ date: string; text: string; source?: string }>>();
    let matchedActivityByContact = new Map<string, Array<{ date: string; type: string; note: string }>>();

    if (args.keyword) {
      const kw = args.keyword;
      rows = rows.filter((r) => {
        const noteHits = (r.notesLog ?? []).filter((n) => includesCI(n.text, kw));
        const activityHits = (r.activityLog ?? []).filter((a) => includesCI(a.note, kw));
        if (noteHits.length) matchedNotesByContact.set(r._id, noteHits.map((n) => ({ date: n.date, text: n.text, source: n.source })));
        if (activityHits.length) matchedActivityByContact.set(r._id, activityHits.map((a) => ({ date: a.date, type: a.type, note: a.note })));
        return (
          includesCI(r.name, kw) ||
          includesCI(r.notes, kw) ||
          includesCI(r.email, kw) ||
          includesCI(r.city, kw) ||
          (r.tags ?? []).some((t) => includesCI(t, kw)) ||
          noteHits.length > 0 ||
          activityHits.length > 0
        );
      });
    }

    if (args.minDaysSinceContact !== undefined) {
      rows = rows.filter((r) => {
        const last = lastContactedOf(r.activityLog);
        const d = daysAgo(last);
        return d === null || d >= args.minDaysSinceContact!;
      });
    }

    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const company = r.companyId ? await ctx.db.get(r.companyId) : null;
        return {
          ...r,
          companyName: company?.name ?? null,
          lastContacted: lastContactedOf(r.activityLog) ?? null,
          daysSinceContact: daysAgo(lastContactedOf(r.activityLog)),
          matchingNotes: matchedNotesByContact.get(r._id) ?? undefined,
          matchingActivity: matchedActivityByContact.get(r._id) ?? undefined,
        };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Accounts ----------
export const searchAccounts = query({
  args: {
    keyword: v.optional(v.string()),
    state: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.state
      ? await ctx.db.query("accounts").withIndex("by_state", (q) => q.eq("state", args.state!)).collect()
      : await ctx.db.query("accounts").collect();

    let matchedNotesByAccount = new Map<string, Array<{ date: string; text: string }>>();
    if (args.keyword) {
      const kw = args.keyword;
      rows = rows.filter((r) => {
        const noteHits = (r.notesLog ?? []).filter((n) => includesCI(n.text, kw));
        if (noteHits.length) matchedNotesByAccount.set(r._id, noteHits.map((n) => ({ date: n.date, text: n.text })));
        return includesCI(r.name, kw) || includesCI(r.notes, kw) || includesCI(r.summary, kw) || includesCI(r.city, kw) || noteHits.length > 0;
      });
    }
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = page.map((r) => ({ ...r, matchingNotes: matchedNotesByAccount.get(r._id) ?? undefined }));
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Properties ----------
export const searchProperties = query({
  args: {
    keyword: v.optional(v.string()),
    state: v.optional(v.string()),
    stage: v.optional(v.string()),
    tenant: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    isListing: v.optional(v.boolean()),
    hasNoContact: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.state
      ? await ctx.db.query("deals").withIndex("by_state", (q) => q.eq("state", args.state!)).collect()
      : args.stage
      ? await ctx.db.query("deals").withIndex("by_stage", (q) => q.eq("stage", args.stage!)).collect()
      : args.tenant
      ? await ctx.db.query("deals").withIndex("by_tenant", (q) => q.eq("tenant", args.tenant!)).collect()
      : await ctx.db.query("deals").collect();

    if (args.propertyType) rows = rows.filter((r) => (r.propertyType ?? "").toLowerCase() === args.propertyType!.toLowerCase());
    if (args.hasNoContact) rows = rows.filter((r) => !r.contactId);
    if (args.isListing !== undefined) rows = rows.filter((r) => !!r.isListing === args.isListing);

    let matchedNotesByDeal = new Map<string, Array<{ date: string; text: string }>>();
    if (args.keyword) {
      const kw = args.keyword;
      rows = rows.filter((r) => {
        const noteHits = (r.notesLog ?? []).filter((n) => includesCI(n.text, kw));
        if (noteHits.length) matchedNotesByDeal.set(r._id, noteHits.map((n) => ({ date: n.date, text: n.text })));
        return includesCI(r.property, kw) || includesCI(r.tenant, kw) || includesCI(r.address, kw) || includesCI(r.franchisee, kw) || noteHits.length > 0;
      });
    }

    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const [contact, account] = await Promise.all([
          r.contactId ? ctx.db.get(r.contactId) : null,
          r.accountId ? ctx.db.get(r.accountId) : null,
        ]);
        return {
          ...r,
          contactName: contact?.name ?? null,
          accountName: account?.name ?? null,
          matchingNotes: matchedNotesByDeal.get(r._id) ?? undefined,
        };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Tasks ----------
export const searchTasks = query({
  args: {
    overdueOnly: v.optional(v.boolean()),
    doneOnly: v.optional(v.boolean()),
    openOnly: v.optional(v.boolean()),
    keyword: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = await ctx.db.query("tasks").collect();
    if (args.doneOnly) rows = rows.filter((r) => r.done);
    if (args.openOnly) rows = rows.filter((r) => !r.done);
    if (args.overdueOnly) {
      const today = new Date().toISOString().slice(0, 10);
      rows = rows.filter((r) => !r.done && r.due && r.due < today);
    }
    if (args.keyword) rows = rows.filter((r) => includesCI(r.desc, args.keyword!));
    rows.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const [contact, deal] = await Promise.all([
          r.contactId ? ctx.db.get(r.contactId) : null,
          r.dealId ? ctx.db.get(r.dealId) : null,
        ]);
        return {
          ...r,
          contactName: contact?.name ?? null,
          dealLabel: deal ? `${dealTitle(deal)} - ${deal.address || ""}` : null,
        };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- BOVs / Proposals ----------
// "Sent an LOI/BOV for a property" lives here — datePresented + the linked
// property/contact/account, resolved inline so no follow-up lookup is needed.
export const searchBovs = query({
  args: {
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    tenant: v.optional(v.string()),
    keyword: v.optional(v.string()),
    sinceDate: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.dealId
      ? await ctx.db.query("bovs").withIndex("by_deal", (q) => q.eq("dealId", args.dealId!)).collect()
      : args.contactId
      ? await ctx.db.query("bovs").withIndex("by_contact", (q) => q.eq("contactId", args.contactId!)).collect()
      : await ctx.db.query("bovs").collect();

    if (args.sinceDate) rows = rows.filter((r) => (r.datePresented ?? r.createdAt) >= args.sinceDate!);

    const enrichedAll = await Promise.all(
      rows.map(async (r) => {
        const [deal, contact, account] = await Promise.all([
          ctx.db.get(r.dealId),
          r.contactId ? ctx.db.get(r.contactId) : null,
          r.accountId ? ctx.db.get(r.accountId) : null,
        ]);
        return {
          ...r,
          tenant: deal?.tenant ?? null,
          propertyLabel: deal ? `${dealTitle(deal)} - ${deal.address || ""}` : null,
          contactName: contact?.name ?? null,
          accountName: account?.name ?? null,
        };
      })
    );
    let filtered = args.tenant
      ? enrichedAll.filter((r) => includesCI(r.tenant ?? undefined, args.tenant!))
      : enrichedAll;
    if (args.keyword) {
      const kw = args.keyword;
      filtered = filtered.filter((r) =>
        includesCI(r.notes, kw) || includesCI(r.propertyLabel ?? undefined, kw) ||
        includesCI(r.contactName ?? undefined, kw) || includesCI(r.accountName ?? undefined, kw)
      );
    }
    filtered.sort((a, b) => (b.datePresented ?? b.createdAt).localeCompare(a.datePresented ?? a.createdAt));
    return { total: filtered.length, results: stripSystem(filtered).slice(0, clampLimit(args.limit)) };
  },
});

// ---------- Active 1031 Exchanges ----------
export const searchExchanges = query({
  args: {
    status: v.optional(v.string()),
    clientContactId: v.optional(v.id("contacts")),
    keyword: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.clientContactId
      ? await ctx.db.query("exchanges").withIndex("by_contact", (q) => q.eq("clientContactId", args.clientContactId!)).collect()
      : await ctx.db.query("exchanges").collect();
    if (args.status) rows = rows.filter((r) => r.status.toLowerCase() === args.status!.toLowerCase());
    if (args.keyword) {
      const kw = args.keyword;
      rows = rows.filter((r) => includesCI(r.relinquishedProperty, kw) || includesCI(r.replacementProperty, kw) || includesCI(r.notes, kw));
    }
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const contact = r.clientContactId ? await ctx.db.get(r.clientContactId) : null;
        return { ...r, contactName: contact?.name ?? null };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Upcoming 1031 Exchanges ----------
export const searchUpcomingExchanges = query({
  args: {
    status: v.optional(v.string()),
    clientContactId: v.optional(v.id("contacts")),
    keyword: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.clientContactId
      ? await ctx.db.query("upcomingExchanges").withIndex("by_contact", (q) => q.eq("clientContactId", args.clientContactId!)).collect()
      : await ctx.db.query("upcomingExchanges").collect();
    if (args.status) rows = rows.filter((r) => r.status.toLowerCase() === args.status!.toLowerCase());
    if (args.keyword) rows = rows.filter((r) => includesCI(r.property, args.keyword!) || includesCI(r.notes, args.keyword!));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const contact = r.clientContactId ? await ctx.db.get(r.clientContactId) : null;
        return { ...r, contactName: contact?.name ?? null };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Buyer Needs ----------
// The core tool for "find me buyers for X" — match on property types
// wanted, geography (state or region), status, and free-text need.
export const searchBuyerNeeds = query({
  args: {
    propertyType: v.optional(v.string()),
    geography: v.optional(v.string()),
    status: v.optional(v.string()),
    keyword: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = await ctx.db.query("buyerNeeds").collect();
    if (args.propertyType) rows = rows.filter((r) => (r.propertyTypes ?? []).some((t) => t.toLowerCase() === args.propertyType!.toLowerCase()));
    if (args.geography) rows = rows.filter((r) => (r.geography ?? []).some((g) => g.toLowerCase() === args.geography!.toLowerCase()));
    if (args.status) rows = rows.filter((r) => r.status.toLowerCase() === args.status!.toLowerCase());
    if (args.keyword) rows = rows.filter((r) => includesCI(r.buyerNeedText, args.keyword!) || includesCI(r.notes, args.keyword!));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const contact = r.buyerContactId ? await ctx.db.get(r.buyerContactId) : null;
        const company = contact?.companyId ? await ctx.db.get(contact.companyId) : null;
        return { ...r, contactName: contact?.name ?? null, accountName: company?.name ?? null };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- Listing Activity (buyer interest on a specific listing) ----------
export const searchListingActivity = query({
  args: {
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    interestLevel: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = args.dealId
      ? await ctx.db.query("listingActivity").withIndex("by_deal", (q) => q.eq("dealId", args.dealId!)).collect()
      : args.contactId
      ? await ctx.db.query("listingActivity").withIndex("by_contact", (q) => q.eq("contactId", args.contactId!)).collect()
      : await ctx.db.query("listingActivity").collect();
    if (args.interestLevel) rows = rows.filter((r) => (r.interestLevel ?? "").toLowerCase() === args.interestLevel!.toLowerCase());
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const [deal, contact] = await Promise.all([ctx.db.get(r.dealId), ctx.db.get(r.contactId)]);
        return {
          ...r,
          propertyLabel: deal ? `${dealTitle(deal)} - ${deal.address || ""}` : null,
          contactName: contact?.name ?? null,
        };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// ---------- PE Firm Prospecting ----------
export const searchPeFirms = query({
  args: {
    status: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let rows = await ctx.db.query("peFirms").collect();
    if (args.status) rows = rows.filter((r) => r.status.toLowerCase() === args.status!.toLowerCase());
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const page = rows.slice(0, clampLimit(args.limit));
    const enriched = await Promise.all(
      page.map(async (r) => {
        const contact = r.contactId ? await ctx.db.get(r.contactId) : null;
        return { ...r, contactName: contact?.name ?? null };
      })
    );
    return { total: rows.length, results: stripSystem(enriched) };
  },
});

// Fetch one full record by table + id — for following up on a specific
// result from a search (e.g. "who's the contact on this property").
export const getRecord = query({
  args: {
    table: v.union(
      v.literal("accounts"),
      v.literal("contacts"),
      v.literal("deals"),
      v.literal("tasks"),
      v.literal("exchanges"),
      v.literal("upcomingExchanges"),
      v.literal("buyerNeeds"),
      v.literal("bovs"),
      v.literal("listingActivity"),
      v.literal("peFirms")
    ),
    id: v.string(),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.id as any);
    if (!doc) return null;
    const { _creationTime, ...rest } = doc as any;
    return rest;
  },
});

// Quick counts without pulling full records — for "how many" questions.
export const countRecords = query({
  args: {
    table: v.union(
      v.literal("accounts"),
      v.literal("contacts"),
      v.literal("deals"),
      v.literal("tasks"),
      v.literal("exchanges"),
      v.literal("upcomingExchanges"),
      v.literal("buyerNeeds"),
      v.literal("bovs"),
      v.literal("peFirms")
    ),
    state: v.optional(v.string()),
    stage: v.optional(v.string()),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let rows = await ctx.db.query(args.table).collect();
    if (args.state) rows = rows.filter((r: any) => (r.state ?? "").toLowerCase() === args.state!.toLowerCase());
    if (args.stage) rows = rows.filter((r: any) => (r.stage ?? "").toLowerCase() === args.stage!.toLowerCase());
    if (args.status) rows = rows.filter((r: any) => (r.status ?? "").toLowerCase() === args.status!.toLowerCase());
    return { count: rows.length };
  },
});

// Which of these ids still exist? Backs the sidebar's "Recently viewed"
// list, which lives in localStorage and would otherwise keep showing
// records that have since been deleted (dead links).
export const existingIds = query({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, { ids }) => {
    const found: string[] = [];
    for (const id of ids) {
      try {
        if (await ctx.db.get(id as any)) found.push(id);
      } catch {
        // Malformed/stale id that no longer parses — treat as gone.
      }
    }
    return found;
  },
});
