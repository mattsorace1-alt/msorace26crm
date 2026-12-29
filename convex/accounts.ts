import { v } from "convex/values";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { cascadeOnAccountDelete, newId, lastContactedForContactOrAccount } from "./helpers";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const accounts = await ctx.db.query("accounts").order("asc").collect();
    return await Promise.all(
      accounts.map(async (a) => {
        const contacts = await ctx.db
          .query("contacts")
          .withIndex("by_company", (q) => q.eq("companyId", a._id))
          .collect();
        return {
          ...a,
          contactNames: contacts.map((c) => c.name),
          lastContacted: await lastContactedForContactOrAccount(ctx, undefined, a._id),
        };
      })
    );
  },
});

export const get = query({
  args: { id: v.id("accounts") },
  handler: async (ctx, { id }) => await ctx.db.get(id),
});

export const contactsFor = query({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) => {
    return await ctx.db
      .query("contacts")
      .withIndex("by_company", (q) => q.eq("companyId", accountId))
      .collect();
  },
});

export const checkDuplicateName = query({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const n = name.trim().toLowerCase();
    if (!n) return false;
    const all = await ctx.db.query("accounts").collect();
    return all.some((a) => a.name.trim().toLowerCase() === n);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    linkedin: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    summary: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => await ctx.db.insert("accounts", { ...args, createdAt: new Date().toISOString() }),
});

// `type` is intentionally not accepted here — it is read-only in the UI and
// only ever changes via contacts.setType (rule 8/§1 accounts.type).
export const update = mutation({
  args: {
    id: v.id("accounts"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    linkedin: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    summary: v.optional(v.string()),
    notes: v.optional(v.string()),
    aiSummary: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, rest);
    // Renaming an account cascade-updates every linked contact's cached
    // company label (rule 8). Website syncs down the same way. LinkedIn
    // does NOT cascade: the account's LinkedIn is the company page, each
    // contact's is that person's own profile — different URLs by design.
    if (rest.name || rest.website !== undefined) {
      const contacts = await ctx.db
        .query("contacts")
        .withIndex("by_company", (q) => q.eq("companyId", id))
        .collect();
      for (const c of contacts) {
        const patch: { company?: string; website?: string } = {};
        if (rest.name) patch.company = rest.name;
        if (rest.website !== undefined) patch.website = rest.website;
        await ctx.db.patch(c._id, patch);
      }
    }
    if (rest.summary !== undefined) {
      await ctx.db.patch(id, { aiSummaryPending: true });
      await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshAccountSummary, { accountId: id });
    }
  },
});

export const remove = mutation({
  args: { id: v.id("accounts") },
  handler: async (ctx, { id }) => {
    await cascadeOnAccountDelete(ctx, id);
    await ctx.db.delete(id);
  },
});

export const setCoords = mutation({
  args: { id: v.id("accounts"), lat: v.number(), lng: v.number() },
  handler: async (ctx, { id, lat, lng }) => {
    await ctx.db.patch(id, { lat, lng });
  },
});

// Account Summary / notes log — cross-posts to the account's own linked
// contacts is not applicable (accounts don't have a single linked contact),
// but per rule 10 an Account's note cross-posts to contact activity only
// when the note is attached to a *specific* contact context elsewhere
// (Property, BOV, Exchange). The account's own notesLog stays local.
export const addNote = mutation({
  args: { id: v.id("accounts"), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const account = await ctx.db.get(id);
    if (!account) return;
    const notesLog = account.notesLog ?? [];
    await ctx.db.patch(id, {
      notesLog: [...notesLog, { id: newId(), date: new Date().toISOString(), text }],
      aiSummaryPending: true,
    });
    await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshAccountSummary, { accountId: id });
  },
});

// Gathers what the AI Summary should be based on (convex/aiSummaries.ts).
export const getAiSummaryContext = internalQuery({
  args: { id: v.id("accounts") },
  handler: async (ctx, { id }) => {
    const account = await ctx.db.get(id);
    if (!account) return null;
    const contacts = await ctx.db
      .query("contacts")
      .withIndex("by_company", (q) => q.eq("companyId", id))
      .collect();
    const buyerNeeds = await Promise.all(
      contacts.map((c) =>
        ctx.db.query("buyerNeeds").withIndex("by_contact", (q) => q.eq("buyerContactId", c._id)).unique()
      )
    );
    return {
      name: account.name,
      summary: account.summary,
      notesLog: (account.notesLog ?? []).slice(-3).map((n) => n.text),
      website: account.website,
      contactNames: contacts.map((c) => c.name),
      buyerNeedTexts: buyerNeeds.filter((b) => b?.buyerNeedText).map((b) => b!.buyerNeedText),
    };
  },
});

export const setAiSummary = internalMutation({
  args: { id: v.id("accounts"), summary: v.optional(v.string()) },
  handler: async (ctx, { id, summary }) => {
    const patch: Record<string, unknown> = { aiSummaryPending: false };
    if (summary !== undefined) patch.aiSummary = summary;
    await ctx.db.patch(id, patch);
  },
});

export const updateNote = mutation({
  args: { id: v.id("accounts"), noteId: v.string(), text: v.string() },
  handler: async (ctx, { id, noteId, text }) => {
    const account = await ctx.db.get(id);
    if (!account) return;
    await ctx.db.patch(id, { notesLog: (account.notesLog ?? []).map((n) => (n.id === noteId ? { ...n, text } : n)) });
  },
});

export const removeNote = mutation({
  args: { id: v.id("accounts"), noteId: v.string() },
  handler: async (ctx, { id, noteId }) => {
    const account = await ctx.db.get(id);
    if (!account) return;
    await ctx.db.patch(id, { notesLog: (account.notesLog ?? []).filter((n) => n.id !== noteId) });
  },
});
