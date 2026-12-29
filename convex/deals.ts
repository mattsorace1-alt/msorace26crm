import { v } from "convex/values";
import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { cascadeOnDealDelete, crossPostNote, newId, lastContactedForContactOrAccount } from "./helpers";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

function deriveCapRate(noi: number | undefined, price: number | undefined) {
  if (!noi || !price) return undefined;
  return Math.round((noi / price) * 100 * 100) / 100;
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
    aiSummary: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...rest }) => {
    const patch: Record<string, unknown> = { ...rest };
    if ("price" in rest || "noi" in rest) {
      const deal = await ctx.db.get(id);
      const price = "price" in rest ? rest.price : deal?.price;
      const noi = "noi" in rest ? rest.noi : deal?.noi;
      patch.capRate = deriveCapRate(noi, price);
    }
    if ("listingExpiration" in rest || "targetClose" in rest || "dueDiligenceExpiration" in rest) {
      const deal = await ctx.db.get(id);
      const contactId = "contactId" in rest ? rest.contactId : deal?.contactId;
      const label = ("tenant" in rest ? rest.tenant : deal?.tenant) || deal?.property || deal?.address || "Property";
      if ("listingExpiration" in rest) {
        patch.listingExpirationTaskId = await syncDealDeadlineTask(
          ctx, deal?.listingExpirationTaskId, rest.listingExpiration, `Listing Expiration — ${label}`, contactId, id, "listing-expiration"
        );
      }
      if ("targetClose" in rest) {
        patch.targetCloseTaskId = await syncDealDeadlineTask(
          ctx, deal?.targetCloseTaskId, rest.targetClose, `Closing — ${label}`, contactId, id, "target-close"
        );
      }
      if ("dueDiligenceExpiration" in rest) {
        patch.dueDiligenceExpirationTaskId = await syncDealDeadlineTask(
          ctx, deal?.dueDiligenceExpirationTaskId, rest.dueDiligenceExpiration, `Due Diligence Expires — ${label}`, contactId, id, "due-diligence-expiration"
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

// Called by the PSA-reading action (convex/psaExtraction.ts) before/around
// its Anthropic call so the UI has something to show while that's in
// flight, and to record a clear reason when it can't finish (no API key
// yet, the PDF wasn't actually a PSA, or the call itself failed).
export const setPsaStatus = internalMutation({
  args: {
    dealId: v.id("deals"),
    status: v.string(),
    fileId: v.optional(v.id("files")), // only passed on the first ("pending") call
    error: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, status, fileId, error, notes }) => {
    const patch: Record<string, unknown> = { psaExtractionStatus: status, psaExtractionError: error, psaExtractionNotes: notes };
    if (fileId !== undefined) patch.psaFileId = fileId;
    await ctx.db.patch(dealId, patch);
  },
});

// Applies a successful PSA read: fills in Due Diligence Expiration and
// Target Close (both stay plain editable fields — this just pre-fills
// them, same as a human reading the contract would) and syncs their
// reminder tasks the same way a manual edit to either field would.
export const applyPsaExtraction = internalMutation({
  args: {
    dealId: v.id("deals"),
    dueDiligenceExpiration: v.optional(v.string()),
    closingDate: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, dueDiligenceExpiration, closingDate, notes }) => {
    const deal = await ctx.db.get(dealId);
    if (!deal) return;
    const label = deal.tenant || deal.property || deal.address || "Property";

    const dueDiligenceExpirationTaskId = await syncDealDeadlineTask(
      ctx, deal.dueDiligenceExpirationTaskId, dueDiligenceExpiration, `Due Diligence Expires — ${label}`, deal.contactId, dealId, "due-diligence-expiration"
    );
    const targetCloseTaskId = await syncDealDeadlineTask(
      ctx, deal.targetCloseTaskId, closingDate, `Closing — ${label}`, deal.contactId, dealId, "target-close"
    );

    await ctx.db.patch(dealId, {
      dueDiligenceExpiration,
      dueDiligenceExpirationTaskId,
      targetClose: closingDate,
      targetCloseTaskId,
      psaExtractionStatus: "done",
      psaExtractionError: undefined,
      psaExtractionNotes: notes,
    });
  },
});

// Called by the Lease-reading action (convex/leaseExtraction.ts) before/
// around its Anthropic call — same shape as setPsaStatus above.
export const setLeaseStatus = internalMutation({
  args: {
    dealId: v.id("deals"),
    status: v.string(),
    fileId: v.optional(v.id("files")),
    error: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, status, fileId, error, notes }) => {
    const patch: Record<string, unknown> = { leaseExtractionStatus: status, leaseExtractionError: error, leaseExtractionNotes: notes };
    if (fileId !== undefined) patch.leaseFileId = fileId;
    await ctx.db.patch(dealId, patch);
  },
});

// Applies a successful Lease read: fills in Lease Expiration, Base Rent,
// Escalations, and Renewal Options — all stay plain editable fields.
export const applyLeaseExtraction = internalMutation({
  args: {
    dealId: v.id("deals"),
    leaseExpiration: v.optional(v.string()),
    leaseBaseRent: v.optional(v.number()),
    leaseEscalations: v.optional(v.string()),
    leaseRenewalOptions: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, { dealId, leaseExpiration, leaseBaseRent, leaseEscalations, leaseRenewalOptions, notes }) => {
    await ctx.db.patch(dealId, {
      leaseExpiration,
      leaseBaseRent,
      leaseEscalations,
      leaseRenewalOptions,
      leaseExtractionStatus: "done",
      leaseExtractionError: undefined,
      leaseExtractionNotes: notes,
    });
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
    await ctx.db.patch(id, { notesLog: [...notesLog, { id: newId(), date: new Date().toISOString(), text }], aiSummaryPending: true });
    const label = deal.tenant || deal.property || deal.address || "Property";
    await crossPostNote(ctx, deal.contactId, text, `via ${label} (Property)`);
    await ctx.scheduler.runAfter(0, internal.aiSummaries.refreshDealSummary, { dealId: id });
  },
});

// Gathers what the AI Summary should be based on (convex/aiSummaries.ts).
export const getAiSummaryContext = internalQuery({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const deal = await ctx.db.get(id);
    if (!deal) return null;
    return {
      property: deal.property,
      tenant: deal.tenant,
      propertyType: deal.propertyType,
      subtype: deal.subtype,
      address: deal.address,
      city: deal.city,
      state: deal.state,
      stage: deal.stage,
      isListing: deal.isListing,
      price: deal.price,
      noi: deal.noi,
      capRate: deal.capRate,
      leaseExpiration: deal.leaseExpiration,
      leaseEscalations: deal.leaseEscalations,
      leaseRenewalOptions: deal.leaseRenewalOptions,
      dueDiligenceExpiration: deal.dueDiligenceExpiration,
      targetClose: deal.targetClose,
      notesLog: (deal.notesLog ?? []).slice(-3).map((n) => n.text),
    };
  },
});

export const setAiSummary = internalMutation({
  args: { id: v.id("deals"), summary: v.optional(v.string()) },
  handler: async (ctx, { id, summary }) => {
    const patch: Record<string, unknown> = { aiSummaryPending: false };
    if (summary !== undefined) patch.aiSummary = summary;
    await ctx.db.patch(id, patch);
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
