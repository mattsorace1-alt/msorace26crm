import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { crossPostNote, lastContactedForContact } from "./helpers";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

// Guards against malformed/incomplete date strings — <input type=date>
// can emit a partial or invalid value mid-edit, and this must never crash
// the mutation, just skip the derived calculation for that update.
function addDays(dateStr: string, days: number): string | undefined {
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Builds the "who this is for" half of an auto-generated task's desc — the
// broker wants the contact's name right in the task list, not just the
// property (or worse, the literal fallback string "1031 Exchange"), since
// that's the whole point of a reminder: knowing who to call without opening
// the exchange record first.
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

async function syncDeadlineTask(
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

// Flags an exchange as at-risk of blowing a 1031 deadline: the ID window or
// close window is closing in fast and the corresponding property/date isn't
// locked in yet. Closed/failed exchanges are done deals either way, so
// they're excluded regardless of dates.
const AT_RISK_DAYS_45 = 10;
const AT_RISK_DAYS_180 = 14;

function exchangeAtRisk(r: {
  status: string;
  deadline45?: string;
  deadline180?: string;
  replacementProperty?: string;
  replacementCloseDate?: string;
}): { atRisk: boolean; atRiskReason?: string } {
  if (r.status.startsWith("Closed") || r.status.startsWith("Failed")) return { atRisk: false };
  const today = new Date().toISOString().slice(0, 10);
  const cutoff45 = addDays(today, AT_RISK_DAYS_45);
  const cutoff180 = addDays(today, AT_RISK_DAYS_180);

  if (r.deadline45 && !r.replacementProperty && cutoff45 && r.deadline45 <= cutoff45) {
    return { atRisk: true, atRiskReason: "45-day ID deadline is close — no replacement property identified" };
  }
  if (r.deadline180 && !r.replacementCloseDate && cutoff180 && r.deadline180 <= cutoff180) {
    return { atRisk: true, atRiskReason: "180-day close deadline is close — no closing date set" };
  }
  return { atRisk: false };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("exchanges").order("desc").collect();
    return await Promise.all(
      rows.map(async (r) => {
        const contact = r.clientContactId ? await ctx.db.get(r.clientContactId) : null;
        return {
          ...r,
          contactName: contact?.name ?? "",
          lastContacted: await lastContactedForContact(ctx, r.clientContactId),
          lat: contact?.lat,
          lng: contact?.lng,
          ...exchangeAtRisk(r),
        };
      })
    );
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) =>
    await ctx.db.query("exchanges").withIndex("by_contact", (q) => q.eq("clientContactId", contactId)).collect(),
});

export const create = mutation({
  args: {
    clientContactId: v.optional(v.id("contacts")),
    debtAmount: v.optional(v.number()),
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    relinquishedProperty: v.optional(v.string()),
    relinquishedPrice: v.optional(v.number()),
    relinquishedCloseDate: v.optional(v.string()),
    replacementProperty: v.optional(v.string()),
    replacementPrice: v.optional(v.number()),
    replacementCloseDate: v.optional(v.string()),
    deadline45: v.optional(v.string()),
    status: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let deadline45 = args.deadline45;
    if (!deadline45 && args.relinquishedCloseDate) deadline45 = addDays(args.relinquishedCloseDate, 45);
    const deadline180 = deadline45 ? addDays(deadline45, 135) : undefined;

    const id = await ctx.db.insert("exchanges", {
      ...args,
      deadline45,
      deadline180,
      createdAt: new Date().toISOString(),
    });

    const label = await contactAndPropertyLabel(ctx, args.clientContactId, args.relinquishedProperty, "1031 Exchange");
    const deadline45TaskId = await syncDeadlineTask(ctx, undefined, deadline45, `45-Day ID Period — ${label}`, args.clientContactId);
    const deadline180TaskId = await syncDeadlineTask(ctx, undefined, deadline180, `180-Day Deadline — ${label}`, args.clientContactId);
    await ctx.db.patch(id, { deadline45TaskId, deadline180TaskId });

    if (args.notes) await crossPostNote(ctx, args.clientContactId, args.notes, "via Active 1031 Exchange");
    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("exchanges"),
    clientContactId: v.optional(v.id("contacts")),
    debtAmount: v.optional(v.number()),
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    relinquishedProperty: v.optional(v.string()),
    relinquishedPrice: v.optional(v.number()),
    relinquishedCloseDate: v.optional(v.string()),
    replacementProperty: v.optional(v.string()),
    replacementPrice: v.optional(v.number()),
    replacementCloseDate: v.optional(v.string()),
    deadline45: v.optional(v.string()),
    status: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const existing = await ctx.db.get(id);
    if (!existing) return;

    const patch: Record<string, unknown> = { ...rest };

    // The broker fills in whichever date the client actually gave them —
    // sometimes just the downleg close date, sometimes just the 45-day ID
    // deadline — and expects every other date to recalculate from that one
    // edit, in either direction. So: editing the close date (without also
    // setting deadline45 in this same call) re-derives deadline45 from it
    // (close date + 45), even overwriting a previously-set value; editing
    // deadline45 directly (without also setting the close date) re-derives
    // the close date from IT instead (deadline45 - 45). Either way,
    // deadline180 is always re-derived from whichever deadline45 this
    // patch ends up with (deadline45 + 135, i.e. close date + 180).
    let deadline45 = "deadline45" in rest ? rest.deadline45 : existing.deadline45;
    if (!("deadline45" in rest) && rest.relinquishedCloseDate) {
      deadline45 = addDays(rest.relinquishedCloseDate, 45);
      patch.deadline45 = deadline45;
    } else if (!("relinquishedCloseDate" in rest) && rest.deadline45) {
      patch.relinquishedCloseDate = addDays(rest.deadline45, -45);
    }
    const deadline180 = deadline45 ? addDays(deadline45, 135) : undefined;
    patch.deadline180 = deadline180;

    await ctx.db.patch(id, patch);

    const contactId = "clientContactId" in rest ? rest.clientContactId : existing.clientContactId;
    const label = await contactAndPropertyLabel(
      ctx, contactId, "relinquishedProperty" in rest ? rest.relinquishedProperty : existing.relinquishedProperty, "1031 Exchange"
    );
    const deadline45TaskId = await syncDeadlineTask(ctx, existing.deadline45TaskId, deadline45, `45-Day ID Period — ${label}`, contactId);
    const deadline180TaskId = await syncDeadlineTask(ctx, existing.deadline180TaskId, deadline180, `180-Day Deadline — ${label}`, contactId);
    if (deadline45TaskId !== existing.deadline45TaskId || deadline180TaskId !== existing.deadline180TaskId) {
      await ctx.db.patch(id, { deadline45TaskId, deadline180TaskId });
    }

    if (rest.notes && rest.notes !== existing.notes) {
      await crossPostNote(ctx, contactId, rest.notes, "via Active 1031 Exchange");
    }
  },
});

export const remove = mutation({
  args: { id: v.id("exchanges") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (existing?.deadline45TaskId) await ctx.db.delete(existing.deadline45TaskId).catch(() => {});
    if (existing?.deadline180TaskId) await ctx.db.delete(existing.deadline180TaskId).catch(() => {});
    await ctx.db.delete(id);
  },
});
