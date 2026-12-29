"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import EntityCombobox from "@/components/EntityCombobox";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import ResizableTh from "@/components/ResizableTh";
import { InlineText, InlineTextarea, InlineSelectList, InlineMultiSelect } from "@/components/InlineEdit";
import {
  ACCOUNT_CONTACT_TYPES, DEFAULT_TAGS, US_STATES, DEFAULT_TENANTS,
  GEOGRAPHY_OPTIONS, BUYER_NEED_TYPES, PROPERTY_SUBTYPES, BN_STATUSES,
} from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { withBrandGroupExpansion } from "@/lib/tenantBrandGroups";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { useRouter } from "next/navigation";
import { downloadCSV } from "@/lib/csvExport";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import ListingActivityMultiSelect from "@/components/ListingActivityMultiSelect";
import ListingTiePicker from "@/components/ListingTiePicker";
import BulkPinBar from "@/components/BulkPinBar";
import EmptyState from "@/components/EmptyState";
import { Users } from "lucide-react";
import MatchReasonTag from "@/components/MatchReasonTag";
import DuplicateBadge from "@/components/DuplicateBadge";
import { useDuplicateContactIds } from "@/lib/useDuplicateIds";

const CONTACTS_COL_DEFAULTS = [20, 143, 156, 104, 130, 247, 104, 143, 104, 150, 150, 91, 1];

// Same "gone quiet" threshold used by the Dashboard's morning digest
// (dashboard.ts) — no logged Call/Email in 60+ days, or never contacted.
function daysSince(dateStr?: string): number | null {
  if (!dateStr) return null;
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
}

