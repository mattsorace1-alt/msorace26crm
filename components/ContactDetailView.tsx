"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useMemo, useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import AddExchangeModal from "@/components/AddExchangeModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import DatePresets from "@/components/DatePresets";
import BackLink, { withBack } from "@/components/BackLink";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import EntityCombobox from "@/components/EntityCombobox";
import { InlineText, InlineLink, InlineSelect, InlineMultiSelect } from "@/components/InlineEdit";
import {
  ACCOUNT_CONTACT_TYPES, DEFAULT_TAGS, GEOGRAPHY_OPTIONS, BUYER_NEED_TYPES, BN_STATUSES, PROPERTY_SUBTYPES,
  EXCHANGE_STATUSES, UPX_STATUSES, TASK_PRIORITIES, LISTING_INTEREST_LEVELS, DEAL_STAGES, US_STATES,
  LEASE_TYPES, DEFAULT_TENANTS, LOI_STATUSES,
} from "@/lib/constants";
import { dealTitle } from "@/lib/dealDisplay";
import { useMasterList } from "@/lib/useMasterList";
import { geocodeCityState } from "@/lib/geocode";
import { yearsRemaining, formatYearsRemaining } from "@/lib/dateMath";
import { recordVisit } from "@/lib/recentlyViewed";
import { useScrollRestoration } from "@/lib/useScrollRestoration";
import { CalendarClock, StickyNote, Phone, Mail, ChevronDown, ChevronUp } from "lucide-react";
import PinToWorkspace from "@/components/PinToWorkspace";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import ListingActivityMultiSelect from "@/components/ListingActivityMultiSelect";
import EditTaskModal from "@/components/EditTaskModal";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import { withBrandGroupExpansion } from "@/lib/tenantBrandGroups";

