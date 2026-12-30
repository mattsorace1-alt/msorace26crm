import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { cascadeOnDealDelete, crossPostNote, newId, lastContactedForContactOrAccount } from "./helpers";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

function deriveCapRate(noi: number | undefined, price: number | undefined) {
  if (!noi || !price) return undefined;
  return Math.round((noi / price) * 100 * 100) / 100;
}

// Guards against malformed/incomplete date strings — <input type=date> can
// emit a partial or invalid value mid-edit, and this must never crash the
// mutation, just skip the derived calculation for that update.
function addDays(dateStr: string, days: number): string | undefined {
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDays(laterStr: string, earlierStr: string): number | undefined {
  const later = new Date(laterStr + "T00:00:00Z");
  const earlier = new Date(earlierStr + "T00:00:00Z");
  if (Number.isNaN(later.getTime()) || Number.isNaN(earlier.getTime())) return undefined;
  return Math.round((later.getTime() - earlier.getTime()) / 86400000);
}

// Keeps a Task in sync with one of a deal's deadline dates (listing
// expiration, due diligence expiration, target close) — created the first
// time a date is set, re-dated/re-labeled on every change, and cleared out
// entirely (task deleted) if the date is removed. One shared helper so all
// three deadlines behave identically.
async function syncDealDeadlineTask(
  ctx: MutationCtx,
  taskId: Id<"tasks"> | undefined,
  due: string | undefined,
  desc: string,
  contactId: Id<"contacts"> | undefined,
  dealId: Id<"deals">,
  source: string
): Promise<Id<"tasks"> | undefined> {
  if (!due) {
    if (taskId) await ctx.db.delete(taskId).catch(() => {});
    return undefined;
  }
  if (taskId) {
    const existing = await ctx.db.get(taskId);
    if (existing) {
      await ctx.db.patch(taskId, { due, desc, contactId, dealId, source });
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
    source,
    createdAt: new Date().toISOString(),
  });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const deals = await ctx.db.query("deals").order("desc").collect();
    return await Promise.all(
      deals.map(async (d) => ({
        ...d,
        lastContacted: await lastContactedForContactOrAccount(ctx, d.contactId, d.accountId),
      }))
    );
  },
});

export const get = query({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const deal = await ctx.db.get(id);
    if (!deal) return null;
    const contact = deal.contactId ? await ctx.db.get(deal.contactId) : null;
    const account = deal.accountId ? await ctx.db.get(deal.accountId) : null;
    return { ...deal, contactName: contact?.name ?? "", accountName: account?.name ?? "" };
  },
});

export const byContact = query({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) =>
    await ctx.db.query("deals").withIndex("by_contact", (q) => q.eq("contactId", contactId)).collect(),
});

export const byAccount = query({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) =>
    await ctx.db.query("deals").withIndex("by_account", (q) => q.eq("accountId", accountId)).collect(),
});

export const checkDuplicateAddress = query({
  args: { address: v.string(), excludeId: v.optional(v.id("deals")) },
  handler: async (ctx, { address, excludeId }) => {
    const a = address.trim().toLowerCase();
    if (!a) return false;
    const all = await ctx.db.query("deals").collect();
    return all.some((d) => d._id !== excludeId && (d.address ?? "").trim().toLowerCase() === a);
  },
});

export const create = mutation({
  args: {
    property: v.optional(v.string()),
    address: v.string(),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    yearBuilt: v.optional(v.number()),
    lotSize: v.optional(v.number()),
    buildingSize: v.optional(v.number()),
    tenant: v.optional(v.string()),
    franchisee: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    subtype: v.optional(v.string()),
    leaseType: v.optional(v.string()),
    leaseExpiration: v.optional(v.string()),
    dealType: v.optional(v.string()),
    stage: v.string(),
    side: v.optional(v.string()),
    targetClose: v.optional(v.string()),
    contactId: v.id("contacts"), // required (rule 6)
    accountId: v.id("accounts"), // required (rule 6)
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { notes, ...args }) => {
    const notesLog = notes?.trim() ? [{ id: newId(), date: new Date().toISOString(), text: notes.trim() }] : [];
    return await ctx.db.insert("deals", { ...args, notesLog, createdAt: new Date().toISOString() });
  },
});

