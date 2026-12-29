// Shared helpers used across mutations: cascade-delete / referential
// integrity (BUILD_SPEC §0 rule 3) and cross-posting notes to a linked
// contact's activity feed (rule 10). Not exposed as Convex functions
// themselves — imported into the entity mutation files.
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

type Ctx = MutationCtx;

export function newId(): string {
  return crypto.randomUUID();
}

// Properties with no single tenant ("Multi-Tenant" as Concept) have nothing
// meaningful to headline by name — the Property Description carries the
// actual identity instead. Mirrors lib/dealDisplay.ts (duplicated because
// Convex functions can't use the "@/lib" Next.js path alias).
export function dealTitle(d: { tenant?: string | null; property?: string | null }): string {
  return (d.tenant === "Multi-Tenant" ? d.property : d.tenant) || "Untitled";
}

// "Last Contacted" = most recent Call or Email logged against a contact —
// used on Properties, BOVs, Exchanges, etc. wherever a linked contact's
// headline row needs this derived column.
export async function lastContactedForContact(ctx: QueryCtx | MutationCtx, contactId: Id<"contacts"> | undefined) {
  if (!contactId) return undefined;
  const contact = await ctx.db.get(contactId);
  if (!contact) return undefined;
  const log = (contact.activityLog ?? []).filter((a) => a.type === "Call" || a.type === "Email");
  if (!log.length) return undefined;
  return log.reduce((latest, a) => (a.date > latest ? a.date : latest), log[0].date);
}

// Same as above, but also considers every other contact linked to the same
// account (accounts have no activityLog of their own — "last contacted on
// the account" really means the most recent Call/Email logged against any
// contact at that account). Used for Properties, where a deal's contact
// and/or account can each carry their own activity history.
export async function lastContactedForContactOrAccount(
  ctx: QueryCtx | MutationCtx,
  contactId: Id<"contacts"> | undefined,
  accountId: Id<"accounts"> | undefined
) {
  const contactIds = new Set<Id<"contacts">>();
  if (contactId) contactIds.add(contactId);
  if (accountId) {
    const siblings = await ctx.db
      .query("contacts")
      .withIndex("by_company", (q) => q.eq("companyId", accountId))
      .collect();
    for (const c of siblings) contactIds.add(c._id);
  }
  let latest: string | undefined;
  for (const id of contactIds) {
    const contact = await ctx.db.get(id);
    if (!contact) continue;
    for (const a of contact.activityLog ?? []) {
      if ((a.type === "Call" || a.type === "Email") && (!latest || a.date > latest)) latest = a.date;
    }
  }
  return latest;
}

// Append a cross-posted note to a contact's notesLog. Caller is
// responsible for only invoking this when the source text actually changed.
export async function crossPostNote(ctx: Ctx, contactId: Id<"contacts"> | undefined, text: string, source: string) {
  if (!contactId || !text.trim()) return;
  const contact = await ctx.db.get(contactId);
  if (!contact) return;
  const notesLog = contact.notesLog ?? [];
  await ctx.db.patch(contactId, {
    notesLog: [...notesLog, { id: newId(), date: new Date().toISOString(), text, source }],
  });
}

// Every contact on the same account (companyId) treats its Buyer Need and
// "Tenants This Developer Builds For" as one shared record for the whole
// account — e.g. Austin Heath and Curt Frost both at WMG — regardless of
// whether any of them is actually tagged "Developer" (Contact Group); a
// shared company means shared answers to "what do they build/buy," full
// stop. Editing either field on ANY contact at the account updates every
// other contact there to match. Returns every OTHER contact at the
// account, or [] if this contact has no linked account.
export async function developerAccountSiblings(ctx: Ctx, contactId: Id<"contacts">) {
  const contact = await ctx.db.get(contactId);
  if (!contact?.companyId) return [];
  const accountContacts = await ctx.db
    .query("contacts")
    .withIndex("by_company", (q) => q.eq("companyId", contact.companyId))
    .collect();
  return accountContacts.filter((c) => c._id !== contactId);
}

