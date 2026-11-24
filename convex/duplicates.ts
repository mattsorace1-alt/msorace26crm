// Free, local duplicate detection for Contacts and Companies — no paid API,
// just the same exact-match-after-normalizing convention the live
// create-time duplicate checks already use (contacts.checkDuplicateName,
// accounts.checkDuplicateName), applied retroactively across the whole
// table instead of just at creation time. Deliberately NOT fuzzy: on real
// client data, a wrong "these are the same person" guess is worse than
// missing one, so a record only groups with another when something exact
// (email, phone, or name) actually matches after normalizing.
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

function normEmail(s?: string): string | null {
  const t = (s ?? "").trim().toLowerCase();
  return t.length > 3 ? t : null;
}

function normName(s?: string): string | null {
  const t = (s ?? "").trim().toLowerCase();
  return t.length > 1 ? t : null;
}

function normPhone(s?: string): string | null {
  const digits = (s ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits : null;
}

// Strips punctuation and common entity suffixes so "ABC Realty LLC" and
// "ABC Realty, Inc." normalize to the same key.
function normCompanyName(s?: string): string | null {
  const t = (s ?? "")
    .toLowerCase()
    .replace(/[.,'"()]/g, "")
    .replace(/\b(llc|inc|incorporated|corp|corporation|co|company|ltd|lp|llp)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > 1 ? t : null;
}

// Same exact-match convention as deals.checkDuplicateAddress (trim +
// lowercase, nothing fuzzier) — a street address is specific enough that
// two different properties essentially never share one by coincidence.
function normAddress(s?: string): string | null {
  const t = (s ?? "").trim().toLowerCase();
  return t.length > 3 ? t : null;
}

function normWebsite(s?: string): string | null {
  const host = (s ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
  return host.length > 3 ? host : null;
}

type KeySpec<T> = { label: string; fn: (item: T) => string | null };

// Union-find over whichever records share ANY of the given keys, so a
// group can form from a chain (A matches B on email, B matches C on phone)
// even when A and C share nothing directly.
function findDuplicateGroups<T extends { _id: string }>(items: T[], keySpecs: KeySpec<T>[]) {
  const n = items.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  function find(x: number): number {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  }
  function union(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  }

  for (const spec of keySpecs) {
    const byKey = new Map<string, number[]>();
    items.forEach((item, i) => {
      const k = spec.fn(item);
      if (!k) return;
      const arr = byKey.get(k) ?? [];
      arr.push(i);
      byKey.set(k, arr);
    });
    for (const idxs of byKey.values()) {
      for (let i = 1; i < idxs.length; i++) union(idxs[0], idxs[i]);
    }
  }

  const groupsByRoot = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const arr = groupsByRoot.get(r) ?? [];
    arr.push(i);
    groupsByRoot.set(r, arr);
  }

  const groups: { key: string; reasons: string[]; items: T[] }[] = [];
  for (const idxs of groupsByRoot.values()) {
    if (idxs.length < 2) continue;
    const groupItems = idxs.map((i) => items[i]);
    const reasons: string[] = [];
    for (const spec of keySpecs) {
      const counts = new Map<string, number>();
      for (const item of groupItems) {
        const k = spec.fn(item);
        if (!k) continue;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      if (Array.from(counts.values()).some((c) => c > 1)) reasons.push(spec.label);
    }
    const key = groupItems
      .map((i) => i._id)
      .sort()
      .join(",");
    groups.push({ key, reasons, items: groupItems });
  }
  return groups.sort((a, b) => b.items.length - a.items.length);
}

export const contactDuplicates = query({
  args: {},
  handler: async (ctx) => {
    const contacts = await ctx.db.query("contacts").collect();
    const accounts = await ctx.db.query("accounts").collect();
    const accountNameById = new Map(accounts.map((a) => [a._id, a.name]));
    const rows = contacts.map((c) => ({
      _id: c._id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      companyName: c.companyId ? accountNameById.get(c.companyId) ?? "" : "",
    }));
    const groups = findDuplicateGroups(rows, [
      { label: "Same email", fn: (c) => normEmail(c.email) },
      { label: "Same phone", fn: (c) => normPhone(c.phone) },
      { label: "Same name", fn: (c) => normName(c.name) },
    ]);
    const dismissed = new Set(
      (
        await ctx.db
          .query("dismissedDuplicates")
          .withIndex("by_kind_key", (q) => q.eq("kind", "contact"))
          .collect()
      ).map((d) => d.key)
    );
    return groups.filter((g) => !dismissed.has(g.key));
  },
});

export const accountDuplicates = query({
  args: {},
  handler: async (ctx) => {
    const accounts = await ctx.db.query("accounts").collect();
    const contacts = await ctx.db.query("contacts").collect();

    // A mom & pop owner's account is routinely named after themselves —
    // there's no real company, just the individual's personal holding
    // entity — so two unrelated owners who happen to share a (sometimes
    // common) name is expected, not a sign of duplication. A name match is
    // suppressed for an account whose name is just its own linked
    // contact's name; phone/website matches still apply normally since
    // those are never coincidental.
    const contactNamesByAccount = new Map<string, Set<string>>();
    for (const c of contacts) {
      if (!c.companyId) continue;
      const n = normName(c.name);
      if (!n) continue;
      const set = contactNamesByAccount.get(c.companyId) ?? new Set<string>();
      set.add(n);
      contactNamesByAccount.set(c.companyId, set);
    }

    const rows = accounts.map((a) => ({
      _id: a._id,
      name: a.name,
      phone: a.phone,
      website: a.website,
      selfNamed: contactNamesByAccount.get(a._id)?.has(normName(a.name) ?? "") ?? false,
    }));
    const groups = findDuplicateGroups(rows, [
      { label: "Same name", fn: (a) => (a.selfNamed ? null : normCompanyName(a.name)) },
      { label: "Same phone", fn: (a) => normPhone(a.phone) },
      { label: "Same website", fn: (a) => normWebsite(a.website) },
    ]);
    const dismissed = new Set(
      (
        await ctx.db
          .query("dismissedDuplicates")
          .withIndex("by_kind_key", (q) => q.eq("kind", "account"))
          .collect()
      ).map((d) => d.key)
    );
    return groups.filter((g) => !dismissed.has(g.key));
  },
});

export const dealDuplicates = query({
  args: {},
  handler: async (ctx) => {
    const deals = await ctx.db.query("deals").collect();
    const rows = deals.map((d) => ({ _id: d._id, address: d.address }));
    const groups = findDuplicateGroups(rows, [{ label: "Same address", fn: (d) => normAddress(d.address) }]);
    const dismissed = new Set(
      (
        await ctx.db
          .query("dismissedDuplicates")
          .withIndex("by_kind_key", (q) => q.eq("kind", "deal"))
          .collect()
      ).map((d) => d.key)
    );
    return groups.filter((g) => !dismissed.has(g.key));
  },
});

export const dismissDuplicateGroup = mutation({
  args: { kind: v.string(), key: v.string() },
  handler: async (ctx, { kind, key }) => {
    const existing = await ctx.db
      .query("dismissedDuplicates")
      .withIndex("by_kind_key", (q) => q.eq("kind", kind).eq("key", key))
      .unique();
    if (!existing) await ctx.db.insert("dismissedDuplicates", { kind, key });
  },
});
