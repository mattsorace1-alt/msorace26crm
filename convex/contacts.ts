import { v } from "convex/values";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { cascadeOnContactDelete, developerAccountSiblings, newId } from "./helpers";

function lastContactedFrom(activityLog: Array<{ date: string; type: string }> | undefined) {
  const calls = (activityLog ?? []).filter((a) => a.type === "Call" || a.type === "Email");
  if (!calls.length) return undefined;
  return calls.reduce((latest, a) => (a.date > latest ? a.date : latest), calls[0].date);
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const contacts = await ctx.db.query("contacts").order("asc").collect();
    return await Promise.all(
      contacts.map(async (c) => {
        const company = c.companyId ? await ctx.db.get(c.companyId) : null;
        return { ...c, companyName: company?.name ?? "", lastContacted: lastContactedFrom(c.activityLog) };
      })
    );
  },
});

export const get = query({
  args: { id: v.id("contacts") },
  handler: async (ctx, { id }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return null;
    const company = contact.companyId ? await ctx.db.get(contact.companyId) : null;
    return { ...contact, companyName: company?.name ?? "" };
  },
});

// Email is a much more reliable duplicate signal than name (two different
// people can share a name; the same person rarely has two CRM records with
// the same email) — checked alongside name, not instead of it.
export const checkDuplicateName = query({
  args: { name: v.optional(v.string()), email: v.optional(v.string()) },
  handler: async (ctx, { name, email }) => {
    const n = name?.trim().toLowerCase();
    const e = email?.trim().toLowerCase();
    if (!n && !e) return false;
    const all = await ctx.db.query("contacts").collect();
    return all.some(
      (c) => (!!n && c.name.trim().toLowerCase() === n) || (!!e && (c.email ?? "").trim().toLowerCase() === e)
    );
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    companyId: v.id("accounts"), // required at creation (rule 7)
    tags: v.optional(v.array(v.string())),
    email: v.optional(v.string()),
    email2: v.optional(v.string()),
    phone: v.optional(v.string()),
    officePhone: v.optional(v.string()),
    website: v.optional(v.string()),
    linkedin: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    notes: v.optional(v.string()),
    developerTenants: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const company = await ctx.db.get(args.companyId);
    return await ctx.db.insert("contacts", {
      ...args,
      type: company?.type,
      company: company?.name,
      // Inherit the account's website if the contact isn't given one of
      // its own — matches the same auto-populate direction as type/company.
      website: args.website ?? company?.website,
      createdAt: new Date().toISOString(),
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("contacts"),
    name: v.optional(v.string()),
    companyId: v.optional(v.id("accounts")),
    type: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    email: v.optional(v.string()),
    email2: v.optional(v.string()),
    phone: v.optional(v.string()),
    officePhone: v.optional(v.string()),
    website: v.optional(v.string()),
    linkedin: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    notes: v.optional(v.string()),
    developerTenants: v.optional(v.array(v.string())),
    aiSummary: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    // If the account is changing, re-sync the cached company label + type
    // (rule 8: cached name goes stale — cascade-update on change).
    if (rest.companyId) {
      const company = await ctx.db.get(rest.companyId);
      await ctx.db.patch(id, { ...rest, company: company?.name, type: company?.type });
    } else {
      await ctx.db.patch(id, rest);
    }

    // Website syncs bidirectionally with the linked account, same pattern
    // as type/setType — push this edit up to the account. LinkedIn does
    // NOT sync: the account's LinkedIn is the company page, the contact's
    // is that person's own profile — two different URLs by design, not a
    // cached duplicate like website/type/company name.
    if (rest.website !== undefined) {
      const contact = await ctx.db.get(id);
      if (contact?.companyId) await ctx.db.patch(contact.companyId, { website: rest.website });
    }

    // Shared account-wide "Tenants This Developer Builds For" (see
    // developerAccountSiblings): every other contact at an account with a
    // Developer-tagged contact mirrors this field exactly.
    if (rest.developerTenants !== undefined) {
      const siblings = await developerAccountSiblings(ctx, id);
      for (const s of siblings) await ctx.db.patch(s._id, { developerTenants: rest.developerTenants });
    }
  },
});

// Type is synced bidirectionally with the linked account (BUILD_SPEC §1
// accounts.type): changing it on any linked contact updates the account and
// every sibling contact to match. This is the only way `type` should change.
export const setType = mutation({
  args: { id: v.id("contacts"), type: v.string() },
  handler: async (ctx, { id, type }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    await ctx.db.patch(id, { type });
    if (!contact.companyId) return;
    await ctx.db.patch(contact.companyId, { type });
    const siblings = await ctx.db
      .query("contacts")
      .withIndex("by_company", (q) => q.eq("companyId", contact.companyId))
      .collect();
    for (const s of siblings) if (s._id !== id) await ctx.db.patch(s._id, { type });
  },
});

export const remove = mutation({
  args: { id: v.id("contacts") },
  handler: async (ctx, { id }) => {
    await cascadeOnContactDelete(ctx, id);
    await ctx.db.delete(id);
  },
});

export const setCoords = mutation({
  args: { id: v.id("contacts"), lat: v.number(), lng: v.number() },
  handler: async (ctx, { id, lat, lng }) => {
    await ctx.db.patch(id, { lat, lng });
  },
});

// ---------- Notes log (Contact's own dated notes) ----------
export const addNote = mutation({
  args: { id: v.id("contacts"), subject: v.optional(v.string()), text: v.string() },
  handler: async (ctx, { id, subject, text }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    const notesLog = contact.notesLog ?? [];
    await ctx.db.patch(id, {
      notesLog: [...notesLog, { id: newId(), date: new Date().toISOString(), subject, text }],
      aiSummaryPending: true,
    });
    await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshContactSummary, { contactId: id });
  },
});

// Gathers what the AI Summary should be based on (convex/aiSummaries.ts) —
// kept in this file (not aiSummaries.ts, which is "use node" and can only
// contain actions) since it reads straight off this table.
export const getAiSummaryContext = internalQuery({
  args: { id: v.id("contacts") },
  handler: async (ctx, { id }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return null;
    const account = contact.companyId ? await ctx.db.get(contact.companyId) : null;
    const buyerNeed = await ctx.db
      .query("buyerNeeds")
      .withIndex("by_contact", (q) => q.eq("buyerContactId", id))
      .unique();
    return {
      name: contact.name,
      tags: contact.tags,
      notes: contact.notes,
      notesLog: (contact.notesLog ?? []).slice(-3).map((n) => n.text),
      developerTenants: contact.developerTenants,
      accountName: account?.name,
      accountWebsite: account?.website,
      buyerNeedText: buyerNeed?.buyerNeedText,
      buyerNeedGeography: buyerNeed?.geography,
      buyerNeedTypes: buyerNeed?.propertyTypes,
    };
  },
});

export const setAiSummary = internalMutation({
  args: { id: v.id("contacts"), summary: v.optional(v.string()) },
  handler: async (ctx, { id, summary }) => {
    const patch: Record<string, unknown> = { aiSummaryPending: false };
    if (summary !== undefined) patch.aiSummary = summary;
    await ctx.db.patch(id, patch);
  },
});

export const updateNote = mutation({
  args: { id: v.id("contacts"), noteId: v.string(), subject: v.optional(v.string()), text: v.string() },
  handler: async (ctx, { id, noteId, subject, text }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    const notesLog = (contact.notesLog ?? []).map((n) => (n.id === noteId ? { ...n, subject, text } : n));
    await ctx.db.patch(id, { notesLog });
  },
});

export const removeNote = mutation({
  args: { id: v.id("contacts"), noteId: v.string() },
  handler: async (ctx, { id, noteId }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    await ctx.db.patch(id, { notesLog: (contact.notesLog ?? []).filter((n) => n.id !== noteId) });
  },
});

// ---------- Activity feed (Task/Note/Call/Email icon buttons) ----------
export const addActivity = mutation({
  args: {
    id: v.id("contacts"),
    type: v.string(),
    subject: v.optional(v.string()),
    note: v.string(),
    // Both optional and only used by imports (e.g. Outlook sync): a real
    // historical timestamp instead of "now", and a source message id so
    // re-running an import can't double-log the same email.
    date: v.optional(v.string()),
    source: v.optional(v.string()),
    externalId: v.optional(v.string()),
  },
  handler: async (ctx, { id, type, subject, note, date, source, externalId }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    const activityLog = contact.activityLog ?? [];
    if (externalId && activityLog.some((a) => a.externalId === externalId)) return;
    await ctx.db.patch(id, {
      activityLog: [...activityLog, { id: newId(), date: date ?? new Date().toISOString(), type, subject, note, source, externalId }],
    });
  },
});

// Bulk logger for the Outlook email sync — matches the point of that
// workflow exactly (type is always "Email", source is always "Outlook"),
// so a sync run is one mutation call instead of one per matched email.
// Same externalId dedupe as addActivity, so re-running a sync over
// overlapping date ranges never double-logs.
export const importEmailActivity = mutation({
  args: {
    items: v.array(v.object({
      contactId: v.id("contacts"),
      subject: v.optional(v.string()),
      note: v.string(),
      date: v.string(),
      externalId: v.string(),
    })),
  },
  handler: async (ctx, { items }) => {
    let imported = 0;
    let skipped = 0;
    for (const item of items) {
      const contact = await ctx.db.get(item.contactId);
      if (!contact) { skipped++; continue; }
      const activityLog = contact.activityLog ?? [];
      if (activityLog.some((a) => a.externalId === item.externalId)) { skipped++; continue; }
      await ctx.db.patch(item.contactId, {
        activityLog: [
          ...activityLog,
          { id: newId(), date: item.date, type: "Email", subject: item.subject, note: item.note, source: "Outlook", externalId: item.externalId },
        ],
      });
      imported++;
    }
    return { imported, skipped };
  },
});

export const updateActivity = mutation({
  args: { id: v.id("contacts"), activityId: v.string(), subject: v.optional(v.string()), note: v.string() },
  handler: async (ctx, { id, activityId, subject, note }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    const activityLog = (contact.activityLog ?? []).map((a) => (a.id === activityId ? { ...a, subject, note } : a));
    await ctx.db.patch(id, { activityLog });
  },
});

export const removeActivity = mutation({
  args: { id: v.id("contacts"), activityId: v.string() },
  handler: async (ctx, { id, activityId }) => {
    const contact = await ctx.db.get(id);
    if (!contact) return;
    await ctx.db.patch(id, { activityLog: (contact.activityLog ?? []).filter((a) => a.id !== activityId) });
  },
});