export async function cascadeOnContactDelete(ctx: Ctx, contactId: Id<"contacts">) {
  const deals = await ctx.db.query("deals").collect();
  for (const d of deals) if (d.contactId === contactId) await ctx.db.patch(d._id, { contactId: undefined });

  const exchanges = await ctx.db
    .query("exchanges")
    .withIndex("by_contact", (q) => q.eq("clientContactId", contactId))
    .collect();
  for (const e of exchanges) await ctx.db.patch(e._id, { clientContactId: undefined });

  const upcoming = await ctx.db
    .query("upcomingExchanges")
    .withIndex("by_contact", (q) => q.eq("clientContactId", contactId))
    .collect();
  for (const u of upcoming) await ctx.db.patch(u._id, { clientContactId: undefined });

  const buyerNeeds = await ctx.db
    .query("buyerNeeds")
    .withIndex("by_contact", (q) => q.eq("buyerContactId", contactId))
    .collect();
  for (const b of buyerNeeds) await ctx.db.patch(b._id, { buyerContactId: undefined });

  const bovs = await ctx.db.query("bovs").collect();
  for (const b of bovs) if (b.contactId === contactId) await ctx.db.patch(b._id, { contactId: undefined });

  const pes = await ctx.db.query("peFirms").collect();
  for (const p of pes) if (p.contactId === contactId) await ctx.db.patch(p._id, { contactId: undefined });

  // listingActivity.contactId is required — the join row is meaningless
  // once the contact is gone, so it's removed (the listing simply loses
  // that contact from its roster, matching the intent of "clearing" it).
  const activity = await ctx.db
    .query("listingActivity")
    .withIndex("by_contact", (q) => q.eq("contactId", contactId))
    .collect();
  for (const a of activity) await ctx.db.delete(a._id);

  const tasks = await ctx.db.query("tasks").collect();
  for (const t of tasks) if (t.contactId === contactId) await ctx.db.patch(t._id, { contactId: undefined });

  // Files have no meaning without the contact they were attached to (unlike
  // the records above, which can just lose the link) — delete the record
  // and release the underlying storage blob.
  const files = await ctx.db
    .query("files")
    .withIndex("by_contact", (q) => q.eq("contactId", contactId))
    .collect();
  for (const f of files) { await ctx.storage.delete(f.storageId); await ctx.db.delete(f._id); }
}

export async function cascadeOnAccountDelete(ctx: Ctx, accountId: Id<"accounts">) {
  const deals = await ctx.db.query("deals").collect();
  for (const d of deals) if (d.accountId === accountId) await ctx.db.patch(d._id, { accountId: undefined });

  const bovs = await ctx.db.query("bovs").collect();
  for (const b of bovs) if (b.accountId === accountId) await ctx.db.patch(b._id, { accountId: undefined });

  const tasks = await ctx.db.query("tasks").collect();
  for (const t of tasks) if (t.accountId === accountId) await ctx.db.patch(t._id, { accountId: undefined });

  const files = await ctx.db
    .query("files")
    .withIndex("by_account", (q) => q.eq("accountId", accountId))
    .collect();
  for (const f of files) { await ctx.storage.delete(f.storageId); await ctx.db.delete(f._id); }

  const contacts = await ctx.db
    .query("contacts")
    .withIndex("by_company", (q) => q.eq("companyId", accountId))
    .collect();
  for (const c of contacts) await ctx.db.patch(c._id, { companyId: undefined });
}

export async function cascadeOnDealDelete(ctx: Ctx, dealId: Id<"deals">) {
  const bovs = await ctx.db
    .query("bovs")
    .withIndex("by_deal", (q) => q.eq("dealId", dealId))
    .collect();
  for (const b of bovs) await ctx.db.delete(b._id);

  const activity = await ctx.db
    .query("listingActivity")
    .withIndex("by_deal", (q) => q.eq("dealId", dealId))
    .collect();
  for (const a of activity) await ctx.db.delete(a._id);

  const tasks = await ctx.db.query("tasks").collect();
  for (const t of tasks) if (t.dealId === dealId) await ctx.db.patch(t._id, { dealId: undefined });
}
