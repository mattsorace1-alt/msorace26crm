"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Modal from "@/components/Modal";
import dynamic from "next/dynamic";
// The map's state-label positions go through d3-geo's projection math,
// which can differ by a hair of floating-point precision between Node's
// SSR pass and the browser — enough for React to flag a hydration
// mismatch on the labels' exact transform= value, even though nothing is
// visibly wrong. The map has no SEO value, so skip SSR for it entirely
// rather than chase sub-pixel float rounding.
const BuyerNeedsMap = dynamic(() => import("@/components/BuyerNeedsMap"), { ssr: false });
import ContactDetailView from "@/components/ContactDetailView";
import TenantLogos from "@/components/TenantLogos";
import FilterMultiSelect from "@/components/FilterMultiSelect";
import EntityCombobox from "@/components/EntityCombobox";
import FullContactForm from "@/components/FullContactForm";
import FullAccountForm from "@/components/FullAccountForm";
import ResizableTh from "@/components/ResizableTh";
import { InlineMultiSelect, InlineText } from "@/components/InlineEdit";
import { BN_STATUSES, GEOGRAPHY_OPTIONS, BUYER_NEED_TYPES, PROPERTY_SUBTYPES, DEFAULT_TENANTS } from "@/lib/constants";
import { expandGeographyEntry } from "@/lib/usStateGeo";
import { withBrandGroupExpansion } from "@/lib/tenantBrandGroups";
import { impliedTypesForTenants, impliedSubtypesForTenants, impliedTypesFromText, impliedSubtypesFromText, DEFAULT_TENANT_TYPES } from "@/lib/tenantTypes";
import EmptyState from "@/components/EmptyState";
import SuggestedChip from "@/components/SuggestedChip";
import { Target } from "lucide-react";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { useMasterList } from "@/lib/useMasterList";
import { downloadCSV } from "@/lib/csvExport";

// Status (a full-width <select>, unlike the other tables' compact custom
// dropdowns) is the last data column here, right against the actions
// column — the floating hover-overlay used elsewhere would sit on top of
// the select's own dropdown arrow. This one keeps a small reserved width
// instead of floating, so the select stays fully clickable.
const BN_COL_DEFAULTS = [156, 130, 260, 190, 190, 340, 200, 130, 70];
// Developer view inserts "Contact Location" and "Tenants" right after
// Contact, so the where-are-they-based and what-do-they-build info is the
// first thing you see — that's the whole point of this view.
const DEV_BN_COL_DEFAULTS = [156, 140, 220, 130, 260, 190, 190, 340, 200, 130, 70];

