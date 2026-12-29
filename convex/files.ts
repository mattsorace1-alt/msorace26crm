import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";

// Client calls this first to get a short-lived URL it can POST the file to directly.
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

// After the browser uploads the file bytes to that URL, it calls this with the
// storageId it got back, to record the file against a property or contact.
export const saveFile = mutation({
  args: {
    storageId: v.id("_storage"),
    name: v.string(),
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("files", args);
  },
});

export const get = query({
  args: { id: v.id("files") },
  handler: async (ctx, { id }) => {
    const file = await ctx.db.get(id);
    if (!file) return null;
    return { ...file, url: await ctx.storage.getUrl(file.storageId) };
  },
});

export const listForDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const files = await ctx.db
      .query("files")
      .withIndex("by_deal", (q) => q.eq("dealId", dealId))
      .collect();
    return await Promise.all(
      files.map(async (f) => ({ ...f, url: await ctx.storage.getUrl(f.storageId) }))
    );
  },
});

export const listForContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) => {
    const files = await ctx.db
      .query("files")
      .withIndex("by_contact", (q) => q.eq("contactId", contactId))
      .collect();
    return await Promise.all(
      files.map(async (f) => ({ ...f, url: await ctx.storage.getUrl(f.storageId) }))
    );
  },
});

export const listForAccount = query({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) => {
    const files = await ctx.db
      .query("files")
      .withIndex("by_account", (q) => q.eq("accountId", accountId))
      .collect();
    return await Promise.all(
      files.map(async (f) => ({ ...f, url: await ctx.storage.getUrl(f.storageId) }))
    );
  },
});

export const remove = mutation({
  args: { id: v.id("files") },
  handler: async (ctx, { id }) => {
    const file = await ctx.db.get(id);
    if (file) await ctx.storage.delete(file.storageId);
    await ctx.db.delete(id);
  },
});

// Written by the generic file-summary action (convex/fileSummary.ts), called
// right after every PDF/image upload — a quick "what is this" read for
// documents with no dedicated extractor (BOVs, LOIs, title reports, rent
// rolls, etc).
export const setAiSummary = internalMutation({
  args: {
    fileId: v.id("files"),
    status: v.string(),
    summary: v.optional(v.string()),
  },
  handler: async (ctx, { fileId, status, summary }) => {
    await ctx.db.patch(fileId, { aiSummaryStatus: status, aiSummary: summary });
  },
});
