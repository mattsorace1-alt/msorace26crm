import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("tasks").order("desc").collect(),
});

export const create = mutation({
  args: {
    desc: v.string(),
    due: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    dueTimeEnd: v.optional(v.string()),
    priority: v.string(),
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    notes: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
  },
  handler: async (ctx, args) =>
    await ctx.db.insert("tasks", { ...args, done: false, createdAt: new Date().toISOString() }),
});

export const update = mutation({
  args: {
    id: v.id("tasks"),
    desc: v.optional(v.string()),
    due: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    dueTimeEnd: v.optional(v.string()),
    priority: v.optional(v.string()),
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    notes: v.optional(v.string()),
    done: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, ...rest }) => {
    await ctx.db.patch(id, rest);
  },
});

export const toggleDone = mutation({
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    const task = await ctx.db.get(id);
    if (!task) return;
    const done = !task.done;
    await ctx.db.patch(id, { done, doneAt: done ? new Date().toISOString() : undefined });
  },
});

export const remove = mutation({
  args: { id: v.id("tasks") },
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
  },
});
