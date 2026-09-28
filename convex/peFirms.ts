import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("peFirms").order("desc").collect();
    return await Promise.all(
      rows.map(async (r) => ({ ...r, contact: r.contactId ? await ctx.db.get(r.contactId) : null }))
    );
  },
});

export const create = mutation({
  args: {
    firmName: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")),
    investmentFocus: v.optional(v.string()),
    geography: v.optional(v.string()),
    fundSize: v.optional(v.string()),
    lastContactDate: v.optional(v.string()),
    status: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => await ctx.db.insert("peFirms", { ...args, createdAt: new Date().toISOString() }),
});

export const update = mutation({
  args: {
    id: v.id("peFirms"),
    firmName: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")),
    investmentFocus: v.optional(v.string()),
    geography: v.optional(v.string()),
    fundSize: v.optional(v.string()),
    lastContactDate: v.optional(v.string()),
    status: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, rest);
  },
});

export const remove = mutation({
  args: { id: v.id("peFirms") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});