export const update = mutation({
  args: {
    id: v.id("deals"),
    property: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    yearBuilt: v.optional(v.number()),
    lotSize: v.optional(v.number()),
    buildingSize: v.optional(v.number()),
    tenant: v.optional(v.string()),
    franchisee: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    subtype: v.optional(v.string()),
    leaseType: v.optional(v.string()),
    leaseExpiration: v.optional(v.string()),
    dealType: v.optional(v.string()),
    stage: v.optional(v.string()),
    side: v.optional(v.string()),
    targetClose: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    listingExpiration: v.optional(v.string()),
    price: v.optional(v.number()),
    noi: v.optional(v.number()),
    leaseTermAtListing: v.optional(v.string()),
    dueDiligenceExpiration: v.optional(v.string()),
    leaseBaseRent: v.optional(v.number()),
    leaseEscalations: v.optional(v.string()),
    leaseRenewalOptions: v.optional(v.string()),
    contractDate: v.optional(v.string()),
    ddPeriodDays: v.optional(v.number()),
    closingPeriodDays: v.optional(v.number()),
    earnestMoneyDeposit: v.optional(v.number()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const patch: Record<string, unknown> = { ...rest };
    if ("price" in rest || "noi" in rest) {
      const deal = await ctx.db.get(id);
      const price = "price" in rest ? rest.price : deal?.price;
      const noi = "noi" in rest ? rest.noi : deal?.noi;
      patch.capRate = deriveCapRate(noi, price);
    }

    const settingUnderContract = "stage" in rest && rest.stage === "Under Contract";
    const touchesDeadlines =
      "listingExpiration" in rest || "targetClose" in rest || "dueDiligenceExpiration" in rest ||
      "contractDate" in rest || "ddPeriodDays" in rest || "closingPeriodDays" in rest || settingUnderContract;

    if (touchesDeadlines) {
      const deal = await ctx.db.get(id);
      const contactId = "contactId" in rest ? rest.contactId : deal?.contactId;
      const label = ("tenant" in rest ? rest.tenant : deal?.tenant) || deal?.property || deal?.address || "Property";

      // Contract Date defaults to today the first time a deal goes Under
      // Contract (still freely editable afterward) — it anchors the DD
      // Period calculation below.
      let contractDate = "contractDate" in rest ? rest.contractDate : deal?.contractDate;
      if (settingUnderContract && !contractDate) contractDate = new Date().toISOString().slice(0, 10);

      // DD Period Length (days) <-> DD Expiration, anchored on Contract Date.
      let ddPeriodDays = "ddPeriodDays" in rest ? rest.ddPeriodDays : deal?.ddPeriodDays;
      let dueDiligenceExpiration = "dueDiligenceExpiration" in rest ? rest.dueDiligenceExpiration : deal?.dueDiligenceExpiration;
      if ("ddPeriodDays" in rest && rest.ddPeriodDays != null && contractDate) {
        dueDiligenceExpiration = addDays(contractDate, rest.ddPeriodDays);
      } else if ("dueDiligenceExpiration" in rest && rest.dueDiligenceExpiration && contractDate) {
        ddPeriodDays = diffDays(rest.dueDiligenceExpiration, contractDate);
      } else if ("contractDate" in rest && contractDate && ddPeriodDays != null) {
        dueDiligenceExpiration = addDays(contractDate, ddPeriodDays);
      }

      // Closing Period (days) <-> Closing Date, anchored on DD Expiration.
      let closingPeriodDays = "closingPeriodDays" in rest ? rest.closingPeriodDays : deal?.closingPeriodDays;
      let targetClose = "targetClose" in rest ? rest.targetClose : deal?.targetClose;
      if ("closingPeriodDays" in rest && rest.closingPeriodDays != null && dueDiligenceExpiration) {
        targetClose = addDays(dueDiligenceExpiration, rest.closingPeriodDays);
      } else if ("targetClose" in rest && rest.targetClose && dueDiligenceExpiration) {
        closingPeriodDays = diffDays(rest.targetClose, dueDiligenceExpiration);
      } else if (dueDiligenceExpiration && dueDiligenceExpiration !== deal?.dueDiligenceExpiration && closingPeriodDays != null) {
        targetClose = addDays(dueDiligenceExpiration, closingPeriodDays);
      }

      patch.contractDate = contractDate;
      patch.ddPeriodDays = ddPeriodDays;
      patch.dueDiligenceExpiration = dueDiligenceExpiration;
      patch.closingPeriodDays = closingPeriodDays;
      patch.targetClose = targetClose;

      if ("listingExpiration" in rest) {
        patch.listingExpirationTaskId = await syncDealDeadlineTask(
          ctx, deal?.listingExpirationTaskId, rest.listingExpiration, `Listing Expiration — ${label}`, contactId, id, "listing-expiration"
        );
      }
      if (targetClose !== deal?.targetClose) {
        patch.targetCloseTaskId = await syncDealDeadlineTask(
          ctx, deal?.targetCloseTaskId, targetClose, `Closing — ${label}`, contactId, id, "target-close"
        );
      }
      if (dueDiligenceExpiration !== deal?.dueDiligenceExpiration) {
        patch.dueDiligenceExpirationTaskId = await syncDealDeadlineTask(
          ctx, deal?.dueDiligenceExpirationTaskId, dueDiligenceExpiration, `Due Diligence Expires — ${label}`, contactId, id, "due-diligence-expiration"
        );
      }
    }
    await ctx.db.patch(id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const existing = await ctx.db.get(id);
    if (existing?.listingExpirationTaskId) await ctx.db.delete(existing.listingExpirationTaskId).catch(() => {});
    if (existing?.targetCloseTaskId) await ctx.db.delete(existing.targetCloseTaskId).catch(() => {});
    if (existing?.dueDiligenceExpirationTaskId) await ctx.db.delete(existing.dueDiligenceExpirationTaskId).catch(() => {});
    await cascadeOnDealDelete(ctx, id);
    await ctx.db.delete(id);
  },
});

// Bulk CSV import (e.g. a Crexi "My Listings" export) — one contact/account
// picked at import time gets applied to every row (every deal requires both,
// rule 6), and every row lands pre-flagged isListing + "Listed - On Market"
// since the whole point of this path is pulling in already-active listings.
// Duplicate addresses (against existing deals, and within the same CSV) are
// silently skipped rather than erroring the whole batch.
export const bulkImport = mutation({
  args: {
    contactId: v.id("contacts"),
    accountId: v.id("accounts"),
    rows: v.array(
      v.object({
        address: v.string(),
        property: v.optional(v.string()),
        city: v.optional(v.string()),
        state: v.optional(v.string()),
        zip: v.optional(v.string()),
        tenant: v.optional(v.string()),
        propertyType: v.optional(v.string()),
        subtype: v.optional(v.string()),
        yearBuilt: v.optional(v.number()),
        lotSize: v.optional(v.number()),
        buildingSize: v.optional(v.number()),
        leaseType: v.optional(v.string()),
        leaseExpiration: v.optional(v.string()),
        price: v.optional(v.number()),
        noi: v.optional(v.number()),
        listingExpiration: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, { contactId, accountId, rows }) => {
    const existing = await ctx.db.query("deals").collect();
    const seenAddresses = new Set(existing.map((d) => (d.address ?? "").trim().toLowerCase()).filter(Boolean));

    let created = 0;
    const skipped: string[] = [];
    for (const row of rows) {
      const address = row.address.trim();
      const key = address.toLowerCase();
      if (!address || seenAddresses.has(key)) {
        if (address) skipped.push(address);
        continue;
      }
      seenAddresses.add(key);
      await ctx.db.insert("deals", {
        property: row.property,
        address,
        city: row.city,
        state: row.state,
        zip: row.zip,
        yearBuilt: row.yearBuilt,
        lotSize: row.lotSize,
        buildingSize: row.buildingSize,
        tenant: row.tenant,
        propertyType: row.propertyType,
        subtype: row.subtype,
        leaseType: row.leaseType,
        leaseExpiration: row.leaseExpiration,
        stage: "Listed - On Market",
        contactId,
        accountId,
        isListing: true,
        price: row.price,
        noi: row.noi,
        capRate: deriveCapRate(row.noi, row.price),
        listingExpiration: row.listingExpiration,
        notesLog: [],
        createdAt: new Date().toISOString(),
      });
      created++;
    }
    return { created, skipped };
  },
});

export const setCoords = mutation({
  args: { id: v.id("deals"), lat: v.number(), lng: v.number() },
  handler: async (ctx, { id, lat, lng }) => {
    await ctx.db.patch(id, { lat, lng });
  },
});

// "Create Listing" action — flips isListing on and snapshots the lease term
// at that moment (frozen after, editable/overridable at creation only).
export const createListing = mutation({
  args: {
    id: v.id("deals"),
    listingExpiration: v.optional(v.string()),
    leaseExpiration: v.optional(v.string()),
    price: v.optional(v.number()),
    noi: v.optional(v.number()),
    leaseTermAtListing: v.optional(v.string()),
  },
  handler: async (ctx, { id, price, noi, ...rest }) => {
    const deal = await ctx.db.get(id);
    const finalPrice = price ?? deal?.price;
    const finalNoi = noi ?? deal?.noi;
    const label = deal?.tenant || deal?.property || deal?.address || "Property";
    const listingExpirationTaskId = await syncDealDeadlineTask(
      ctx, deal?.listingExpirationTaskId, rest.listingExpiration, `Listing Expiration — ${label}`, deal?.contactId, id, "listing-expiration"
    );
    await ctx.db.patch(id, {
      isListing: true,
      price: finalPrice,
      noi: finalNoi,
      capRate: deriveCapRate(finalNoi, finalPrice),
      ...rest,
      listingExpirationTaskId,
    });
  },
});

// ---------- Dated notes log (cross-posts to linked contact, rule 10) ----------
export const addNote = mutation({
  args: { id: v.id("deals"), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const deal = await ctx.db.get(id);
    if (!deal || !text.trim()) return;
    const notesLog = deal.notesLog ?? [];
    await ctx.db.patch(id, { notesLog: [...notesLog, { id: newId(), date: new Date().toISOString(), text }] });
    const label = deal.tenant || deal.property || deal.address || "Property";
    await crossPostNote(ctx, deal.contactId, text, `via ${label} (Property)`);
  },
});

export const updateNote = mutation({
  args: { id: v.id("deals"), noteId: v.string(), text: v.string() },
  handler: async (ctx, { id, noteId, text }) => {
    const deal = await ctx.db.get(id);
    if (!deal) return;
    const existing = (deal.notesLog ?? []).find((n) => n.id === noteId);
    const changed = existing && existing.text !== text;
    await ctx.db.patch(id, { notesLog: (deal.notesLog ?? []).map((n) => (n.id === noteId ? { ...n, text } : n)) });
    if (changed) {
      const label = deal.tenant || deal.property || deal.address || "Property";
      await crossPostNote(ctx, deal.contactId, text, `via ${label} (Property)`);
    }
  },
});

export const removeNote = mutation({
  args: { id: v.id("deals"), noteId: v.string() },
  handler: async (ctx, { id, noteId }) => {
    const deal = await ctx.db.get(id);
    if (!deal) return;
    await ctx.db.patch(id, { notesLog: (deal.notesLog ?? []).filter((n) => n.id !== noteId) });
  },
});
