import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { crossPostNote, lastContactedForContact } from "./helpers";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

// Same reasoning as exchanges.ts's copy — the broker wants the contact's
// name in the task desc, not just the property or the bare fallback string.
async function contactAndPropertyLabel(
  ctx: MutationCtx,
  contactId: Id<"contacts"> | undefined,
  property: string | undefined,
  fallback: string
): Promise<string> {
  const contact = contactId ? await ctx.db.get(contactId) : null;
  const name = contact?.name;
  if (name && property) return `${name} — ${property}`;
  if (name) return name;
  if (property) return property;
  return fallback;
}

async function syncFollowUpTask(
  ctx: MutationCtx,
  taskId: Id<"tasks"> | undefined,
  due: string | undefined,
  desc: string,
  contactId: Id<"contacts"> | undefined
): Promise<Id<"tasks"> | undefined> {
  if (!due) return taskId;
  if (taskId) {
    const existing = await ctx.db.get(taskId);
    if (existing) {
      await ctx.db.patch(taskId, { due, desc, contactId });
      return taskId;
    }
  }
  return await ctx.db.insert("tasks", {
    desc,
    due,
    priority: "Medium",
    done: false,
    contactId,
    createdAt: new Date().toISOString(),
  });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("upcomingExchanges").order("desc").collect();
    return await Promise.all(
      rows.map(async (r) => {
        const contact = r.clientContactId ? await ctx.db.get(r.clientContactId) : null;
        return {
          ...r,
          contactName: contact?.name ?? "",
          lastContacted: await lastContactedForContact(ctx, r.clientContactId),
          lat: contact?.lat,
          lng: contact?.lng,
        };
      })
    );
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) =>
    await ctx.db.query("upcomingExchanges").withIndex("by_contact", (q) => q.eq("clientContactId", contactId)).collect(),
});

export const create = mutation({
  args: {
    clientContactId: v.optional(v.id("contacts")),
    property: v.optional(v.string()),
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    debtAmount: v.optional(v.number()),
    expectedTiming: v.optional(v.string()),
    status: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("upcomingExchanges", { ...args, createdAt: new Date().toISOString() });
    const label = await contactAndPropertyLabel(ctx, args.clientContactId, args.property, "Upcoming 1031 Exchange");
    const expectedTimingTaskId = await syncFollowUpTask(
      ctx, undefined, args.expectedTiming, `Follow up: expected downleg sale — ${label}`, args.clientContactId
    );
    await ctx.db.patch(id, { expectedTimingTaskId });
    if (args.notes) await crossPostNote(ctx, args.clientContactId, args.notes, "via Upcoming 1031 Exchange");
    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("upcomingExchanges"),
    clientContactId: v.optional(v.id("contacts")),
    property: v.optional(v.string()),
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    debtAmount: v.optional(v.number()),
    expectedTiming: v.optional(v.string()),
    status: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const existing = await ctx.db.get(id);
    if (!existing) return;
    await ctx.db.patch(id, rest);

    const contactId = "clientContactId" in rest ? rest.clientContactId : existing.clientContactId;
    const expectedTiming = "expectedTiming" in rest ? rest.expectedTiming : existing.expectedTiming;
    const label = await contactAndPropertyLabel(
      ctx, contactId, "property" in rest ? rest.property : existing.property, "Upcoming 1031 Exchange"
    );
    const expectedTimingTaskId = await syncFollowUpTask(
      ctx, existing.expectedTimingTaskId, expectedTiming, `Follow up: expected downleg sale — ${label}`, contactId
    );
    if (expectedTimingTaskId !== existing.expectedTimingTaskId) {
      await ctx.db.patch(id, { expectedTimingTaskId });
    }

    if (rest.notes && rest.notes !== existing.notes) {
      await crossPostNote(ctx, contactId, rest.notes, "via Upcoming 1031 Exchange");
    }
  },
});

export const remove = mutation({
  args: { id: v.id("upcomingExchanges") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (existing?.expectedTimingTaskId) await ctx.db.delete(existing.expectedTimingTaskId).catch(() => {});
    await ctx.db.delete(id);
  },
});