export default function ContactDetailView({
  id: propId, onClose,
}: { id?: Id<"contacts">; onClose?: () => void } = {}) {
  const params = useParams();
  const router = useRouter();
  const id = propId ?? (params.id as Id<"contacts">);
  const here = `/contacts/${id}`;
  // Embedded callers (e.g. clicking a contact from the Buyer Needs table)
  // pass both props to render this as an in-place overlay with no
  // navigation at all — closing it just unmounts the overlay and leaves
  // the caller's own page/URL untouched. The remaining route-based callers
  // (sidebar Contact Groups shortcuts, global search, tenant lookup, map
  // popups, EditTaskModal's "View contact" link — none of which wrap their
  // link in withBack()) have no specific "came from" page to return to, so
  // this used to fall back to router.back() — which depends on the
  // browser's history stack actually having a usable entry, and silently
  // does nothing if it doesn't (e.g. this was the first page loaded in the
  // tab). router.push to the Contacts list is deterministic: Close always
  // does something, every time, regardless of history state.
  const close = onClose ?? (() => router.push("/contacts"));
  const mainRef = useScrollRestoration<HTMLDivElement>(`contact-main:${id}`);
  const sideRef = useScrollRestoration<HTMLDivElement>(`contact-side:${id}`);

  const contact = useQuery(api.contacts.get, { id });
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const updateContact = useMutation(api.contacts.update);
  const setType = useMutation(api.contacts.setType);
  const setContactCoords = useMutation(api.contacts.setCoords);
  const createCompany = useMutation(api.accounts.create);
  const updateCompany = useMutation(api.accounts.update);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();
  const [addressDraft, setAddressDraft] = useState(contact?.address ?? "");
  useEffect(() => setAddressDraft(contact?.address ?? ""), [contact?.address]);
  useEffect(() => {
    if (contact) recordVisit({ id, kind: "contact", label: contact.name, sub: contact.companyName || undefined, href: here });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.name, contact?.companyName]);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  const [quickCompanyLinkedin, setQuickCompanyLinkedin] = useState("");
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));
  const linkedAccount = (companies ?? []).find((c) => c._id === contact?.companyId);

  const ownDeals = useQuery(api.deals.byContact, { contactId: id });
  const bovs = useQuery(api.bovs.byContact, { contactId: id });
  const lois = useQuery(api.lois.byContact, { contactId: id });
  const exchanges = useQuery(api.exchanges.byContact, { contactId: id });
  const upcoming = useQuery(api.upcomingExchanges.byContact, { contactId: id });
  const listingActivity = useQuery(api.listingActivity.byContact, { contactId: id });
  const buyerNeed = useQuery(api.buyerNeeds.byContact, { contactId: id });
  const allTasks = useQuery(api.tasks.list);
  const allDeals = useQuery(api.deals.list);
  const allContacts = useQuery(api.contacts.list);
  const dealItems = (allDeals ?? []).map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));
  const contactItems = (allContacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));

  const [delOpen, setDelOpen] = useState(false);
  const removeContact = useMutation(api.contacts.remove);

  const [editInfoOpen, setEditInfoOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCompanyId, setEditCompanyId] = useState<string | null>(null);
  const [editType, setEditType] = useState("");
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editEmail, setEditEmail] = useState("");
  const [editEmail2, setEditEmail2] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editOfficePhone, setEditOfficePhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editZip, setEditZip] = useState("");
  const [editLat, setEditLat] = useState<number | null>(null);
  const [editLng, setEditLng] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState("");

  function openEditInfo() {
    if (!contact) return;
    setEditName(contact.name ?? "");
    setEditCompanyId(contact.companyId ?? null);
    setEditType(contact.type ?? "");
    setEditTags(contact.tags ?? []);
    setEditEmail(contact.email ?? "");
    setEditEmail2(contact.email2 ?? "");
    setEditPhone(contact.phone ?? "");
    setEditOfficePhone(contact.officePhone ?? "");
    setEditAddress(contact.address ?? "");
    setEditCity(contact.city ?? "");
    setEditState(contact.state ?? "");
    setEditZip(contact.zip ?? "");
    setEditLat(null);
    setEditLng(null);
    setEditNotes(contact.notes ?? "");
    setEditInfoOpen(true);
  }

  async function saveEditInfo() {
    if (!editName.trim()) return;
    await updateContact({
      id,
      name: editName.trim(),
      companyId: (editCompanyId as Id<"accounts">) || undefined,
      tags: editTags,
      email: editEmail || undefined,
      email2: editEmail2 || undefined,
      phone: editPhone || undefined,
      officePhone: editOfficePhone || undefined,
      address: editAddress || undefined,
      city: editCity || undefined,
      state: editState || undefined,
      zip: editZip || undefined,
      notes: editNotes || undefined,
    });
    if (editLat != null && editLng != null) await setContactCoords({ id, lat: editLat, lng: editLng });
    if (editType !== (contact?.type ?? "")) await setType({ id, type: editType });
    setEditInfoOpen(false);
  }

  if (contact === undefined) return <div className="text-slate-400">Loading...</div>;
  if (contact === null) return <div className="text-slate-400">Contact not found.</div>;

  const listingsOwned = (ownDeals ?? []).filter((d) => d.isListing);
  const contactTasks = (allTasks ?? []).filter((t) => t.contactId === id);

  return (
    <div className="detail-overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="detail-card detail-card-wide detail-card-tall">
      <Suspense fallback={null}>
        <BackLink />
      </Suspense>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h1 className="page-title">{contact.name}</h1>
          <div className="mt-2">
            <InlineMultiSelect
              values={contact.tags ?? []}
              options={tagOptions}
              onCommit={(tags) => updateContact({ id, tags })}
              renderLabel="No contact group — click to add"
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <PinToWorkspace kind="contact" recordId={id} />
            <WorkspaceMultiSelect kind="contact" recordId={id} />
          </div>
          <div className="mt-2">
            <ListingActivityMultiSelect contactId={id} />
          </div>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button className="btn-secondary" onClick={openEditInfo}>Edit info</button>
          <button className="btn-secondary" style={{ color: "var(--danger-text)" }} onClick={() => setDelOpen(true)}>Delete</button>
          <button className="btn-primary" onClick={() => close()}>Close</button>
        </div>
      </div>


      <div className="detail-two-col">
      <div className="detail-main" ref={mainRef}>
      <div className="detail-grid">
        <DetailField label="Account">
          {accountPickerOpen ? (
            <EntityCombobox
              items={companyItems}
              value={contact.companyId ?? null}
              onSelect={(companyId) => {
                updateContact({ id, companyId: companyId as Id<"accounts"> });
                setAccountPickerOpen(false);
              }}
              onCreateNew={(q) => { setQuickCompanyName(q); setQuickCompanyOpen(true); }}
              placeholder="Search accounts..."
              createLabel="Account"
            />
          ) : (
            <div className="flex items-center gap-2">
              {contact.companyId ? (
                <Link
                  href={withBack(`/companies/${contact.companyId}`, here, `Contacts - ${contact.name}`)}
                  className="hover:underline"
                  style={{ color: "var(--accent-ring)" }}
                >
                  {contact.companyName}
                </Link>
              ) : (
                <span className="detail-empty">No account</span>
              )}
              <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setAccountPickerOpen(true)}>
                + Add
              </button>
            </div>
          )}
        </DetailField>
        <DetailField label="Account/Contact Type">
          <InlineSelect
            value={contact.type ?? ""}
            options={ACCOUNT_CONTACT_TYPES}
            allowCreate={false}
            onCommit={(type) => setType({ id, type })}
            placeholder="Click to set"
          />
        </DetailField>
        <DetailField label="Address" span2>
          <AddressAutocomplete
            value={addressDraft}
            onChange={setAddressDraft}
            inputClassName="inline-cell"
            placeholder="Click to add address"
            onBlurCommit={(address) => { if (address !== (contact.address ?? "")) updateContact({ id, address }); }}
            onFill={(fill) => {
              updateContact({ id, address: fill.address, city: fill.city, state: fill.state, zip: fill.zip });
              setContactCoords({ id, lat: fill.lat, lng: fill.lng });
            }}
          />
        </DetailField>
        <DetailField label="City">
          <InlineText value={contact.city ?? ""} onCommit={(city) => updateContact({ id, city })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="State">
          <InlineText value={contact.state ?? ""} onCommit={(state) => updateContact({ id, state })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Mobile phone">
          <InlineText value={contact.phone ?? ""} onCommit={(phone) => updateContact({ id, phone })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Office phone">
          <InlineText value={contact.officePhone ?? ""} onCommit={(officePhone) => updateContact({ id, officePhone })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Email 1">
          <InlineText value={contact.email ?? ""} onCommit={(email) => updateContact({ id, email })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Email 2">
          <InlineText value={contact.email2 ?? ""} onCommit={(email2) => updateContact({ id, email2 })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Website">
          <InlineLink value={contact.website ?? ""} onCommit={(website) => updateContact({ id, website })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Contact LinkedIn">
          <InlineLink value={contact.linkedin ?? ""} onCommit={(linkedin) => updateContact({ id, linkedin })} placeholder="Click to add" />
        </DetailField>
        <DetailField label="Company LinkedIn">
          {linkedAccount ? (
            <InlineLink
              value={linkedAccount.linkedin ?? ""}
              onCommit={(linkedin) => updateCompany({ id: linkedAccount._id, linkedin })}
              placeholder="Click to add"
            />
          ) : (
            <span className="detail-empty">Link an account first</span>
          )}
        </DetailField>
      </div>

      <div className="detail-section">
        <div className="detail-section-title">Contact summary</div>
        <textarea
          className="input"
          rows={3}
          defaultValue={contact.notes ?? ""}
          onBlur={(e) => updateContact({ id, notes: e.target.value })}
          placeholder="Click to add a summary"
        />
      </div>

      <div className="detail-section detail-section-highlight">
        <div className="detail-section-title">
          AI Summary
          <span className="text-xs font-normal ml-2" style={{ color: "var(--text-dimmer)" }}>
            Synthesized from notes, Buyer Need, and the linked account's website/LinkedIn — ask Claude to refresh it
          </span>
        </div>
        <textarea
          className="input"
          rows={4}
          defaultValue={contact.aiSummary ?? ""}
          onBlur={(e) => updateContact({ id, aiSummary: e.target.value })}
          placeholder="No AI summary yet — ask Claude to generate one"
        />
      </div>

      <div className="detail-section">
        <div className="detail-section-title">Tenants this developer builds for</div>
        <InlineMultiSelect
          values={contact.developerTenants ?? []}
          options={tenantOptions}
          onCommit={(next) => updateContact({ id, developerTenants: withBrandGroupExpansion(contact.developerTenants ?? [], next, tenantOptions) })}
          renderLabel="No tenants selected — click to add"
        />
      </div>

      <BuyerNeedBox contactId={id} buyerNeed={buyerNeed ?? null} />

      <PropertiesSection here={here} own={ownDeals ?? []} contactId={id} accountId={contact.companyId} />

      <ListingsOwnedSection here={here} deals={listingsOwned} ownDeals={ownDeals ?? []} contactId={id} accountId={contact.companyId} />

      <ListingActivitySection contactId={id} here={here} rows={listingActivity ?? []} allDeals={allDeals ?? []} />

      <LoisSection contactId={id} here={here} rows={lois ?? []} allDeals={allDeals ?? []} />

      <BovsSection contactId={id} here={here} rows={bovs ?? []} ownDeals={ownDeals ?? []} />

      <ExchangesSection contactId={id} here={here} rows={exchanges ?? []} />

      <UpcomingExchangesSection contactId={id} here={here} rows={upcoming ?? []} />
      </div>

      <div className="detail-side" ref={sideRef}>
        <ActivityFeedSection
          contactId={id}
          contact={contact}
          tasks={contactTasks}
          dealItems={dealItems}
          contactItems={contactItems}
          companyItems={companyItems}
        />
      </div>
      </div>

      <ConfirmDialog
        open={delOpen}
        title="Delete contact"
        message={`Delete ${contact.name}? This clears them from every linked property, exchange, BOV, task, and listing.`}
        onConfirm={async () => { await removeContact({ id }); window.location.href = "/contacts"; }}
        onCancel={() => setDelOpen(false)}
      />

      <Modal open={quickCompanyOpen} onClose={() => setQuickCompanyOpen(false)} title="New account">
        <div className="space-y-3">
          <label className="field-label">Account name</label>
          <input className="input" autoFocus value={quickCompanyName} onChange={(e) => setQuickCompanyName(e.target.value)} />
          <label className="field-label">Company LinkedIn</label>
          <input className="input" value={quickCompanyLinkedin} onChange={(e) => setQuickCompanyLinkedin(e.target.value)} placeholder="e.g. linkedin.com/company/..." />
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setQuickCompanyOpen(false)}>Back</button>
            <button
              className="btn-primary"
              onClick={async () => {
                if (!quickCompanyName.trim()) return;
                const newAccountId = await createCompany({ name: quickCompanyName.trim(), linkedin: quickCompanyLinkedin || undefined });
                autoPin("account", newAccountId);
                await updateContact({ id, companyId: newAccountId });
                setAccountPickerOpen(false);
                setQuickCompanyOpen(false);
                setQuickCompanyLinkedin("");
              }}
            >
              Create
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={editInfoOpen} onClose={() => setEditInfoOpen(false)} title="Edit contact" wide>
        <div className="space-y-2 form-fields">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Name</label>
              <input className="input" autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Account</label>
              <EntityCombobox
                items={companyItems}
                value={editCompanyId}
                onSelect={setEditCompanyId}
                allowCreate={false}
                placeholder="Search accounts..."
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Type <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(shared with account)</span></label>
              <select className="input" value={editType} onChange={(e) => setEditType(e.target.value)}>
                <option value="">— none —</option>
                {ACCOUNT_CONTACT_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Contact Group</label>
              <InlineMultiSelect values={editTags} options={tagOptions} onCommit={setEditTags} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Email</label>
              <input className="input" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Email 2</label>
              <input className="input" value={editEmail2} onChange={(e) => setEditEmail2(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Mobile Phone</label>
              <input className="input" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Office Phone</label>
              <input className="input" value={editOfficePhone} onChange={(e) => setEditOfficePhone(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="field-label">Address</label>
            <AddressAutocomplete
              value={editAddress}
              onChange={setEditAddress}
              onFill={(fill) => { setEditAddress(fill.address); setEditCity(fill.city); setEditState(fill.state); setEditZip(fill.zip); setEditLat(fill.lat); setEditLng(fill.lng); }}
            />
          </div>
          <div className="grid gap-3" style={{ gridTemplateColumns: "2fr 1fr" }}>
            <div>
              <label className="field-label">City</label>
              <input className="input" value={editCity} onChange={(e) => setEditCity(e.target.value)} />
            </div>
            <div>
              <label className="field-label">State</label>
              <select className="input" value={editState} onChange={(e) => setEditState(e.target.value)}>
                <option value="">— select —</option>
                {US_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Contact Summary</label>
            <textarea className="input" rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn-secondary" onClick={() => setEditInfoOpen(false)}>Back</button>
            <button className="btn-primary" onClick={saveEditInfo}>Save</button>
          </div>
        </div>
      </Modal>
      </div>
    </div>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      {children}
    </div>
  );
}

// Compact key/value cell for .detail-grid — matches the reference's `.dl`
// label + plain editable value, not a boxed form field.
function DetailField({ label, children, span2 }: { label: string; children: React.ReactNode; span2?: boolean }) {
  return (
    <div style={span2 ? { gridColumn: "span 2" } : undefined}>
      <span className="dl">{label}</span>
      {children}
    </div>
  );
}

function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="detail-section-title">
      <span>{title}</span>
      {action}
    </div>
  );
}

function dealHeadline(d: { tenant?: string; address?: string; property?: string }) {
  const isMultiTenant = d.tenant === "Multi-Tenant";
  return { bold: `${dealTitle(d)} - ${d.address || ""}`, sub: isMultiTenant ? d.tenant : d.property };
}

// ---------- Buyer Need ----------
function BuyerNeedBox({ contactId, buyerNeed }: { contactId: Id<"contacts">; buyerNeed: any }) {
  const upsert = useMutation(api.buyerNeeds.upsertForContact);
  const [text, setText] = useState(buyerNeed?.buyerNeedText ?? "");
  const [geo, setGeo] = useState<string[]>(buyerNeed?.geography ?? []);
  const [types, setTypes] = useState<string[]>(buyerNeed?.propertyTypes ?? []);
  const [subtypes, setSubtypes] = useState<string[]>(buyerNeed?.subtypes ?? []);
  const [status, setStatus] = useState(buyerNeed?.status ?? "Active");
  const [saved, setSaved] = useState(false);
  const subtypeOptions = useMasterList("subtypes", PROPERTY_SUBTYPES);

  // `buyerNeed` loads asynchronously (undefined on first render), so the
  // useState initializers above almost always lock in blank defaults —
  // re-sync once the real record arrives (or changes underneath us) so
  // edits here don't silently overwrite it with empty values.
  useEffect(() => {
    setText(buyerNeed?.buyerNeedText ?? "");
    setGeo(buyerNeed?.geography ?? []);
    setTypes(buyerNeed?.propertyTypes ?? []);
    setSubtypes(buyerNeed?.subtypes ?? []);
    setStatus(buyerNeed?.status ?? "Active");
  }, [buyerNeed]);

  return (
    <div className="detail-section detail-section-highlight">
      <div className="detail-section-title">Buyer Need</div>
      <textarea
        className="input mb-3"
        rows={3}
        placeholder="What is this contact looking to buy?"
        value={text}
        onChange={(e) => { setText(e.target.value); setSaved(false); }}
      />
      <div className="grid grid-cols-2 gap-4 mb-3">
        <div>
          <label className="field-label">Geography</label>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto overflow-x-hidden border rounded-md p-2" style={{ borderColor: "var(--border)" }}>
            {GEOGRAPHY_OPTIONS.map((g) => (
              <label key={g} className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={geo.includes(g)}
                  onChange={() => { setGeo((v) => v.includes(g) ? v.filter((x) => x !== g) : [...v, g]); setSaved(false); }}
                />
                {g}
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="field-label">Property Types</label>
          <div className="flex flex-wrap gap-2">
            {BUYER_NEED_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-1 text-xs">
                <input
                  type="checkbox"
                  checked={types.includes(t)}
                  onChange={() => { setTypes((v) => v.includes(t) ? v.filter((x) => x !== t) : [...v, t]); setSaved(false); }}
                />
                {t}
              </label>
            ))}
          </div>
          <label className="field-label mt-3">Subtype</label>
          <InlineMultiSelect
            values={subtypes}
            options={subtypeOptions}
            onCommit={(v) => { setSubtypes(v); setSaved(false); }}
          />
          <label className="field-label mt-3">Status</label>
          <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setSaved(false); }}>
            {BN_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          className="btn-primary"
          onClick={async () => {
            await upsert({ contactId, buyerNeedText: text, geography: geo, propertyTypes: types, subtypes, status });
            setSaved(true);
          }}
        >
          Save Buyer Need
        </button>
        {saved && <span className="text-xs" style={{ color: "var(--chip-emerald-text)" }}>Saved.</span>}
      </div>
    </div>
  );
}

// ---------- Properties tied to this contact ----------
function PropertiesSection({
  here, own, contactId, accountId,
}: { here: string; own: any[]; contactId: Id<"contacts">; accountId?: Id<"accounts"> }) {
  const [addOpen, setAddOpen] = useState(false);
  return (
    <div className="detail-section">
      <SectionHeader
        title="Properties tied to this contact"
        action={
          <button
            type="button"
            className="btn-text text-xs whitespace-nowrap"
            disabled={!accountId}
            title={accountId ? undefined : "Link an account to this contact first"}
            onClick={() => setAddOpen(true)}
            style={!accountId ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
          >
            + Add property
          </button>
        }
      />
      {own.length === 0 && <div className="detail-empty">No properties linked yet.</div>}
      {own.map((d) => {
        const h = dealHeadline(d);
        return (
          <Link key={d._id} href={withBack(`/properties?edit=${d._id}`, here)} className="detail-list-item">
            <div className="n">{h.bold}</div>
            <div className="l">{h.sub || "No description"}</div>
          </Link>
        );
      })}
      {accountId && (
        <AddPropertyForContactModal open={addOpen} onClose={() => setAddOpen(false)} contactId={contactId} accountId={accountId} />
      )}
    </div>
  );
}

function ListingsOwnedSection({
  here, deals, ownDeals, contactId, accountId,
}: { here: string; deals: any[]; ownDeals: any[]; contactId: Id<"contacts">; accountId?: Id<"accounts"> }) {
  const [addOpen, setAddOpen] = useState(false);
  const listableDeals = ownDeals.filter((d) => !d.isListing);
  return (
    <div className="detail-section">
      <SectionHeader
        title="Active Listings"
        action={
          <button
            type="button"
            className="btn-text text-xs whitespace-nowrap"
            disabled={!accountId}
            title={accountId ? undefined : "Link an account to this contact first"}
            onClick={() => setAddOpen(true)}
            style={!accountId ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
          >
            + Add listing
          </button>
        }
      />
      <p className="dim" style={{ margin: "-6px 0 10px", fontSize: "11.5px" }}>Their own properties that are currently active listings — separate from buyer-interest section below.</p>
      {deals.length === 0 && <div className="detail-empty">None of this contact&apos;s properties are currently listed.</div>}
      {deals.map((d) => {
        const h = dealHeadline(d);
        return (
          <Link key={d._id} href={withBack(`/properties?edit=${d._id}`, here)} className="detail-list-item" style={{ borderColor: "#7FE6CE" }}>
            <div className="n">{h.bold}</div>
            <div className="l">{h.sub || "No description"}</div>
          </Link>
        );
      })}
      {accountId && (
        <AddListingForContactModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          contactId={contactId}
          accountId={accountId}
          listableDeals={listableDeals}
        />
      )}
    </div>
  );
}

// ---------- Add property (scoped to this contact/account) ----------
function AddPropertyForContactModal({
  open, onClose, contactId, accountId,
}: { open: boolean; onClose: () => void; contactId: Id<"contacts">; accountId: Id<"accounts"> }) {
  const createDeal = useMutation(api.deals.create);
  const setDealCoords = useMutation(api.deals.setCoords);
  const autoPin = useAutoPinOnCreate();

  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);

  const [property, setProperty] = useState("");
  const [tenant, setTenant] = useState("");
  const [franchisee, setFranchisee] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [subtype, setSubtype] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [yearBuilt, setYearBuilt] = useState("");
  const [lotSize, setLotSize] = useState("");
  const [buildingSize, setBuildingSize] = useState("");
  const [leaseType, setLeaseType] = useState("");
  const [leaseExpiration, setLeaseExpiration] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const isDuplicateAddress = useQuery(
    api.deals.checkDuplicateAddress,
    address.trim() ? { address: address.trim() } : "skip"
  );
  const leaseTermRemaining = yearsRemaining(leaseExpiration || undefined);

  function close() {
    setProperty(""); setTenant(""); setFranchisee(""); setPropertyType(""); setSubtype("");
    setAddress(""); setCity(""); setState(""); setZip(""); setLat(null); setLng(null);
    setYearBuilt(""); setLotSize(""); setBuildingSize(""); setLeaseType(""); setLeaseExpiration("");
    setNotes(""); setError("");
    onClose();
  }

  async function handleSave() {
    if (!address.trim()) { setError("Street address is required."); return; }
    if (isDuplicateAddress) { setError("A property with this street address already exists."); return; }
    setError("");
    const newId = await createDeal({
      property: property || undefined,
      tenant: tenant || undefined,
      franchisee: franchisee || undefined,
      propertyType: propertyType || undefined,
      subtype: subtype || undefined,
      address: address.trim(),
      city, state, zip,
      yearBuilt: yearBuilt ? Number(yearBuilt) : undefined,
      lotSize: lotSize ? Number(lotSize) : undefined,
      buildingSize: buildingSize ? Number(buildingSize) : undefined,
      leaseType: leaseType || undefined,
      leaseExpiration: leaseExpiration || undefined,
      stage: DEAL_STAGES[0],
      contactId,
      accountId,
      notes: notes || undefined,
    });
    if (lat == null && city && state) {
      const coords = await geocodeCityState(city, state);
      if (coords) await setDealCoords({ id: newId, lat: coords.lat, lng: coords.lng });
    } else if (lat != null && lng != null) {
      await setDealCoords({ id: newId, lat, lng });
    }
    autoPin("deal", newId);
    close();
  }

  return (
    <Modal open={open} onClose={close} title="Add property" xl>
      <div className="space-y-2 form-fields">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Property Description</label>
            <InlineText value={property} onCommit={setProperty} placeholder="—" />
          </div>
          <div>
            <label className="field-label">Concept</label>
            <InlineSelect value={tenant} options={tenantOptions} onCommit={setTenant} createLabel="tenant" placeholder="Search or type a concept..." />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">Franchisee / Operator</label>
            <InlineText value={franchisee} onCommit={setFranchisee} placeholder="—" />
          </div>
          <div>
            <label className="field-label">Property Type</label>
            <InlineSelect value={propertyType} options={typeOptions} onCommit={setPropertyType} createLabel="type" placeholder="—" />
          </div>
          <div>
            <label className="field-label">Subtype</label>
            <InlineSelect value={subtype} options={subtypeOptions} onCommit={setSubtype} createLabel="subtype" placeholder="—" />
          </div>
        </div>
        <div>
          <label className="field-label">Street address</label>
          <AddressAutocomplete
            value={address}
            onChange={setAddress}
            onFill={(fill) => { setAddress(fill.address); setCity(fill.city); setState(fill.state); setZip(fill.zip); setLat(fill.lat); setLng(fill.lng); }}
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">City</label>
            <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div>
            <label className="field-label">State</label>
            <InlineSelect value={state} options={US_STATES} allowCreate={false} onCommit={setState} placeholder="—" />
          </div>
          <div>
            <label className="field-label">Zip</label>
            <input className="input" value={zip} onChange={(e) => setZip(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">Year Built</label>
            <input className="input" value={yearBuilt} onChange={(e) => setYearBuilt(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Lot Size (ac)</label>
            <input className="input" value={lotSize} onChange={(e) => setLotSize(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Building Size (sf)</label>
            <input className="input" value={buildingSize} onChange={(e) => setBuildingSize(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">Lease Type (optional)</label>
            <InlineSelect value={leaseType} options={LEASE_TYPES} allowCreate={false} onCommit={setLeaseType} placeholder="—" />
          </div>
          <div>
            <label className="field-label">Lease Expiration (optional)</label>
            <input type="date" className="inline-cell" value={leaseExpiration} onChange={(e) => setLeaseExpiration(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Lease Term Remaining</label>
            <div className="inline-cell-empty">{leaseTermRemaining !== undefined ? `${leaseTermRemaining} years` : "—"}</div>
          </div>
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="text-sm" style={{ color: "var(--danger-text)" }}>{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button className="btn-secondary" onClick={close}>Back</button>
          <button className="btn-primary" onClick={handleSave}>Add property</button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Add listing (scoped to this contact's own properties) ----------
function AddListingForContactModal({
  open, onClose, contactId, accountId, listableDeals,
}: { open: boolean; onClose: () => void; contactId: Id<"contacts">; accountId: Id<"accounts">; listableDeals: any[] }) {
  const createListing = useMutation(api.deals.createListing);
  const [dealId, setDealId] = useState<Id<"deals"> | null>(null);
  const [listingExpiration, setListingExpiration] = useState("");
  const [leaseExpiration, setLeaseExpiration] = useState("");
  const [price, setPrice] = useState("");
  const [noi, setNoi] = useState("");

  const capRate = price && noi ? Math.round((Number(noi) / Number(price)) * 100 * 100) / 100 : undefined;

  function close() {
    setDealId(null); setListingExpiration(""); setLeaseExpiration(""); setPrice(""); setNoi("");
    onClose();
  }

  function pickDeal(d: any) {
    setDealId(d._id);
    setLeaseExpiration(d.leaseExpiration ?? "");
  }

  return (
    <Modal open={open} onClose={close} title="Add listing" wide>
      <div className="space-y-4">
        {!dealId ? (
          <>
            <label className="field-label">Pick one of this contact&apos;s properties (not already listed)</label>
            {listableDeals.length === 0 && (
              <p className="text-sm text-slate-400">This contact has no properties available to list yet — add a property first.</p>
            )}
            <div className="max-h-56 overflow-y-auto overflow-x-hidden border rounded-md" style={{ borderColor: "var(--border)" }}>
              {listableDeals.map((d) => (
                <div key={d._id} className="dropdown-option" onClick={() => pickDeal(d)}>
                  {dealTitle(d)} - {d.address}
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Listing Expiration</label>
                <input type="date" className="input" value={listingExpiration} onChange={(e) => setListingExpiration(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Lease Expiration</label>
                <input type="date" className="input" value={leaseExpiration} onChange={(e) => setLeaseExpiration(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="field-label">Lease Term Remaining <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(calculated, not editable)</span></label>
              <div className="inline-cell-empty">{formatYearsRemaining(leaseExpiration || undefined)}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Purchase Price</label>
                <input type="number" className="input" value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
              <div>
                <label className="field-label">NOI</label>
                <input type="number" className="input" value={noi} onChange={(e) => setNoi(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="field-label">Cap Rate (derived)</label>
              <div className="inline-cell-empty">{capRate !== undefined ? `${capRate}%` : "—"}</div>
            </div>
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={close}>Cancel</button>
          {dealId && (
            <button
              className="btn-primary"
              onClick={async () => {
                await createListing({
                  id: dealId,
                  listingExpiration: listingExpiration || undefined,
                  leaseExpiration: leaseExpiration || undefined,
                  leaseTermAtListing: formatYearsRemaining(leaseExpiration || undefined),
                  price: price ? Number(price) : undefined,
                  noi: noi ? Number(noi) : undefined,
                });
                close();
              }}
            >
              Create listing
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Listing activity (buyer interest) ----------
function ListingActivitySection({ contactId, here, rows, allDeals }: { contactId: Id<"contacts">; here: string; rows: any[]; allDeals: any[] }) {
  const create = useMutation(api.listingActivity.create);
  const update = useMutation(api.listingActivity.update);
  const remove = useMutation(api.listingActivity.remove);
  const [open, setOpen] = useState(false);
  const [dealId, setDealId] = useState("");
  const [search, setSearch] = useState("");

  const matches = search
    ? allDeals.filter((d) => `${d.tenant ?? ""} ${d.address ?? ""}`.toLowerCase().includes(search.toLowerCase()))
    : allDeals;

  return (
    <div className="detail-section">
      <SectionHeader
        title="Listings — buyer activity by this contact"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add listing activity</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No listing activity logged for this contact yet.</div>}
      {rows.map((r) => {
        const deal = allDeals.find((d) => d._id === r.dealId);
        return (
          <div key={r._id} className="detail-list-item flex items-center justify-between group">
            <div>
              <Link href={withBack(`/properties?edit=${r.dealId}`, here)} className="n hover:underline" style={{ color: "var(--accent-ring)" }}>
                {deal ? `${dealTitle(deal)} - ${deal.address || ""}` : "Property"}
              </Link>
              <div className="mt-1">
                <InlineSelect
                  value={r.interestLevel ?? ""}
                  options={LISTING_INTEREST_LEVELS}
                  allowCreate={false}
                  onCommit={(interestLevel) => update({ id: r._id, interestLevel })}
                  placeholder="Interest level"
                />
              </div>
            </div>
            <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: r._id })}>Remove</button>
          </div>
        );
      })}
      <Modal open={open} onClose={() => setOpen(false)} title="Log listing activity">
        <div className="space-y-3">
          <label className="field-label">Property</label>
          <input className="input" placeholder="Search properties..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="max-h-40 overflow-y-auto overflow-x-hidden border rounded-md" style={{ borderColor: "var(--border)" }}>
            {matches.map((d) => (
              <div
                key={d._id}
                className={`dropdown-option ${dealId === d._id ? "dropdown-option-active" : ""}`}
                onClick={() => setDealId(d._id)}
              >
                {dealTitle(d)} - {d.address}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!dealId}
              onClick={async () => {
                await create({ dealId: dealId as Id<"deals">, contactId });
                setOpen(false);
                setDealId("");
                setSearch("");
              }}
            >
              Add
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ---------- LOIs submitted by this contact ----------
function LoisSection({ contactId, here, rows, allDeals }: { contactId: Id<"contacts">; here: string; rows: any[]; allDeals: any[] }) {
  const create = useMutation(api.lois.create);
  const update = useMutation(api.lois.update);
  const remove = useMutation(api.lois.remove);
  const [open, setOpen] = useState(false);
  const [dealId, setDealId] = useState("");
  const [search, setSearch] = useState("");

  const matches = search
    ? allDeals.filter((d) => `${d.tenant ?? ""} ${d.address ?? ""}`.toLowerCase().includes(search.toLowerCase()))
    : allDeals;

  return (
    <div className="detail-section">
      <SectionHeader
        title="LOIs submitted by this contact"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add LOI</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No LOIs logged for this contact yet.</div>}
      {rows.map((l) => (
        <div key={l._id} className="detail-list-item flex items-center justify-between group">
          <div>
            <Link href={withBack(`/properties?edit=${l.dealId}`, here)} className="n hover:underline" style={{ color: "var(--accent-ring)" }}>
              {l.deal ? `${l.deal.title} - ${l.deal.address || ""}` : "Property"}
            </Link>
            <div className="text-xs text-slate-500 mt-0.5">
              {l.offerPrice != null ? `$${l.offerPrice.toLocaleString()}` : "—"}
              {" · DD "}{l.ddPeriodDays ?? "—"}{"d · Closing "}{l.closingPeriodDays ?? "—"}{"d · EMD "}
              {l.earnestMoneyDeposit != null ? `$${l.earnestMoneyDeposit.toLocaleString()}` : "—"}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <InlineSelect
                value={l.status}
                options={LOI_STATUSES}
                allowCreate={false}
                onCommit={(status) => update({ id: l._id, status })}
              />
              {l.status !== "Accepted" && (
                <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => update({ id: l._id, status: "Accepted" })}>
                  Accept
                </button>
              )}
            </div>
          </div>
          <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: l._id })}>Remove</button>
        </div>
      ))}
      <Modal open={open} onClose={() => setOpen(false)} title="New LOI">
        <div className="space-y-3">
          <label className="field-label">Property</label>
          <input className="input" placeholder="Search properties..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="max-h-40 overflow-y-auto overflow-x-hidden border rounded-md" style={{ borderColor: "var(--border)" }}>
            {matches.map((d) => (
              <div
                key={d._id}
                className={`dropdown-option ${dealId === d._id ? "dropdown-option-active" : ""}`}
                onClick={() => setDealId(d._id)}
              >
                {dealTitle(d)} - {d.address}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!dealId}
              onClick={async () => {
                await create({ dealId: dealId as Id<"deals">, contactId });
                setOpen(false);
                setDealId("");
                setSearch("");
              }}
            >
              Add
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ---------- BOVs ----------
function BovsSection({ contactId, here, rows, ownDeals }: { contactId: Id<"contacts">; here: string; rows: any[]; ownDeals: any[] }) {
  const create = useMutation(api.bovs.create);
  const remove = useMutation(api.bovs.remove);
  const [open, setOpen] = useState(false);
  const [dealId, setDealId] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isDup = useQuery(api.bovs.checkRecentDuplicate, dealId ? { dealId: dealId as Id<"deals"> } : "skip");

  async function handleAdd() {
    if (!dealId) return;
    if (isDup) { setConfirmOpen(true); return; }
    await create({ dealId: dealId as Id<"deals"> });
    setOpen(false);
    setDealId("");
  }

  return (
    <div className="detail-section">
      <SectionHeader
        title="BOVs/Proposals sent to this contact"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add BOV</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No BOVs/Proposals logged for this contact yet.</div>}
      {rows.map((b) => (
        <div key={b._id} className="detail-list-item flex items-center justify-between group">
          <div className="n">
            Presented {b.datePresented ? new Date(b.datePresented).toLocaleDateString() : "—"}
          </div>
          <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: b._id })}>Delete</button>
        </div>
      ))}
      <Modal open={open} onClose={() => setOpen(false)} title="New BOV">
        <div className="space-y-3">
          <label className="field-label">Property (this contact's)</label>
          <select className="input" value={dealId} onChange={(e) => setDealId(e.target.value)}>
            <option value="">Select a property...</option>
            {ownDeals.map((d) => (
              <option key={d._id} value={d._id}>{dealTitle(d)} - {d.address}</option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={!dealId} onClick={handleAdd}>Add</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Recent BOV exists"
        message="A BOV was already sent for this property within the last 6 months — create another anyway?"
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={async () => {
          if (dealId) await create({ dealId: dealId as Id<"deals"> });
          setConfirmOpen(false);
          setOpen(false);
          setDealId("");
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

// ---------- Active Exchanges ----------
// Live preview only — the mutation itself is the source of truth for the
// real saved deadline45/deadline180.
function addDaysPreview(dateStr: string, days: number): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function ExchangesSection({ contactId, here, rows }: { contactId: Id<"contacts">; here: string; rows: any[] }) {
  const create = useMutation(api.exchanges.create);
  const remove = useMutation(api.exchanges.remove);
  const [open, setOpen] = useState(false);
  const [debtAmount, setDebtAmount] = useState("");
  const [estValueMin, setEstValueMin] = useState("");
  const [estValueMax, setEstValueMax] = useState("");
  const [relinquishedProperty, setRelinquishedProperty] = useState("");
  const [relinquishedPrice, setRelinquishedPrice] = useState("");
  const [relinquishedCloseDate, setRelinquishedCloseDate] = useState("");
  const [replacementProperty, setReplacementProperty] = useState("");
  const [replacementPrice, setReplacementPrice] = useState("");
  const [replacementCloseDate, setReplacementCloseDate] = useState("");
  const [deadline45, setDeadline45] = useState("");
  const [status, setStatus] = useState(EXCHANGE_STATUSES[0]);
  const [notes, setNotes] = useState("");

  const effectiveDeadline45 = deadline45 || addDaysPreview(relinquishedCloseDate, 45) || "";
  const deadline180Preview = addDaysPreview(effectiveDeadline45, 135);

  // Smaller estimated value -> more leverage, so the low end of the value
  // range gives the high end of the LTV range and vice versa.
  const debtNum = debtAmount ? Number(debtAmount) : undefined;
  const minNum = estValueMin ? Number(estValueMin) : undefined;
  const maxNum = estValueMax ? Number(estValueMax) : undefined;
  const ltvHi = debtNum && minNum ? (debtNum / minNum) * 100 : undefined;
  const ltvLo = debtNum && maxNum ? (debtNum / maxNum) * 100 : undefined;
  const ltvPreview =
    ltvLo !== undefined && ltvHi !== undefined && ltvLo !== ltvHi
      ? `${ltvLo.toFixed(1)}%–${ltvHi.toFixed(1)}%`
      : ltvLo !== undefined || ltvHi !== undefined
      ? `${(ltvLo ?? ltvHi)!.toFixed(1)}%`
      : "";

  function close() {
    setOpen(false);
    setDebtAmount(""); setEstValueMin(""); setEstValueMax("");
    setRelinquishedProperty(""); setRelinquishedPrice(""); setRelinquishedCloseDate("");
    setReplacementProperty(""); setReplacementPrice(""); setReplacementCloseDate("");
    setDeadline45(""); setStatus(EXCHANGE_STATUSES[0]); setNotes("");
  }

  return (
    <div className="detail-section">
      <SectionHeader
        title="Active 1031 Exchanges"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No active 1031 exchanges for this contact yet.</div>}
      {rows.map((e) => (
        <div key={e._id} className="detail-list-item flex items-center justify-between group">
          <div className="n">{e.relinquishedProperty} — {e.status}</div>
          <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: e._id })}>Delete</button>
        </div>
      ))}
      <Modal open={open} onClose={close} title="New Active 1031 Exchange" xl>
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">Estimated Value ($) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>while still sourcing</span></label>
              <input type="number" className="input" value={estValueMin} onChange={(e) => setEstValueMin(e.target.value)} placeholder="4000000" />
            </div>
            <div>
              <label className="field-label">High Range ($)</label>
              <input type="number" className="input" value={estValueMax} onChange={(e) => setEstValueMax(e.target.value)} placeholder="4500000" />
            </div>
            <div>
              <label className="field-label">Debt to replace ($) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(0 is fine)</span></label>
              <input type="number" className="input" value={debtAmount} onChange={(e) => setDebtAmount(e.target.value)} placeholder="0" />
            </div>
          </div>
          <div>
            <label className="field-label">LTV <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(calculated)</span></label>
            <input type="text" className="input" value={ltvPreview} disabled />
          </div>
          <div>
            <label className="field-label">Relinquished Property (Downleg)</label>
            <input className="input" value={relinquishedProperty} onChange={(e) => setRelinquishedProperty(e.target.value)} placeholder='Address, or a description like "NYC apartment"' />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Relinquished Property (Downleg) Sale Price ($)</label>
              <input type="number" className="input" value={relinquishedPrice} onChange={(e) => setRelinquishedPrice(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Relinquished Property (Downleg) Close Date</label>
              <input type="date" className="input" value={relinquishedCloseDate} onChange={(e) => setRelinquishedCloseDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="field-label">Replacement Property (Upleg)</label>
            <input className="input" value={replacementProperty} onChange={(e) => setReplacementProperty(e.target.value)} placeholder='Address, or a description like "Land in Texas"' />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Upleg Purchase Price ($)</label>
              <input type="number" className="input" value={replacementPrice} onChange={(e) => setReplacementPrice(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Upleg Property Close Date</label>
              <input type="date" className="input" value={replacementCloseDate} onChange={(e) => setReplacementCloseDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">45-Day ID Period Expiration</label>
              <input type="date" className="input" value={effectiveDeadline45} onChange={(e) => setDeadline45(e.target.value)} />
            </div>
            <div>
              <label className="field-label">180-Day Deadline <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(auto-set)</span></label>
              <input type="date" className="input" value={deadline180Preview ?? ""} disabled />
            </div>
            <div>
              <label className="field-label">Status</label>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {EXCHANGE_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Notes</label>
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn-secondary" onClick={close}>Back</button>
            <button
              className="btn-primary"
              onClick={async () => {
                await create({
                  clientContactId: contactId,
                  debtAmount: debtAmount ? Number(debtAmount) : undefined,
                  estValueMin: estValueMin ? Number(estValueMin) : undefined,
                  estValueMax: estValueMax ? Number(estValueMax) : undefined,
                  relinquishedProperty: relinquishedProperty || undefined,
                  relinquishedPrice: relinquishedPrice ? Number(relinquishedPrice) : undefined,
                  relinquishedCloseDate: relinquishedCloseDate || undefined,
                  replacementProperty: replacementProperty || undefined,
                  replacementPrice: replacementPrice ? Number(replacementPrice) : undefined,
                  replacementCloseDate: replacementCloseDate || undefined,
                  deadline45: deadline45 || undefined,
                  status,
                  notes: notes || undefined,
                });
                close();
              }}
            >
              Add exchange
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ---------- Upcoming Exchanges ----------
function UpcomingExchangesSection({ contactId, here, rows }: { contactId: Id<"contacts">; here: string; rows: any[] }) {
  const create = useMutation(api.upcomingExchanges.create);
  const remove = useMutation(api.upcomingExchanges.remove);
  const contacts = useQuery(api.contacts.list) ?? [];
  const [open, setOpen] = useState(false);
  const [convertingRow, setConvertingRow] = useState<{
    _id: Id<"upcomingExchanges">;
    clientContactId?: Id<"contacts">;
    property?: string;
    estValue?: number;
    estValueMin?: number;
    estValueMax?: number;
    debtAmount?: number;
    expectedTiming?: string;
    notes?: string;
  } | null>(null);
  const [property, setProperty] = useState("");
  const [estValueMin, setEstValueMin] = useState("");
  const [estValueMax, setEstValueMax] = useState("");
  const [debtAmount, setDebtAmount] = useState("");
  const [expectedTiming, setExpectedTiming] = useState("");
  const [status, setStatus] = useState(UPX_STATUSES[0]);
  const [notes, setNotes] = useState("");

  // Smaller estimated value -> more leverage, so the low end of the value
  // range gives the high end of the LTV range and vice versa.
  const debtNum = debtAmount ? Number(debtAmount) : undefined;
  const minNum = estValueMin ? Number(estValueMin) : undefined;
  const maxNum = estValueMax ? Number(estValueMax) : undefined;
  const ltvHi = debtNum && minNum ? (debtNum / minNum) * 100 : undefined;
  const ltvLo = debtNum && maxNum ? (debtNum / maxNum) * 100 : undefined;
  const ltvPreview =
    ltvLo !== undefined && ltvHi !== undefined && ltvLo !== ltvHi
      ? `${ltvLo.toFixed(1)}%–${ltvHi.toFixed(1)}%`
      : ltvLo !== undefined || ltvHi !== undefined
      ? `${(ltvLo ?? ltvHi)!.toFixed(1)}%`
      : "";

  function close() {
    setOpen(false);
    setProperty(""); setEstValueMin(""); setEstValueMax(""); setDebtAmount(""); setExpectedTiming("");
    setStatus(UPX_STATUSES[0]); setNotes("");
  }

  return (
    <div className="detail-section">
      <SectionHeader
        title="Upcoming 1031 Exchanges"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No upcoming 1031 exchanges for this contact yet.</div>}
      {rows.map((u) => (
        <div key={u._id} className="detail-list-item flex items-center justify-between group">
          <div className="n">{u.property} — {u.status}</div>
          <div className="flex gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
            <button className="btn-text" onClick={() => setConvertingRow(u)}>→ Convert to Active</button>
            <button className="btn-danger-text" onClick={() => remove({ id: u._id })}>Delete</button>
          </div>
        </div>
      ))}
      <Modal open={open} onClose={close} title="New Upcoming 1031 Exchange" xl>
        <div className="space-y-2">
          <div>
            <label className="field-label">Property They Currently Own (Planned Downleg)</label>
            <input className="input" value={property} onChange={(e) => setProperty(e.target.value)} placeholder="Address, or description" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">Est Low Value ($)</label>
              <input type="number" className="input" value={estValueMin} onChange={(e) => setEstValueMin(e.target.value)} placeholder="4000000" />
            </div>
            <div>
              <label className="field-label">Est High Value ($)</label>
              <input type="number" className="input" value={estValueMax} onChange={(e) => setEstValueMax(e.target.value)} placeholder="4500000" />
            </div>
            <div>
              <label className="field-label">Debt to replace ($) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(0 is fine)</span></label>
              <input type="number" className="input" value={debtAmount} onChange={(e) => setDebtAmount(e.target.value)} placeholder="0" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">LTV <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(calculated)</span></label>
              <input type="text" className="input" value={ltvPreview} disabled />
            </div>
            <div>
              <label className="field-label">Expected Timing of Downleg Sale</label>
              <input type="date" className="input" value={expectedTiming} onChange={(e) => setExpectedTiming(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Status</label>
              <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {UPX_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="field-label">Notes</label>
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button className="btn-secondary" onClick={close}>Back</button>
            <button
              className="btn-primary"
              onClick={async () => {
                await create({
                  clientContactId: contactId,
                  property: property || undefined,
                  estValueMin: minNum,
                  estValueMax: maxNum,
                  debtAmount: debtNum,
                  expectedTiming: expectedTiming || undefined,
                  status,
                  notes: notes || undefined,
                });
                close();
              }}
            >
              Add
            </button>
          </div>
        </div>
      </Modal>
      {convertingRow && (
        <AddExchangeModal
          title="Convert to Active 1031 Exchange"
          submitLabel="Convert to Active"
          onClose={() => setConvertingRow(null)}
          contacts={contacts}
          initial={{
            clientContactId: convertingRow.clientContactId ?? contactId,
            debtAmount: convertingRow.debtAmount,
            estValueMin: convertingRow.estValueMin ?? convertingRow.estValue,
            estValueMax: convertingRow.estValueMax ?? convertingRow.estValue,
            relinquishedProperty: convertingRow.property,
            relinquishedCloseDate: convertingRow.expectedTiming,
            notes: convertingRow.notes,
          }}
          onCreated={async () => {
            await remove({ id: convertingRow._id });
            setConvertingRow(null);
          }}
        />
      )}
    </div>
  );
}

// ---------- Activity feed ----------
function ActivityFeedSection({
  contactId, contact, tasks, dealItems, contactItems, companyItems,
}: {
  contactId: Id<"contacts">;
  contact: any;
  tasks: any[];
  dealItems: { id: string; name: string }[];
  contactItems: { id: string; name: string; sub?: string }[];
  companyItems: { id: string; name: string }[];
}) {
  const addNote = useMutation(api.contacts.addNote);
  const updateNote = useMutation(api.contacts.updateNote);
  const removeNote = useMutation(api.contacts.removeNote);
  const addActivity = useMutation(api.contacts.addActivity);
  const updateActivity = useMutation(api.contacts.updateActivity);
  const removeActivity = useMutation(api.contacts.removeActivity);
  const createTask = useMutation(api.tasks.create);
  const toggleTaskDone = useMutation(api.tasks.toggleDone);

  const [popup, setPopup] = useState<null | "task" | "note" | "call" | "email">(null);
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskTime, setTaskTime] = useState("");
  const [taskPriority, setTaskPriority] = useState(TASK_PRIORITIES[1]);
  const [taskNotes, setTaskNotes] = useState("");
  const [collapsedUpcoming, setCollapsedUpcoming] = useState(false);
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<{ kind: "note" | "activity"; id: string; subject: string; text: string } | null>(null);
  const [deleting, setDeleting] = useState<{ kind: "note" | "activity"; id: string } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [highlightTaskId, setHighlightTaskId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  // Lands on a specific task when arriving via a Dashboard link's
  // #task-{id} anchor — native hash-scroll can't be relied on since the
  // target only exists once this contact's tasks have loaded.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#task-")) return;
    const taskId = hash.slice("#task-".length);
    setHighlightTaskId(taskId);
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = setTimeout(() => setHighlightTaskId(null), 2500);
    return () => clearTimeout(timer);
  }, [tasks]);

  const entries = useMemo(() => {
    const notes = (contact.notesLog ?? []).map((n: any) => ({ kind: "note" as const, ...n, label: n.source ? `Note (${n.source})` : "Note" }));
    const acts = (contact.activityLog ?? []).map((a: any) => ({ kind: "activity" as const, ...a, text: a.note, label: a.type }));
    return [...notes, ...acts].sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [contact]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof entries>();
    for (const e of entries) {
      const key = new Date(e.date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    return Array.from(map.entries());
  }, [entries]);

  const openTasks = tasks.filter((t) => !t.done);

  function submitPopup() {
    if (popup === "task") {
      createTask({
        desc: draft,
        due: taskDue || undefined,
        dueTime: taskTime || undefined,
        priority: taskPriority,
        notes: taskNotes || undefined,
        contactId,
      });
    } else if (popup === "note") {
      addNote({ id: contactId, subject: subject || undefined, text: draft });
    } else if (popup === "call" || popup === "email") {
      addActivity({ id: contactId, type: popup === "call" ? "Call" : "Email", subject: subject || undefined, note: draft });
    }
    closePopup();
  }

  function closePopup() {
    setPopup(null);
    setSubject("");
    setDraft("");
    setTaskDue("");
    setTaskTime("");
    setTaskPriority(TASK_PRIORITIES[1]);
    setTaskNotes("");
  }

  // Note/Call/Email logs get their subject prefilled with the kind, since
  // that's what it almost always says — still editable if this one needs a
  // more specific label.
  const SUBJECT_DEFAULTS: Record<string, string> = { note: "Note", call: "Call", email: "Email" };

  function openPopup(kind: "task" | "note" | "call" | "email") {
    setSubject(SUBJECT_DEFAULTS[kind] ?? "");
    setPopup(kind);
  }

  return (
    <div>
      <h2 className="text-base font-semibold mb-3" style={{ color: "var(--text)" }}>Activity</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        <button className="activity-btn activity-btn-task" title="Task / Reminder" onClick={() => openPopup("task")}><CalendarClock size={14} /> Task</button>
        <button className="activity-btn activity-btn-note" title="Note" onClick={() => openPopup("note")}><StickyNote size={14} /> Note</button>
        <button className="activity-btn activity-btn-call" title="Call" onClick={() => openPopup("call")}><Phone size={14} /> Call</button>
        <button className="activity-btn activity-btn-email" title="Email" onClick={() => openPopup("email")}><Mail size={14} /> Email</button>
      </div>

      <div className="collapsible-header" onClick={() => setCollapsedUpcoming((v) => !v)}>
        {collapsedUpcoming ? "▸" : "▾"} Upcoming &amp; Overdue ({openTasks.length})
      </div>
      {!collapsedUpcoming && (
        <div className="space-y-1.5 mb-3">
          {openTasks.length === 0 && <p className="text-sm text-slate-400">Nothing open.</p>}
          {openTasks.map((t) => (
            <div
              key={t._id}
              id={`task-${t._id}`}
              className="panel p-3 flex items-center justify-between"
              style={highlightTaskId === t._id ? { outline: "2px solid var(--accent-ring)" } : undefined}
            >
              {/* Checkbox and description are deliberately not nested in one
                  <label> — that would make clicking the description toggle
                  the checkbox too (marking it done and making it vanish)
                  instead of opening the edit view. */}
              <div className="flex items-center gap-2 text-sm min-w-0 flex-1">
                <input type="checkbox" checked={t.done} onChange={() => toggleTaskDone({ id: t._id })} />
                <button type="button" className="text-left truncate hover:underline" onClick={() => setEditingTaskId(t._id)}>
                  {t.desc} {t.due && <span className="text-xs text-slate-400">— due {t.due}</span>}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {groups.map(([month, items]) => (
        <div key={month}>
          <div className="collapsible-header" onClick={() => setCollapsedMonths((m) => ({ ...m, [month]: !m[month] }))}>
            {collapsedMonths[month] ? "▸" : "▾"} {month} ({items.length})
          </div>
          {!collapsedMonths[month] && (
            <div className="space-y-1.5 mb-3">
              {items.map((e: any) => {
                const long = e.text.length > 220;
                const isExpanded = expanded[e.id];
                return (
                  <div key={e.id} className="panel p-3 group">
                    <div className="flex items-center justify-between mb-1">
                      <span className="pill pill-slate">{e.label}</span>
                      <span className="text-xs text-slate-400">{new Date(e.date).toLocaleString()}</span>
                    </div>
                    {e.subject && <div className="text-sm font-semibold mb-0.5 break-words">{e.subject}</div>}
                    <div style={isExpanded ? { maxHeight: 320, overflowY: "auto" } : undefined}>
                      <p className="text-sm whitespace-pre-wrap break-words">
                        {long && !isExpanded ? e.text.slice(0, 220) + "…" : e.text}
                      </p>
                    </div>
                    {long && (
                      <button className="expand-btn" onClick={() => setExpanded((s) => ({ ...s, [e.id]: !s[e.id] }))}>
                        {isExpanded ? <><ChevronUp size={12} /> Show less</> : <><ChevronDown size={12} /> Show more</>}
                      </button>
                    )}
                    <div className="flex gap-3 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="btn-text text-xs" onClick={() => setEditing({ kind: e.kind, id: e.id, subject: e.subject ?? "", text: e.text })}>Edit</button>
                      <button className="btn-danger-text text-xs" onClick={() => setDeleting({ kind: e.kind, id: e.id })}>Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ))}

      <Modal
        open={popup !== null}
        onClose={closePopup}
        title={popup === "task" ? "New Task / Reminder" : popup === "note" ? "New Note" : popup === "call" ? "Log a Call" : "Log an Email"}
      >
        <div className="space-y-3">
          {popup === "task" ? (
            <>
              <label className="field-label">Subject</label>
              <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Date</label>
                  <input type="date" className="input" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
                  <DatePresets onPick={setTaskDue} />
                </div>
                <div>
                  <label className="field-label">Time</label>
                  <input type="time" className="input" value={taskTime} onChange={(e) => setTaskTime(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="field-label">Priority</label>
                <select className="input" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)}>
                  {TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Description</label>
                <textarea className="input" rows={3} value={taskNotes} onChange={(e) => setTaskNotes(e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <label className="field-label">Subject</label>
              <input className="input mb-3" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <label className="field-label">Comments</label>
              {/* Subject comes prefilled, so start the cursor where there's
                  actually something to write. */}
              <textarea className="input" rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="What happened..." autoFocus />
            </>
          )}
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={closePopup}>Cancel</button>
            <button
              className="btn-primary"
              onClick={submitPopup}
              disabled={popup === "task" ? !draft.trim() : !subject.trim() && !draft.trim()}
            >
              Save
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title="Edit entry">
        <div className="space-y-3">
          <div>
            <label className="field-label">Subject</label>
            <input className="input" value={editing?.subject ?? ""} onChange={(e) => setEditing((s) => s && { ...s, subject: e.target.value })} />
          </div>
          <div>
            <label className="field-label">Comments</label>
            <textarea className="input" rows={4} value={editing?.text ?? ""} onChange={(e) => setEditing((s) => s && { ...s, text: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            <button
              className="btn-primary"
              onClick={async () => {
                if (!editing) return;
                if (editing.kind === "note") await updateNote({ id: contactId, noteId: editing.id, subject: editing.subject || undefined, text: editing.text });
                else await updateActivity({ id: contactId, activityId: editing.id, subject: editing.subject || undefined, note: editing.text });
                setEditing(null);
              }}
            >
              Save
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete entry"
        message="Delete this activity entry?"
        onConfirm={async () => {
          if (!deleting) return;
          if (deleting.kind === "note") await removeNote({ id: contactId, noteId: deleting.id });
          else await removeActivity({ id: contactId, activityId: deleting.id });
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />

      <EditTaskModal
        task={tasks.find((t) => t._id === editingTaskId) ?? null}
        onClose={() => setEditingTaskId(null)}
        dealItems={dealItems}
        contactItems={contactItems}
        companyItems={companyItems}
      />
    </div>
  );
}
