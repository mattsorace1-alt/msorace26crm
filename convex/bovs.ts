import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { crossPostNote, lastContactedForContact } from "./helpers";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

const SIX_MONTHS_MS = 1000 * 60 * 60 * 24 * 182;
const FOLLOW_UP_DAYS = 7;

// Accepts either a plain date ("YYYY-MM-DD", from InlineDate) or a full ISO
// timestamp (createdAt) — both are normalized to a date before adding days,
// so a malformed/partial value never crashes the mutation.
function addDays(dateStr: string, days: number): string | undefined {
  const d = new Date(dateStr.slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// "Who this is for" — the broker wants the contact + property right in the
// task list, not the bare word "BOV".
async function bovFollowUpLabel(
  ctx: MutationCtx,
  contactId: Id<"contacts"> | undefined,
  deal: Doc<"deals"> | null
): Promise<string> {
  const contact = contactId ? await ctx.db.get(contactId) : null;
  const property = deal ? [deal.tenant, deal.address].filter(Boolean).join(" - ") || undefined : undefined;
  const name = contact?.name;
  if (name && property) return `${name} — ${property}`;
  if (name) return name;
  if (property) return property;
  return "BOV";
}

async function syncFollowUpTask(
  ctx: MutationCtx,
  taskId: Id<"tasks"> | undefined,
  due: string | undefined,
  desc: string,
  contactId: Id<"contacts"> | undefined,
  dealId: Id<"deals">
): Promise<Id<"tasks"> | undefined> {
  if (!due) return taskId;
  if (taskId) {
    const existing = await ctx.db.get(taskId);
    if (existing) {
      await ctx.db.patch(taskId, { due, desc, contactId, dealId });
      return taskId;
    }
  }
  return await ctx.db.insert("tasks", {
    desc,
    due,
    priority: "Medium",
    done: false,
    contactId,
    dealId,
    createdAt: new Date().toISOString(),
  });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const bovs = await ctx.db.query("bovs").order("desc").collect();
    return await Promise.all(
      bovs.map(async (b) => {
        const deal = await ctx.db.get(b.dealId);
        const contact = b.contactId ? await ctx.db.get(b.contactId) : null;
        const account = b.accountId ? await ctx.db.get(b.accountId) : null;
        return {
          ...b, deal, contactName: contact?.name ?? "", accountName: account?.name ?? "",
          lastContacted: await lastContactedForContact(ctx, b.contactId),
        };
      })
    );
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) =>
    await ctx.db.query("bovs").withIndex("by_contact", (q) => q.eq("contactId", contactId)).collect(),
});

export const byAccount = query({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) =>
    await ctx.db.query("bovs").withIndex("by_account", (q) => q.eq("accountId", accountId)).collect(),
});

export const byDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const rows = await ctx.db.query("bovs").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
    return await Promise.all(
      rows.map(async (b) => {
        const contact = b.contactId ? await ctx.db.get(b.contactId) : null;
        return { ...b, contactName: contact?.name ?? "" };
      })
    );
  },
});

// Duplicate guard: block a second BOV for the same deal within 6 months.
export const checkRecentDuplicate = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const existing = await ctx.db.query("bovs").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
    const cutoff = Date.now() - SIX_MONTHS_MS;
    return existing.some((b) => {
      const ts = b.datePresented ? new Date(b.datePresented).getTime() : new Date(b.createdAt).getTime();
      return ts >= cutoff;
    });
  },
});

export const create = mutation({
  args: {
    dealId: v.id("deals"),
    datePresented: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, ...rest }) => {
    const deal = await ctx.db.get(dealId);
    const id = await ctx.db.insert("bovs", {
      dealId,
      contactId: deal?.contactId,
      accountId: deal?.accountId,
      ...rest,
      createdAt: new Date().toISOString(),
    });
    if (rest.notes) await crossPostNote(ctx, deal?.contactId, rest.notes, "via BOV/Proposal");

    // Auto-generate a follow-up reminder — anchored to when it was actually
    // presented if known yet, otherwise to today (re-anchored later in
    // update() once datePresented gets filled in).
    const due = addDays(rest.datePresented ?? new Date().toISOString(), FOLLOW_UP_DAYS);
    const label = await bovFollowUpLabel(ctx, deal?.contactId, deal);
    const followUpTaskId = await syncFollowUpTask(ctx, undefined, due, `Follow up on BOV — ${label}`, deal?.contactId, dealId);
    await ctx.db.patch(id, { followUpTaskId });

    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("bovs"),
    datePresented: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const existing = await ctx.db.get(id);
    if (!existing) return;
    await ctx.db.patch(id, rest);
    if (rest.notes && rest.notes !== existing.notes) {
      await crossPostNote(ctx, existing.contactId, rest.notes, "via BOV/Proposal");
    }

    const anchor = ("datePresented" in rest ? rest.datePresented : existing.datePresented) ?? existing.createdAt;
    const due = addDays(anchor, FOLLOW_UP_DAYS);
    const deal = await ctx.db.get(existing.dealId);
    const label = await bovFollowUpLabel(ctx, existing.contactId, deal);
    const followUpTaskId = await syncFollowUpTask(
      ctx, existing.followUpTaskId, due, `Follow up on BOV — ${label}`, existing.contactId, existing.dealId
    );
    if (followUpTaskId !== existing.followUpTaskId) {
      await ctx.db.patch(id, { followUpTaskId });
    }
  },
});

export const remove = mutation({
  args: { id: v.id("bovs") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (existing?.followUpTaskId) await ctx.db.delete(existing.followUpTaskId).catch(() => {});
    await ctx.db.delete(id);
  },
});
