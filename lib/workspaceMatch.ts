// Matching rules for the active "business plan" workspace — kept
// framework-free so every page can call the same functions against whatever
// subset of deals/contacts/accounts/buyerNeeds/tasks it already has loaded,
// without a new round-trip per page.
//
// The match phrase is OR-across-concepts, not AND-across-words: typing
// "high cap rate dollar general north dakota" should surface (a) any
// high-cap-rate buyer regardless of what they buy, (b) any contact in North
// Dakota regardless of what they buy, and (c) anything mentioning "dollar
// general" — three independent triggers, not one phrase every record must
// contain in full. So the phrase is parsed into:
//   1. recognized US state names ("north dakota" -> ND) -> direct state match
//   2. whatever text is left, broken into word-pairs ("high cap", "cap rate",
//      "dollar general", ...) plus single words long enough to be meaningful
//      -> each is OR'd as a free-text substring search across tenant names,
//      buyer-need descriptions, task notes, and account/contact notes.
// A record matches if ANY trigger hits ANY of its searchable text — this is
// a broad "does this relate to what I typed" net, not a precise AND filter.
//
// Every exported matcher returns {matched, reasons} rather than a bare
// boolean — filtering uses .matched, and the UI surfaces .reasons[0] next to
// the record so a match is never a mystery ("why is this showing up?").

import { STATE_NAME_TO_CODE } from "./constants";
import { TENANT_CATEGORIES, CATEGORY_SYNONYMS } from "./tenantCategories";
import { TenantTypeMap } from "./tenantTypes";

// Reverse indexes built once at module load, not per-match.
const CATEGORY_TO_BRANDS: Record<string, string[]> = {};
for (const [brand, cats] of Object.entries(TENANT_CATEGORIES)) {
  for (const cat of cats) (CATEGORY_TO_BRANDS[cat] ??= []).push(brand);
}
const SYNONYM_TO_CATEGORY: Record<string, string> = {};
for (const [cat, syns] of Object.entries(CATEGORY_SYNONYMS)) {
  for (const syn of syns) SYNONYM_TO_CATEGORY[syn] = cat;
}

// Reverse index (lowercased Type/Subtype -> tenant names) built from the
// live, Manage-Lists-editable tenantTypeMap — supplements the smaller
// hardcoded TENANT_CATEGORIES/CATEGORY_SYNONYMS set above so a workspace
// matched on e.g. "QSR" also catches a tenant whose Subtype was classified
// as QSR via Manage Lists, not just the brands hardcoded in
// lib/tenantCategories.ts. Cached per map reference, same pattern as
// lib/tenantTypes.ts's sortedNamesCache.
const typeSubtypeToTenantsCache = new WeakMap<TenantTypeMap, Record<string, string[]>>();
function typeSubtypeToTenants(map: TenantTypeMap): Record<string, string[]> {
  let idx = typeSubtypeToTenantsCache.get(map);
  if (!idx) {
    idx = {};
    for (const [tenant, { type, subtype }] of Object.entries(map)) {
      if (type) (idx[type.toLowerCase()] ??= []).push(tenant);
      if (subtype) (idx[subtype.toLowerCase()] ??= []).push(tenant);
    }
    typeSubtypeToTenantsCache.set(map, idx);
  }
  return idx;
}

// Crude but effective plural tolerance ("restaurants" <-> "restaurant",
// "groceries" <-> "grocery") without a real stemming library — this app's
// vocabulary is narrow enough (tenant/category words) that the simple
// suffix rules below cover the cases that actually come up.
function destem(word: string): string {
  if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}
function destemPhrase(phrase: string): string {
  return phrase.split(/\s+/).map(destem).join(" ");
}

// A typed trigger ("qsr", "fast food", "chipotle"...) expands to every
// related term this app has free, local domain knowledge of — a
// category's synonyms, and the brand names that belong to it, or vice
// versa — so a workspace matched on "QSR" finds a deal whose tenant is
// literally "Chipotle" with no word in common at all, without calling
// an LLM to figure that out on every match. Checked both as typed and
// de-stemmed, so "gas stations" still recognizes the "gas station"
// category key instead of only matching it verbatim.
function expandTriggers(triggers: string[], tenantTypeMap?: TenantTypeMap): string[] {
  const expanded = new Set(triggers);
  const typeIndex = tenantTypeMap ? typeSubtypeToTenants(tenantTypeMap) : undefined;
  for (const t of triggers) {
    for (const form of [t, destemPhrase(t)]) {
      const category = CATEGORY_SYNONYMS[form] ? form : SYNONYM_TO_CATEGORY[form];
      if (category) {
        expanded.add(category);
        for (const syn of CATEGORY_SYNONYMS[category] ?? []) expanded.add(syn);
        for (const brand of CATEGORY_TO_BRANDS[category] ?? []) expanded.add(brand);
      }
      for (const cat of TENANT_CATEGORIES[form] ?? []) {
        expanded.add(cat);
        for (const syn of CATEGORY_SYNONYMS[cat] ?? []) expanded.add(syn);
      }
      for (const tenant of typeIndex?.[form] ?? []) expanded.add(tenant);
    }
  }
  return Array.from(expanded);
}