// Shared by both /buyer-needs (everyone) and /developer-buyer-needs
// (Developer-tagged contacts only, plus a Tenants column) — same table,
// same mutations, same underlying buyerNeeds records, just filtered/
// extended for the developer-specific view so the two can never drift
// out of sync with each other.
export default function BuyerNeedsView({ developerOnly = false }: { developerOnly?: boolean }) {
  const storageKey = developerOnly ? "developer-buyer-needs" : "buyer-needs";
  const colDefaults = developerOnly ? DEV_BN_COL_DEFAULTS : BN_COL_DEFAULTS;
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths(storageKey, colDefaults, { [developerOnly ? 3 : 1]: 110 });
  const items = useQuery(api.buyerNeeds.list);
  const contacts = useQuery(api.contacts.list);
  // Falls back to the built-in seed while the live, Manage-Lists-editable
  // map is still loading, so filtering works on first render instead of
  // briefly treating every tenant as unclassified.
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap) ?? DEFAULT_TENANT_TYPES;
  const update = useMutation(api.buyerNeeds.update);
  const remove = useMutation(api.buyerNeeds.remove);
  const upsertForContact = useMutation(api.buyerNeeds.upsertForContact);
  const updateContact = useMutation(api.contacts.update);
  const subtypeOptions = useMasterList("subtypes", PROPERTY_SUBTYPES);
  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  // Clicking a contact's name opens them right here, blurred over this
  // same table — no navigation, no URL change, so closing it leaves you
  // exactly where you were (not wherever router.back() lands).
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [subtypeFilter, setSubtypeFilter] = useState<string[]>([]);
  const [tenantFilter, setTenantFilter] = useState<string[]>([]);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const toggleState = (abbr: string) =>
    setSelectedStates((v) => (v.includes(abbr) ? v.filter((x) => x !== abbr) : [...v, abbr]));
  // Shared by the Tenant filter dropdown and clicking a logo tile directly
  // — same toggle-into-tenantFilter behavior either way, same as clicking
  // a state toggles it into selectedStates.
  const toggleTenant = (tenant: string) =>
    setTenantFilter((v) => (v.includes(tenant) ? v.filter((x) => x !== tenant) : [...v, tenant]));

  const contactsById = new Map((contacts ?? []).map((c) => [c._id, c]));
  const isDeveloper = (contactId?: Id<"contacts">) =>
    !!contactId && (contactsById.get(contactId)?.tags ?? []).includes("Developer");
  // A contact whose ONLY Contact Group is Developer belongs on the
  // Developer Buyer Needs page and nowhere else — showing them on the
  // plain Buyer Needs page too would just be clutter. A contact tagged
  // Developer alongside something else (e.g. an institutional owner who
  // also develops) still belongs on both.
  const isDeveloperOnly = (contactId?: Id<"contacts">) => {
    const tags = contactId ? contactsById.get(contactId)?.tags ?? [] : [];
    return tags.length === 1 && tags[0] === "Developer";
  };
  const tenantsFor = (contactId?: Id<"contacts">) =>
    contactId ? (contactsById.get(contactId)?.developerTenants ?? []) : [];
  // Where the developer contact is based — city/state off their own
  // contact record, not the account/property being discussed.
  const locationFor = (contactId?: Id<"contacts">) => {
    const c = contactId ? contactsById.get(contactId) : undefined;
    if (!c) return "—";
    if (c.city && c.state) return `${c.city}, ${c.state}`;
    return c.city || c.state || "—";
  };
  // Only tenants an actual developer contact has been assigned — never
  // the full master tenant list (lib/constants' DEFAULT_TENANTS plus
  // anything added via "Manage Lists"), most of which no developer builds
  // for. Derived live from `contacts`, so a brand-new tenant typed into a
  // new developer contact's "Tenants This Developer Builds For" field
  // shows up here on its own, with nothing to maintain by hand.
  const developerTenantOptions = Array.from(
    new Set(
      (contacts ?? [])
        .filter((c) => (c.tags ?? []).includes("Developer"))
        .flatMap((c) => c.developerTenants ?? [])
    )
  ).sort();

  // Keyword search against buyerNeedText (the primary use case) plus, on
  // the developer view, the tenants this developer builds for — typing a
  // brand name should surface both a buyer need that mentions it in free
  // text AND a developer whose assigned tenant list includes it, even if
  // that brand is never typed into their buyerNeedText.
  const bySearch = (items ?? []).filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    if ((b.buyerNeedText ?? "").toLowerCase().includes(q)) return true;
    if (developerOnly && tenantsFor(b.buyerContactId).some((t) => t.toLowerCase().includes(q))) return true;
    return false;
  });
  // A buyer need's own propertyTypes/subtypes fields are often left blank
  // even when the tenant implies an obvious category — a developer who
  // builds for Chick-fil-A should still turn up under a "QSR" filter even
  // if nobody filled in Subtype by hand. Implied values come from whatever
  // tenant signal this buyer need has: the developer's assigned tenant
  // list (developerTenants), and/or any known brand named in the free-text
  // buyerNeedText — the only tenant signal a plain (non-developer) buyer
  // need has.
  const impliedTypesForBN = (b: { buyerContactId?: Id<"contacts">; buyerNeedText?: string }) =>
    Array.from(new Set([
      ...impliedTypesForTenants(tenantTypeMap, tenantsFor(b.buyerContactId)),
      ...impliedTypesFromText(tenantTypeMap, b.buyerNeedText ?? ""),
    ]));
  const impliedSubtypesForBN = (b: { buyerContactId?: Id<"contacts">; buyerNeedText?: string }) =>
    Array.from(new Set([
      ...impliedSubtypesForTenants(tenantTypeMap, tenantsFor(b.buyerContactId)),
      ...impliedSubtypesFromText(tenantTypeMap, b.buyerNeedText ?? ""),
    ]));
  const byType = bySearch.filter(
    (b) =>
      typeFilter.length === 0 ||
      (b.propertyTypes ?? []).some((t) => typeFilter.includes(t)) ||
      impliedTypesForBN(b).some((t) => typeFilter.includes(t))
  );
  const bySubtype = byType.filter(
    (b) =>
      subtypeFilter.length === 0 ||
      (b.subtypes ?? []).some((s) => subtypeFilter.includes(s)) ||
      impliedSubtypesForBN(b).some((s) => subtypeFilter.includes(s))
  );
  // Developer-ness is independent of the Tenant filter, so this stays the
  // logo wall's candidate pool even once some tenants are selected — the
  // wall needs every clickable option to stay visible to multi-select
  // more of them, the same way the map keeps shading every state instead
  // of fading out the ones not yet clicked.
  const developerFiltered = developerOnly
    ? bySubtype.filter((b) => isDeveloper(b.buyerContactId))
    : bySubtype.filter((b) => !isDeveloperOnly(b.buyerContactId));
  // Tenant lives on the contact (developerTenants), not the buyer need
  // record itself — only meaningful on the developer-only view, but safe
  // to apply unconditionally since tenantFilter stays empty elsewhere.
  // What the map shades — intentionally NOT narrowed by the state click-
  // filter below, so clicking one state doesn't fade the others and make
  // a second state hard to find and click.
  const mapItems = tenantFilter.length === 0
    ? developerFiltered
    : developerFiltered.filter((b) => tenantsFor(b.buyerContactId).some((t) => tenantFilter.includes(t)));
  // A buyer need matches the state filter if ANY of its geography entries
  // (expanded — a region or "National" covers every state it contains)
  // overlaps ANY selected state — so a "National" need always matches,
  // and selecting multiple states is OR, not AND.
  const filtered = selectedStates.length === 0
    ? mapItems
    : mapItems.filter((b) =>
        (b.geography ?? []).some((g) => expandGeographyEntry(g).some((s) => selectedStates.includes(s)))
      );
  // The tenant logo wall's candidate set tracks search/Type/Subtype/state
  // (like the table) but deliberately skips the Tenant filter itself —
  // every logo stays visible and clickable so multiple can be selected
  // one at a time, with TenantLogos highlighting which are currently in
  // tenantFilter. Selecting one still narrows the table/map above via
  // mapItems/filtered, same as before.
  const logoCandidates = selectedStates.length === 0
    ? developerFiltered
    : developerFiltered.filter((b) =>
        (b.geography ?? []).some((g) => expandGeographyEntry(g).some((s) => selectedStates.includes(s)))
      );
  const logoTenants = Array.from(new Set(logoCandidates.flatMap((b) => tenantsFor(b.buyerContactId)))).sort();

  const contactsWithoutNeedAll = (contacts ?? []).filter(
    (c) => !(items ?? []).some((b) => b.buyerContactId === c._id)
  );
  // A contact can carry several Contact Group tags at once — "Developer"
  // here just needs to be one of them, not the only one.
  const contactsWithoutNeed = developerOnly
    ? contactsWithoutNeedAll.filter((c) => (c.tags ?? []).includes("Developer"))
    : contactsWithoutNeedAll;

  const title = developerOnly ? "Developer Buyer Needs" : "Buyer Needs";
  const subtitle = developerOnly
    ? "What developers (Contact Group) are actively looking to build or buy, plus the tenants they build for."
    : "What buyers are actively looking for.";

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            className="input" style={{ maxWidth: "20rem" }}
            placeholder="Search buyer need text..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {developerOnly && (
            <FilterMultiSelect label="Tenant" values={tenantFilter} options={developerTenantOptions} onChange={setTenantFilter} />
          )}
          <FilterMultiSelect label="Type" values={typeFilter} options={BUYER_NEED_TYPES} onChange={setTypeFilter} />
          <FilterMultiSelect label="Subtype" values={subtypeFilter} options={subtypeOptions} onChange={setSubtypeFilter} />
          <button
            className="btn-secondary whitespace-nowrap"
            onClick={() =>
              downloadCSV(storageKey, filtered, [
                { header: "Contact", value: (b) => b.contactName ?? "" },
                ...(developerOnly
                  ? [{ header: "Tenants", value: (b: typeof filtered[number]) => tenantsFor(b.buyerContactId).join("; ") }]
                  : []),
                { header: "Last Contacted", value: (b) => b.lastContacted ?? "" },
                { header: "Geography", value: (b) => (b.geography ?? []).join("; ") },
                { header: "Type", value: (b) => (b.propertyTypes ?? []).join("; ") },
                { header: "Subtype", value: (b) => (b.subtypes ?? []).join("; ") },
                { header: "Buyer Need", value: (b) => b.buyerNeedText ?? "" },
                { header: "Notes", value: (b) => b.notes ?? "" },
                { header: "Status", value: (b) => b.status },
              ])
            }
          >
            Export CSV
          </button>
          <button onClick={() => setAddOpen(true)} className="btn-primary whitespace-nowrap">
            + Add buyer need
          </button>
        </div>
      </div>

      {developerOnly && (
        <TenantLogos tenants={logoTenants} selected={tenantFilter} onToggle={toggleTenant} />
      )}
      <BuyerNeedsMap
        items={mapItems}
        label={developerOnly ? "Where developers are building" : "Where buyers are buying"}
        selectedStates={selectedStates}
        onToggleState={toggleState}
      />

      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Contact</ResizableTh>
              {developerOnly && <ResizableTh index={1} onResizeStart={startResize}>Contact Location</ResizableTh>}
              {developerOnly && <ResizableTh index={2} onResizeStart={startResize}>Tenants This Developer Builds For</ResizableTh>}
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={developerOnly ? 4 : 2} onResizeStart={startResize}>Geography</ResizableTh>
              <ResizableTh index={developerOnly ? 5 : 3} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={developerOnly ? 6 : 4} onResizeStart={startResize}>Subtype</ResizableTh>
              <ResizableTh index={developerOnly ? 7 : 5} onResizeStart={startResize}>Buyer Need</ResizableTh>
              <ResizableTh index={developerOnly ? 8 : 6} onResizeStart={startResize}>Notes</ResizableTh>
              <ResizableTh index={developerOnly ? 9 : 7} onResizeStart={startResize}>Status</ResizableTh>
              <ResizableTh index={-1}></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((b) => (
              <tr key={b._id} className="group">
                <td className="font-medium">
                  {b.buyerContactId ? (
                    <button
                      type="button"
                      className="hover:underline"
                      style={{ color: "var(--text)" }}
                      onClick={() => setOpenContactId(b.buyerContactId ?? null)}
                    >
                      {b.contactName}
                    </button>
                  ) : "—"}
                </td>
                {developerOnly && (
                  <td className="text-slate-500">{locationFor(b.buyerContactId)}</td>
                )}
                {developerOnly && (
                  <td>
                    <InlineMultiSelect
                      values={tenantsFor(b.buyerContactId)}
                      options={tenantOptions}
                      onCommit={(next) => {
                        if (b.buyerContactId) {
                          const developerTenants = withBrandGroupExpansion(tenantsFor(b.buyerContactId), next, tenantOptions);
                          updateContact({ id: b.buyerContactId, developerTenants });
                        }
                      }}
                      renderLabel="No tenants selected — click to add"
                    />
                  </td>
                )}
                <td className="text-slate-500">{b.lastContacted ? new Date(b.lastContacted).toLocaleDateString() : "—"}</td>
                <td>
                  <InlineMultiSelect
                    values={b.geography ?? []}
                    options={GEOGRAPHY_OPTIONS}
                    onCommit={(geography) => update({ id: b._id, geography })}
                  />
                </td>
                <td>
                  <InlineMultiSelect
                    values={b.propertyTypes ?? []}
                    options={BUYER_NEED_TYPES}
                    onCommit={(propertyTypes) => update({ id: b._id, propertyTypes })}
                  />
                  {(() => {
                    const missing = impliedTypesForBN(b).filter((t) => !(b.propertyTypes ?? []).includes(t));
                    return missing.length > 0 && (
                      <SuggestedChip
                        label={missing.join(", ")}
                        onApply={() => update({ id: b._id, propertyTypes: [...(b.propertyTypes ?? []), ...missing] })}
                      />
                    );
                  })()}
                </td>
                <td>
                  <InlineMultiSelect
                    values={b.subtypes ?? []}
                    options={subtypeOptions}
                    onCommit={(subtypes) => update({ id: b._id, subtypes })}
                  />
                  {(() => {
                    const missing = impliedSubtypesForBN(b).filter((s) => !(b.subtypes ?? []).includes(s));
                    return missing.length > 0 && (
                      <SuggestedChip
                        label={missing.join(", ")}
                        onApply={() => update({ id: b._id, subtypes: [...(b.subtypes ?? []), ...missing] })}
                      />
                    );
                  })()}
                </td>
                <td>
                  <InlineText value={b.buyerNeedText ?? ""} onCommit={(buyerNeedText) => update({ id: b._id, buyerNeedText })} placeholder="—" />
                </td>
                <td>
                  <InlineText value={b.notes ?? ""} onCommit={(notes) => update({ id: b._id, notes })} placeholder="—" />
                </td>
                <td>
                  <select className="inline-cell" value={b.status} onChange={(e) => update({ id: b._id, status: e.target.value })}>
                    {BN_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td className="text-right">
                  <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: b._id })}>Delete</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={developerOnly ? 11 : 9}><EmptyState icon={Target} message={developerOnly ? "No developer buyer needs logged yet." : "No buyer needs logged yet."} /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddBuyerNeedModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        contacts={contactsWithoutNeed}
        onCreate={async (payload) => {
          await upsertForContact(payload);
          setAddOpen(false);
        }}
      />

      {openContactId && (
        <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />
      )}
    </div>
  );
}