export default function ContactsPage() {
  const router = useRouter();
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const duplicateContactIds = useDuplicateContactIds();
  const createContact = useMutation(api.contacts.create);
  const updateContact = useMutation(api.contacts.update);
  const setType = useMutation(api.contacts.setType);
  const setContactCoords = useMutation(api.contacts.setCoords);
  const createCompany = useMutation(api.accounts.create);
  const setAccountCoords = useMutation(api.accounts.setCoords);
  const removeContact = useMutation(api.contacts.remove);
  const addListValue = useMutation(api.lists.addListValue);
  const upsertBuyerNeed = useMutation(api.buyerNeeds.upsertForContact);
  const createListingActivity = useMutation(api.listingActivity.create);
  const autoPin = useAutoPinOnCreate();

  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const typeOptions = useMasterList("types", ACCOUNT_CONTACT_TYPES);
  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const subtypeOptions = useMasterList("subtypes", PROPERTY_SUBTYPES);

  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("contacts", CONTACTS_COL_DEFAULTS, { 6: 110 });
  const [search, setSearch] = useState("");
  // Persisted in sessionStorage (not just component state) so navigating
  // into a contact's detail page and back doesn't lose the selection —
  // that route is a full page unmount/remount, not an in-place modal.
  // Reading sessionStorage happens in an effect (not the useState
  // initializer) since the initializer also runs during SSR, where there's
  // no sessionStorage — reading it there caused a server/client hydration
  // mismatch whenever a filter was already selected.
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const skipNextTagFilterWrite = useRef(true);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("contactsTagFilter");
      if (raw) setTagFilter(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    if (skipNextTagFilterWrite.current) {
      skipNextTagFilterWrite.current = false;
      return;
    }
    try {
      sessionStorage.setItem("contactsTagFilter", JSON.stringify(tagFilter));
    } catch {}
  }, [tagFilter]);
  const [delContact, setDelContact] = useState<{ id: Id<"contacts">; name: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  // ---- Add-contact modal ----
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [typeDraft, setTypeDraft] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [email2, setEmail2] = useState("");
  const [phone, setPhone] = useState("");
  const [officePhone, setOfficePhone] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [developerTenants, setDeveloperTenants] = useState<string[]>([]);
  const [bnText, setBnText] = useState("");
  const [bnGeography, setBnGeography] = useState<string[]>([]);
  const [bnPropertyTypes, setBnPropertyTypes] = useState<string[]>([]);
  const [bnSubtypes, setBnSubtypes] = useState<string[]>([]);
  const [bnStatus, setBnStatus] = useState(BN_STATUSES[0]);
  const [listingIds, setListingIds] = useState<Id<"deals">[]>([]);
  const [listingAutoSuggested, setListingAutoSuggested] = useState(false);
  const [error, setError] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  const [quickCompanyPhone, setQuickCompanyPhone] = useState("");
  const [quickCompanyWebsite, setQuickCompanyWebsite] = useState("");
  const [quickCompanyLinkedin, setQuickCompanyLinkedin] = useState("");
  const [quickCompanyAddress, setQuickCompanyAddress] = useState("");
  const [quickCompanyCity, setQuickCompanyCity] = useState("");
  const [quickCompanyState, setQuickCompanyState] = useState("");
  const [quickCompanyLat, setQuickCompanyLat] = useState<number | null>(null);
  const [quickCompanyLng, setQuickCompanyLng] = useState<number | null>(null);
  const [quickCompanySummary, setQuickCompanySummary] = useState("");
  const [quickCompanyNotes, setQuickCompanyNotes] = useState("");
  const [dupConfirm, setDupConfirm] = useState(false);

  const selectedAccount = (companies ?? []).find((c) => c._id === companyId);

  function openAdd() {
    setName("");
    setCompanyId(null);
    setTypeDraft("");
    setTags([]);
    setEmail(""); setEmail2(""); setPhone(""); setOfficePhone(""); setLinkedin("");
    setAddress(""); setCity(""); setState(""); setZip(""); setLat(null); setLng(null);
    setNotes("");
    setDeveloperTenants([]);
    setBnText(""); setBnGeography([]); setBnPropertyTypes([]); setBnSubtypes([]); setBnStatus(BN_STATUSES[0]);
    // Suggest tying the new contact to whatever listing the active
    // workspace is for (e.g. the Dollar General - Cando, ND workspace while
    // you're calling neighbors on that listing) — still just a pre-filled
    // pick, not a requirement, so it's a no-op to remove if this contact
    // turned into something unrelated.
    if (activeWorkspace?.linkedDealId) {
      setListingIds([activeWorkspace.linkedDealId]);
      setListingAutoSuggested(true);
    } else {
      setListingIds([]);
      setListingAutoSuggested(false);
    }
    setError("");
    setAddOpen(true);
  }

  function selectCompany(id: string) {
    setCompanyId(id);
    const acct = (companies ?? []).find((c) => c._id === id);
    if (acct?.type) setTypeDraft(acct.type);
  }

  function sameAsAccount() {
    if (!selectedAccount) return;
    setAddress(selectedAccount.address ?? "");
    setCity(selectedAccount.city ?? "");
    setState(selectedAccount.state ?? "");
  }

  function openQuickCompany(initialName: string) {
    setQuickCompanyName(initialName);
    setQuickCompanyPhone(""); setQuickCompanyWebsite(""); setQuickCompanyLinkedin("");
    setQuickCompanyAddress(""); setQuickCompanyCity(""); setQuickCompanyState("");
    setQuickCompanyLat(null); setQuickCompanyLng(null);
    setQuickCompanySummary(""); setQuickCompanyNotes("");
    setQuickCompanyOpen(true);
  }

  async function doCreateQuickCompany() {
    if (!quickCompanyName.trim()) return;
    const id = await createCompany({
      name: quickCompanyName.trim(),
      phone: quickCompanyPhone || undefined,
      website: quickCompanyWebsite || undefined,
      linkedin: quickCompanyLinkedin || undefined,
      address: quickCompanyAddress || undefined,
      city: quickCompanyCity || undefined,
      state: quickCompanyState || undefined,
      summary: quickCompanySummary || undefined,
      notes: quickCompanyNotes || undefined,
    });
    if (quickCompanyLat != null && quickCompanyLng != null) {
      await setAccountCoords({ id, lat: quickCompanyLat, lng: quickCompanyLng });
    }
    autoPin("account", id);
    selectCompany(id);
    setQuickCompanyOpen(false);
  }

  async function doCreate() {
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (!companyId) {
      setError("Pick an account for this contact first.");
      return;
    }
    const id = await createContact({
      name: name.trim(),
      companyId: companyId as Id<"accounts">,
      tags,
      email: email || undefined,
      email2: email2 || undefined,
      phone: phone || undefined,
      officePhone: officePhone || undefined,
      linkedin: linkedin || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      zip: zip || undefined,
      notes: notes || undefined,
      developerTenants: developerTenants.length ? developerTenants : undefined,
    });
    if (typeDraft) await setType({ id, type: typeDraft });
    if (lat != null && lng != null) await setContactCoords({ id, lat, lng });
    if (bnText.trim() || bnGeography.length || bnPropertyTypes.length || bnSubtypes.length) {
      await upsertBuyerNeed({
        contactId: id,
        buyerNeedText: bnText || undefined,
        geography: bnGeography,
        propertyTypes: bnPropertyTypes,
        subtypes: bnSubtypes,
        status: bnStatus,
      });
    }
    for (const dealId of listingIds) await createListingActivity({ dealId, contactId: id });
    autoPin("contact", id);
    setAddOpen(false);
    router.push(`/contacts/${id}`);
  }

  async function handleSave() {
    const n = name.trim().toLowerCase();
    const e = email.trim().toLowerCase();
    const dup = (contacts ?? []).some(
      (c) => c.name.trim().toLowerCase() === n || (!!e && (c.email ?? "").trim().toLowerCase() === e)
    );
    if (dup && !dupConfirm) {
      setDupConfirm(true);
      return;
    }
    setDupConfirm(false);
    await doCreate();
  }

  const allTagsForFilter = Array.from(new Set([...tagOptions, ...(contacts ?? []).flatMap((c) => c.tags ?? [])])).sort();

  const wsReasonByContact = new Map<string, string>();
  const filtered = (contacts ?? []).filter((c) => {
    // Any selected group matches (OR) — a contact only needs to belong to
    // one of the checked groups, not all of them.
    if (tagFilter.length && !(c.tags ?? []).some((t) => tagFilter.includes(t))) return false;
    if (activeWorkspace) {
      // Strictly pinned-only while a workspace is active — the fuzzy
      // tenant/state/text matching (contactMatchesWorkspace) is only used
      // to build the rule's preview counts on the Workspaces page itself,
      // never to silently surface unrelated contacts here.
      if (!(activeWorkspace.pinnedContactIds ?? []).includes(c._id)) return false;
      wsReasonByContact.set(c._id, "Pinned");
    }
    return [c.name, c.companyName, c.city, c.state].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase());
  });

  function toggleTagFilter(t: string) {
    setTagFilter((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.city }));

  return (
    <div>
      <WorkspaceBanner workspace={activeWorkspace} note="the list below is narrowed to it." />
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Contacts</h1>
          <p className="page-subtitle">Every contact, tied to an account.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="btn-secondary"
            onClick={() =>
              downloadCSV("contacts", filtered, [
                { header: "Name", value: (c) => c.name },
                { header: "Contact Group", value: (c) => (c.tags ?? []).join("; ") },
                { header: "Type", value: (c) => c.type ?? "" },
                { header: "Account", value: (c) => c.companyName ?? "" },
                { header: "Contact Summary", value: (c) => c.notes ?? "" },
                { header: "Last Contacted", value: (c) => c.lastContacted ?? "" },
                { header: "Email", value: (c) => c.email ?? "" },
                { header: "Mobile Phone", value: (c) => c.phone ?? "" },
                { header: "City", value: (c) => c.city ?? "" },
                { header: "State", value: (c) => c.state ?? "" },
              ])
            }
          >
            Export CSV
          </button>
          <button onClick={openAdd} className="btn-primary">
            + Add contact
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <input
          className="input" style={{ maxWidth: "18rem" }}
          placeholder="Search contacts..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {tagFilter.length > 0 && (
          <button className="btn-text text-xs" onClick={() => setTagFilter([])}>
            Clear groups ({tagFilter.length})
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {allTagsForFilter.map((t) => {
          const active = tagFilter.includes(t);
          return (
            <button
              key={t}
              onClick={() => toggleTagFilter(t)}
              className="pill"
              style={{
                background: active ? "var(--accent)" : "var(--panel-2)",
                color: active ? "#fff" : "var(--text-dim)",
                border: "1px solid var(--border)",
                cursor: "pointer",
              }}
            >
              {t}
            </button>
          );
        })}
      </div>

      <BulkPinBar kind="contact" selectedIds={Array.from(selected)} onDone={() => setSelected(new Set())} />
      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={-1}>
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && filtered.every((c) => selected.has(c._id))}
                  onChange={() => {
                    if (filtered.every((c) => selected.has(c._id))) setSelected(new Set());
                    else setSelected(new Set(filtered.map((c) => c._id)));
                  }}
                />
              </ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Name</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Contact Group</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Account</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Contact Summary</ResizableTh>
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Email</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>Mobile Phone</ResizableTh>
              <ResizableTh index={9} onResizeStart={startResize}>Workspaces</ResizableTh>
              <ResizableTh index={10} onResizeStart={startResize}>Listing Activity</ResizableTh>
              <ResizableTh index={11} onResizeStart={startResize}>City / State</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c._id}
                className="group cursor-pointer"
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("a, button, input, select, textarea, .inline-cell")) return;
                  router.push(`/contacts/${c._id}`);
                }}
              >
                <td>
                  <input type="checkbox" checked={selected.has(c._id)} onChange={() => toggleSelect(c._id)} />
                </td>
                <td className="font-medium">
                  <Link href={`/contacts/${c._id}`} className="hover:underline" style={{ color: "var(--accent-ring)" }}>
                    {c.name}
                  </Link>
                  {duplicateContactIds.has(c._id) && <DuplicateBadge />}
                  {activeWorkspace && <MatchReasonTag reason={wsReasonByContact.get(c._id)} />}
                </td>
                <td>
                  <InlineMultiSelect
                    values={c.tags ?? []}
                    options={tagOptions}
                    onCommit={(tags) => updateContact({ id: c._id, tags })}
                    renderLabel="None"
                  />
                </td>
                <td>
                  <InlineSelectList
                    value={c.type ?? ""}
                    options={typeOptions}
                    onCommit={(type) => setType({ id: c._id, type })}
                    onAddOption={(v) => addListValue({ name: "types", value: v })}
                    placeholder="—"
                  />
                </td>
                <td>
                  {c.companyId ? (
                    <Link href={`/companies/${c.companyId}`} className="hover:underline" style={{ color: "var(--text-dim)" }}>
                      {c.companyName || "—"}
                    </Link>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td>
                  <InlineTextarea value={c.notes ?? ""} onCommit={(notes) => updateContact({ id: c._id, notes })} placeholder="—" />
                </td>
                <td className="text-slate-500">
                  <StalenessCell lastContacted={c.lastContacted} />
                </td>
                <td>
                  <InlineText value={c.email ?? ""} onCommit={(email) => updateContact({ id: c._id, email })} placeholder="—" />
                </td>
                <td>
                  <InlineText value={c.phone ?? ""} onCommit={(phone) => updateContact({ id: c._id, phone })} placeholder="—" />
                </td>
                <td>
                  <WorkspaceMultiSelect kind="contact" recordId={c._id} />
                </td>
                <td>
                  <ListingActivityMultiSelect contactId={c._id} />
                </td>
                <td className="text-slate-500">
                  {[c.city, c.state].filter(Boolean).join(", ") || "—"}
                </td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <Link href={`/contacts/${c._id}`} className="btn-text">Edit</Link>
                    <button className="btn-danger-text" onClick={() => setDelContact({ id: c._id, name: c.name })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={13}>
                  <EmptyState icon={Users} message="No contacts yet." />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add contact" wide>
        <div className="space-y-2 form-fields">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div>
              <label className="field-label">Account (required)</label>
              <EntityCombobox
                items={companyItems}
                value={companyId}
                onSelect={selectCompany}
                onCreateNew={openQuickCompany}
                placeholder="Search accounts..."
                createLabel="Account"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Type <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(shared with account)</span></label>
              <select className="input" value={typeDraft} onChange={(e) => setTypeDraft(e.target.value)}>
                <option value="">— none —</option>
                {typeOptions.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Contact Group <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(select any)</span></label>
              <InlineMultiSelect values={tags} options={tagOptions} onCommit={setTags} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Email</label>
              <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Email 2</label>
              <input className="input" value={email2} onChange={(e) => setEmail2(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Mobile Phone</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Office Phone</label>
              <input className="input" value={officePhone} onChange={(e) => setOfficePhone(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="field-label">Contact LinkedIn</label>
            <input className="input" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="e.g. linkedin.com/in/janedoe" />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="field-label">Address</label>
              <button
                type="button"
                className="btn-text text-xs whitespace-nowrap"
                disabled={!selectedAccount}
                style={!selectedAccount ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
                onClick={sameAsAccount}
              >
                Same as account
              </button>
            </div>
            <AddressAutocomplete
              value={address}
              onChange={setAddress}
              onFill={(fill) => { setAddress(fill.address); setCity(fill.city); setState(fill.state); setZip(fill.zip); setLat(fill.lat); setLng(fill.lng); }}
            />
          </div>
          <div className="grid gap-3" style={{ gridTemplateColumns: "2fr 1fr" }}>
            <div>
              <label className="field-label">City</label>
              <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="field-label">State</label>
              <select className="input" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">— select —</option>
                {US_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Contact Summary</label>
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          {tags.includes("Developer") && (
            <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
              <label className="field-label">Tenants This Developer Builds For</label>
              <InlineMultiSelect
                values={developerTenants}
                options={tenantOptions}
                onCommit={(next) => setDeveloperTenants(withBrandGroupExpansion(developerTenants, next, tenantOptions))}
                renderLabel="No tenants selected — click to add"
              />
            </div>
          )}

          <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
            <label className="field-label">
              Buyer Need <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(what are they looking to buy? fill this in now while it's fresh)</span>
            </label>
            <textarea
              className="input mb-2" rows={2}
              placeholder='e.g. Likes blend and extends, vacant buildings, and low cap ground leases.'
              value={bnText}
              onChange={(e) => setBnText(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="field-label">Geography</label>
                <InlineMultiSelect values={bnGeography} options={GEOGRAPHY_OPTIONS} onCommit={setBnGeography} />
              </div>
              <div>
                <label className="field-label">Property Type</label>
                <InlineMultiSelect values={bnPropertyTypes} options={BUYER_NEED_TYPES} onCommit={setBnPropertyTypes} />
              </div>
              <div>
                <label className="field-label">Subtype</label>
                <InlineMultiSelect values={bnSubtypes} options={subtypeOptions} onCommit={setBnSubtypes} />
              </div>
            </div>
            <label className="field-label mt-2">Status</label>
            <select className="input" value={bnStatus} onChange={(e) => setBnStatus(e.target.value)}>
              {BN_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>

          <div className="pt-2" style={{ borderTop: "1px solid var(--border)" }}>
            <ListingTiePicker dealIds={listingIds} onChange={setListingIds} autoSuggested={listingAutoSuggested} />
          </div>

          {error && <p className="text-sm" style={{ color: "var(--danger-text)" }}>{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn-secondary" onClick={() => setAddOpen(false)}>
              Back
            </button>
            <button className="btn-primary" onClick={handleSave}>
              Add contact
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={dupConfirm}
        title="Contact already exists"
        message="A contact with this name or email already exists — create another anyway?"
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={doCreate}
        onCancel={() => setDupConfirm(false)}
      />

      <ConfirmDialog
        open={delContact !== null}
        title="Delete contact"
        message={`Delete ${delContact?.name}? This clears them from every linked property, exchange, BOV, task, and listing.`}
        onConfirm={async () => { if (delContact) await removeContact({ id: delContact.id }); setDelContact(null); }}
        onCancel={() => setDelContact(null)}
      />

      <Modal open={quickCompanyOpen} onClose={() => setQuickCompanyOpen(false)} title="Add account" wide>
        <div className="space-y-2 form-fields">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Account name</label>
              <input
                className="input"
                autoFocus
                value={quickCompanyName}
                onChange={(e) => setQuickCompanyName(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Account / Contact Type</label>
              <div className="inline-cell-empty text-sm">
                — <span className="text-xs">(set from the Contact side)</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Phone</label>
              <input className="input" value={quickCompanyPhone} onChange={(e) => setQuickCompanyPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Website</label>
              <input className="input" value={quickCompanyWebsite} onChange={(e) => setQuickCompanyWebsite(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="field-label">Company LinkedIn</label>
            <input className="input" value={quickCompanyLinkedin} onChange={(e) => setQuickCompanyLinkedin(e.target.value)} placeholder="e.g. linkedin.com/company/..." />
          </div>
          <div>
            <label className="field-label">Address</label>
            <AddressAutocomplete
              value={quickCompanyAddress}
              onChange={setQuickCompanyAddress}
              onFill={(fill) => {
                setQuickCompanyAddress(fill.address);
                setQuickCompanyCity(fill.city);
                setQuickCompanyState(fill.state);
                setQuickCompanyLat(fill.lat);
                setQuickCompanyLng(fill.lng);
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">City</label>
              <input className="input" value={quickCompanyCity} onChange={(e) => setQuickCompanyCity(e.target.value)} />
            </div>
            <div>
              <label className="field-label">State</label>
              <select className="input" value={quickCompanyState} onChange={(e) => setQuickCompanyState(e.target.value)}>
                <option value="">— select —</option>
                {US_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Account Summary</label>
              <textarea className="input" rows={2} value={quickCompanySummary} onChange={(e) => setQuickCompanySummary(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Notes</label>
              <textarea className="input" rows={2} value={quickCompanyNotes} onChange={(e) => setQuickCompanyNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn-secondary" onClick={() => setQuickCompanyOpen(false)}>
              Back
            </button>
            <button className="btn-primary" onClick={doCreateQuickCompany}>
              Add account
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function StalenessCell({ lastContacted }: { lastContacted?: string }) {
  const dsc = daysSince(lastContacted);
  const stale = dsc === null || dsc >= 60;
  return (
    <span className="inline-flex items-center gap-1.5">
      {stale && (
        <span
          title={dsc === null ? "Never contacted" : `${dsc} days since last contact`}
          style={{ width: 7, height: 7, borderRadius: 999, background: "var(--danger-text)", display: "inline-block", flexShrink: 0 }}
        />
      )}
      {lastContacted ? new Date(lastContacted).toLocaleDateString() : "—"}
    </span>
  );
}