export type WorkspaceRule = {
  tenantMatch?: string;
  states?: string[];
  minCapRate?: number;
  pinnedContactIds: string[];
  pinnedAccountIds: string[];
  pinnedDealIds: string[];
  pinnedTaskIds?: string[];
};

export type MatchResult = { matched: boolean; reasons: string[] };

const NO_MATCH: MatchResult = { matched: false, reasons: [] };

function match(...reasons: (string | false | undefined | null)[]): MatchResult {
  const kept = reasons.filter((r): r is string => !!r);
  return { matched: kept.length > 0, reasons: kept };
}

type DealLike = {
  _id: string; tenant?: string; state?: string; contactId?: string; accountId?: string;
  city?: string; propertyType?: string; subtype?: string; property?: string; capRate?: number;
};
type ContactLike = { _id: string; name?: string; state?: string; notes?: string; tags?: string[]; companyName?: string };
type AccountLike = { _id: string; name?: string; state?: string; summary?: string; notes?: string };
type BuyerNeedLike = { _id: string; buyerContactId?: string; buyerNeedText?: string; geography?: string[]; propertyTypes?: string[]; notes?: string };
type TaskLike = { _id: string; desc?: string; notes?: string; contactId?: string; dealId?: string; accountId?: string };

const STOPWORDS = new Set([
  "the", "a", "an", "of", "in", "on", "at", "for", "and", "or", "is", "are",
  "with", "to", "from", "by", "all", "any", "that", "this",
]);

type ParsedPhrase = { stateCodes: string[]; triggers: string[] };

// Longest state-name keys first, so "north dakota" is pulled out whole
// before a shorter accidental match could fragment it.
const STATE_NAME_KEYS = Object.keys(STATE_NAME_TO_CODE).sort((a, b) => b.length - a.length);

export function parseMatchPhrase(phrase: string | undefined, tenantTypeMap?: TenantTypeMap): ParsedPhrase {
  let text = (phrase ?? "").toLowerCase().trim();
  if (!text) return { stateCodes: [], triggers: [] };

  const stateCodes: string[] = [];
  for (const name of STATE_NAME_KEYS) {
    if (text.includes(name)) {
      stateCodes.push(STATE_NAME_TO_CODE[name]);
      text = text.replace(name, " ");
    }
  }

  const words = text.split(/\s+/).filter((w) => w && !STOPWORDS.has(w));
  const triggers = new Set<string>();
  // Bigrams catch meaningful two-word concepts ("cap rate", "dollar
  // general") without a hardcoded list of recognized phrases.
  for (let i = 0; i < words.length - 1; i++) {
    triggers.add(`${words[i]} ${words[i + 1]}`);
  }
  // Single words are only used standalone when there's nothing else to go
  // on (one word typed, or a word that never appears next to another kept
  // word) — otherwise "general" alone would match any "General Electric"-
  // style tenant that has nothing to do with the phrase typed.
  if (words.length === 1 && words[0].length >= 4) triggers.add(words[0]);
  const trimmedFull = words.join(" ");
  if (trimmedFull) triggers.add(trimmedFull);

  return { stateCodes, triggers: expandTriggers(Array.from(triggers), tenantTypeMap) };
}

// Returns the specific trigger that hit (for display), not just whether one did.
// Checks the raw substring first (covers everything the original phrase
// parser already did), then a de-stemmed version of both sides so plurals
// don't need an exact character match.
function findTrigger(haystack: string, triggers: string[]): string | undefined {
  if (!triggers.length) return undefined;
  const h = haystack.toLowerCase();
  const hDestemmed = h.split(/\s+/).map(destem).join(" ");
  return triggers.find((t) => h.includes(t) || hDestemmed.includes(t.split(/\s+/).map(destem).join(" ")));
}

function allStateCodes(ws: WorkspaceRule, parsed: ParsedPhrase): string[] {
  return [...(ws.states ?? []), ...parsed.stateCodes];
}

// Deliberately excludes notesLog — those entries are largely auto-formatted
// sale-comp boilerplate ("Sale Date / Sale Price / Price/SF / Cap Rate /
// Built"), so a trigger like "cap rate" would otherwise match nearly every
// deal that has comp data logged, regardless of whether that deal has
// anything to do with what was typed.
function dealHaystack(deal: DealLike): string {
  return [deal.tenant, deal.property, deal.city, deal.state, deal.propertyType, deal.subtype]
    .filter(Boolean)
    .join(" ");
}

export function dealMatchesWorkspace(deal: DealLike, ws: WorkspaceRule, tenantTypeMap?: TenantTypeMap): MatchResult {
  if (ws.pinnedDealIds.includes(deal._id)) return match("Pinned");
  const parsed = parseMatchPhrase(ws.tenantMatch, tenantTypeMap);
  const states = allStateCodes(ws, parsed);
  const stateHit = states.length && deal.state && states.includes(deal.state) ? `State: ${deal.state}` : undefined;
  const capHit = ws.minCapRate != null && typeof deal.capRate === "number" && deal.capRate >= ws.minCapRate
    ? `Cap rate ${deal.capRate}% ≥ ${ws.minCapRate}%`
    : undefined;
  const trigger = findTrigger(dealHaystack(deal), parsed.triggers);
  return match(stateHit, capHit, trigger && `Matches "${trigger}"`);
}