function AddBuyerNeedModal({
  open, onClose, contacts, onCreate,
}: {
  open: boolean;
  onClose: () => void;
  contacts: { _id: Id<"contacts">; name: string; companyName?: string }[];
  onCreate: (payload: {
    contactId: Id<"contacts">;
    buyerNeedText?: string;
    geography?: string[];
    propertyTypes?: string[];
    subtypes?: string[];
    status?: string;
    notes?: string;
  }) => void;
}) {
  const companies = useQuery(api.accounts.list);
  const subtypeOptions = useMasterList("subtypes", PROPERTY_SUBTYPES);

  const [contactId, setContactId] = useState<string | null>(null);
  const [geography, setGeography] = useState<string[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<string[]>([]);
  const [subtypes, setSubtypes] = useState<string[]>([]);
  const [buyerNeedText, setBuyerNeedText] = useState("");
  const [status, setStatus] = useState(BN_STATUSES[0]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  const [pendingAccountId, setPendingAccountId] = useState<string | null>(null);

  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));

  function close() {
    setContactId(null); setGeography([]); setPropertyTypes([]); setSubtypes([]); setBuyerNeedText(""); setStatus(BN_STATUSES[0]); setNotes(""); setError("");
    setPendingAccountId(null);
    onClose();
  }

  function save() {
    if (!contactId) { setError("Pick a contact for this buyer need first."); return; }
    setError("");
    onCreate({ contactId: contactId as Id<"contacts">, buyerNeedText, geography, propertyTypes, subtypes, status, notes });
    close();
  }

  return (
    <Modal open={open} onClose={close} title="Add buyer need">
      <div className="space-y-3">
        <div>
          <label className="field-label">Contact (required)</label>
          <EntityCombobox
            items={contactItems}
            value={contactId}
            onSelect={setContactId}
            onCreateNew={(query) => { setQuickContactName(query); setQuickContactOpen(true); }}
            placeholder="Search contacts without a buyer need yet..."
            createLabel="Contact"
          />
        </div>
        <div>
          <label className="field-label">Buyer Need <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(type it out — everything specific goes here)</span></label>
          <textarea
            className="input" rows={4}
            placeholder='e.g. Likes blend and extends, vacant buildings, and low cap ground leases. Will do sale-leasebacks up to $15M.'
            value={buyerNeedText}
            onChange={(e) => setBuyerNeedText(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Geography <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(states + regions, pick as many)</span></label>
            <InlineMultiSelect values={geography} options={GEOGRAPHY_OPTIONS} onCommit={setGeography} />
          </div>
          <div>
            <label className="field-label">Property Type <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(pick as many)</span></label>
            <InlineMultiSelect values={propertyTypes} options={BUYER_NEED_TYPES} onCommit={setPropertyTypes} />
          </div>
          <div>
            <label className="field-label">Subtype <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(pick as many)</span></label>
            <InlineMultiSelect values={subtypes} options={subtypeOptions} onCommit={setSubtypes} />
          </div>
        </div>
        <div>
          <label className="field-label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            {BN_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="text-sm" style={{ color: "var(--danger-text)" }}>{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={close}>Cancel</button>
          <button className="btn-primary" onClick={save}>Add buyer need</button>
        </div>
      </div>

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="Add contact" xl>
        <FullContactForm
          initialName={quickContactName}
          companies={companies ?? []}
          pendingAccountId={pendingAccountId}
          onCreateAccount={(query) => { setQuickCompanyName(query); setQuickCompanyOpen(true); }}
          onBack={() => setQuickContactOpen(false)}
          onCreate={(id) => {
            setContactId(id);
            setPendingAccountId(null);
            setQuickContactOpen(false);
          }}
        />
      </Modal>
      <Modal open={quickCompanyOpen} onClose={() => setQuickCompanyOpen(false)} title="Add account" wide>
        <FullAccountForm
          initialName={quickCompanyName}
          onBack={() => setQuickCompanyOpen(false)}
          onCreate={(id) => {
            setPendingAccountId(id);
            setQuickCompanyOpen(false);
          }}
        />
      </Modal>
    </Modal>
  );
}