function buyerNeedHaystack(bn: BuyerNeedLike): string {
  return [bn.buyerNeedText, bn.notes, ...(bn.geography ?? []), ...(bn.propertyTypes ?? [])].filter(Boolean).join(" ");
}

export function buyerNeedMatchesWorkspace(bn: BuyerNeedLike, ws: WorkspaceRule, tenantTypeMap?: TenantTypeMap): MatchResult {
  const parsed = parseMatchPhrase(ws.tenantMatch, tenantTypeMap);
  const trigger = findTrigger(buyerNeedHaystack(bn), parsed.triggers);
  return match(trigger && `Buyer need matches "${trigger}"`);
}

export function contactMatchesWorkspace(
  contact: ContactLike,
  ws: WorkspaceRule,
  deals: DealLike[],
  buyerNeeds: BuyerNeedLike[] = [],
  tenantTypeMap?: TenantTypeMap
): MatchResult {
  if (ws.pinnedContactIds.includes(contact._id)) return match("Pinned");
  const parsed = parseMatchPhrase(ws.tenantMatch, tenantTypeMap);
  const states = allStateCodes(ws, parsed);
  const stateHit = states.length && contact.state && states.includes(contact.state) ? `State: ${contact.state}` : undefined;
  const contactHaystack = [contact.name, contact.companyName, contact.notes, ...(contact.tags ?? [])].filter(Boolean).join(" ");
  const trigger = findTrigger(contactHaystack, parsed.triggers);
  const linkedDeal = deals.find((d) => d.contactId === contact._id && dealMatchesWorkspace(d, ws, tenantTypeMap).matched);
  const linkedBuyerNeed = buyerNeeds.find((bn) => bn.buyerContactId === contact._id && buyerNeedMatchesWorkspace(bn, ws, tenantTypeMap).matched);
  return match(
    stateHit,
    trigger && `Matches "${trigger}"`,
    linkedDeal && `Via property: ${linkedDeal.tenant || linkedDeal.property || "Untitled"}`,
    linkedBuyerNeed && "Buyer need match"
  );
}

export function accountMatchesWorkspace(
  account: AccountLike,
  ws: WorkspaceRule,
  deals: DealLike[],
  tenantTypeMap?: TenantTypeMap
): MatchResult {
  if (ws.pinnedAccountIds.includes(account._id)) return match("Pinned");
  const parsed = parseMatchPhrase(ws.tenantMatch, tenantTypeMap);
  const states = allStateCodes(ws, parsed);
  const stateHit = states.length && account.state && states.includes(account.state) ? `State: ${account.state}` : undefined;
  const accountHaystack = [account.name, account.summary, account.notes].filter(Boolean).join(" ");
  const trigger = findTrigger(accountHaystack, parsed.triggers);
  const linkedDeal = deals.find((d) => d.accountId === account._id && dealMatchesWorkspace(d, ws, tenantTypeMap).matched);
  return match(stateHit, trigger && `Matches "${trigger}"`, linkedDeal && `Via property: ${linkedDeal.tenant || linkedDeal.property || "Untitled"}`);
}

export function taskMatchesWorkspace(
  task: TaskLike,
  ws: WorkspaceRule,
  deals: DealLike[],
  contacts: ContactLike[],
  accounts: AccountLike[],
  buyerNeeds: BuyerNeedLike[] = [],
  tenantTypeMap?: TenantTypeMap
): MatchResult {
  if ((ws.pinnedTaskIds ?? []).includes(task._id)) return match("Pinned");
  const parsed = parseMatchPhrase(ws.tenantMatch, tenantTypeMap);
  // A task's own text can surface it even with no linked contact/deal yet
  // (e.g. a reminder note about an opportunity that hasn't been entered as
  // a proper record) — this is deliberately independent of the link checks
  // below.
  const taskHaystack = [task.desc, task.notes].filter(Boolean).join(" ");
  const trigger = findTrigger(taskHaystack, parsed.triggers);
  if (trigger) return match(`Matches "${trigger}"`);

  if (task.dealId) {
    const deal = deals.find((d) => d._id === task.dealId);
    const dealResult = deal && dealMatchesWorkspace(deal, ws, tenantTypeMap);
    if (dealResult?.matched) return match(`Property: ${dealResult.reasons[0]}`);
  }
  if (task.contactId) {
    const contact = contacts.find((c) => c._id === task.contactId);
    const contactResult = contact && contactMatchesWorkspace(contact, ws, deals, buyerNeeds, tenantTypeMap);
    if (contactResult?.matched) return match(`Contact: ${contactResult.reasons[0]}`);
  }
  if (task.accountId) {
    const account = accounts.find((a) => a._id === task.accountId);
    const accountResult = account && accountMatchesWorkspace(account, ws, deals, tenantTypeMap);
    if (accountResult?.matched) return match(`Account: ${accountResult.reasons[0]}`);
  }
  return NO_MATCH;
}
