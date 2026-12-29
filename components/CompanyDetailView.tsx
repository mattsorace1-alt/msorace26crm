"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import ContactDetailView from "@/components/ContactDetailView";
import FileAttachments from "@/components/FileAttachments";
import BackLink, { withBack } from "@/components/BackLink";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import EntityCombobox from "@/components/EntityCombobox";
import Modal from "@/components/Modal";
import { InlineText, InlineLink, InlineSelect } from "@/components/InlineEdit";
import { DEAL_STAGES, US_STATES, LEASE_TYPES, DEFAULT_TENANTS } from "@/lib/constants";
import { dealTitle } from "@/lib/dealDisplay";
import { useMasterList } from "@/lib/useMasterList";
import { geocodeCityState } from "@/lib/geocode";
import { yearsRemaining, formatYearsRemaining } from "@/lib/dateMath";
import { recordVisit } from "@/lib/recentlyViewed";
import { useScrollRestoration } from "@/lib/useScrollRestoration";
import PinToWorkspace from "@/components/PinToWorkspace";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";

// Embeddable like ContactDetailView/EditPropertyPanel: pass `id`+`onClose`
// to render this in place (no navigation at all, e.g. from Tasks) so the
// dimmed background behind it stays exactly whatever page you were
// actually looking at, instead of always navigating to /companies/[id]
// and showing the Companies list behind it. With no props (reached via
// the sidebar, global search, or another route-based link), Close uses
// router.push to the Companies list rather than router.back() — back()
// depends on the browser's history stack having a usable entry and can
// silently do nothing if it doesn't (e.g. this was the first page loaded
// in the tab); push is deterministic no matter how this was reached.
export default function CompanyDetailView({
  id: propId, onClose,
}: { id?: Id<"accounts">; onClose?: () => void } = {}) {
  const params = useParams();
  const router = useRouter();
  const id = propId ?? (params.id as Id<"accounts">);
  const here = `/companies/${id}`;
  const close = onClose ?? (() => router.push("/companies"));
  const mainRef = useScrollRestoration<HTMLDivElement>(`company-main:${id}`);

  const account = useQuery(api.accounts.get, { id });
  const contacts = useQuery(api.accounts.contactsFor, { accountId: id });
  const deals = useQuery(api.deals.byAccount, { accountId: id });
  const bovs = useQuery(api.bovs.byAccount, { accountId: id });
  const allContacts = useQuery(api.contacts.list);
  const update = useMutation(api.accounts.update);
  const setAccountCoords = useMutation(api.accounts.setCoords);
  const updateContact = useMutation(api.contacts.update);
  const createContact = useMutation(api.contacts.create);
  const remove = useMutation(api.accounts.remove);
  const autoPin = useAutoPinOnCreate();
  const [delOpen, setDelOpen] = useState(false);
  const [addressDraft, setAddressDraft] = useState(account?.address ?? "");
  useEffect(() => setAddressDraft(account?.address ?? ""), [account?.address]);
  useEffect(() => {
    if (account) recordVisit({ id, kind: "account", label: account.name, href: here });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.name]);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const contactItems = (allContacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));

  if (account === undefined) return <div className="text-slate-400">Loading...</div>;
  if (account === null) return <div className="text-slate-400">Account not found.</div>;

  return (
    <div className="detail-overlay" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="detail-card detail-card-tall">
      <Suspense fallback={null}>
        <BackLink />
      </Suspense>
      <div className="flex items-start justify-between mb-6 flex-shrink-0">
        <div>
          <h1 className="page-title">{account.name}</h1>
          <div className="mt-2 flex items-center gap-2">
            <PinToWorkspace kind="account" recordId={id} />
            <WorkspaceMultiSelect kind="account" recordId={id} />
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" style={{ color: "var(--danger-text)" }} onClick={() => setDelOpen(true)}>Delete account</button>
          <button className="btn-primary" onClick={() => close()}>Close</button>
        </div>
      </div>

      <div className="detail-main" ref={mainRef}>
      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="panel p-5 space-y-3 form-fields">
          <h2 className="text-sm font-semibold mb-1" style={{ color: "var(--text-dim)" }}>Details</h2>
          <Field label="Name">
            <InlineText value={account.name} onCommit={(name) => update({ id, name })} />
          </Field>
          <Field label="Type">
            <div className="inline-cell-empty text-sm">{account.type || "—"} <span className="text-xs">(set from the Contact side)</span></div>
          </Field>
          <Field label="Phone">
            <InlineText value={account.phone ?? ""} onCommit={(phone) => update({ id, phone })} placeholder="—" />
          </Field>
          <Field label="Website">
            <InlineLink value={account.website ?? ""} onCommit={(website) => update({ id, website })} placeholder="—" />
          </Field>
          <Field label="LinkedIn">
            <InlineLink value={account.linkedin ?? ""} onCommit={(linkedin) => update({ id, linkedin })} placeholder="—" />
          </Field>
          <Field label="Address">
            <AddressAutocomplete
              value={addressDraft}
              onChange={setAddressDraft}
              inputClassName="inline-cell"
              placeholder="—"
              onBlurCommit={(address) => { if (address !== (account.address ?? "")) update({ id, address }); }}
              onFill={(fill) => {
                update({ id, address: fill.address, city: fill.city, state: fill.state });
                setAccountCoords({ id, lat: fill.lat, lng: fill.lng });
              }}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City">
              <InlineText value={account.city ?? ""} onCommit={(city) => update({ id, city })} placeholder="—" />
            </Field>
            <Field label="State">
              <InlineText value={account.state ?? ""} onCommit={(state) => update({ id, state })} placeholder="—" />
            </Field>
          </div>
        </div>
        <div className="panel p-5">
          <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--text-dim)" }}>Account Summary</h2>
          <textarea
            className="input"
            rows={8}
            defaultValue={account.summary ?? ""}
            onBlur={(e) => update({ id, summary: e.target.value })}
          />
        </div>
      </div>

      <div className="panel p-5 mb-6" style={{ borderColor: "var(--accent-ring)" }}>
        <h2 className="text-sm font-semibold mb-1" style={{ color: "var(--text-dim)" }}>
          AI Summary
          <span className="text-xs font-normal ml-2" style={{ color: "var(--text-dimmer)" }}>
            Synthesized from the Account Summary, notes, its contacts' Buyer Needs, and this account's website/LinkedIn — auto-refreshes on new notes/Account Summary changes, or ask Claude to refresh it
          </span>
          {account.aiSummaryPending && (
            <span className="text-xs font-normal ml-2" style={{ color: "var(--accent-ring)" }}>Updating…</span>
          )}
        </h2>
        <textarea
          className="input"
          rows={4}
          defaultValue={account.aiSummary ?? ""}
          onBlur={(e) => update({ id, aiSummary: e.target.value })}
          placeholder="No AI summary yet — ask Claude to generate one"
        />
      </div>

      <div className="panel p-5 mb-6">
        <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--text-dim)" }}>Files</h2>
        <FileAttachments accountId={id} />
      </div>

      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold" style={{ color: "var(--text)" }}>Contacts at this account</h2>
        <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setContactPickerOpen(true)}>
          + Add
        </button>
      </div>
      {contactPickerOpen && (
        <div className="mb-3" style={{ maxWidth: "20rem" }}>
          <EntityCombobox
            items={contactItems}
            value={null}
            onSelect={(contactId) => {
              updateContact({ id: contactId as Id<"contacts">, companyId: id });
              setContactPickerOpen(false);
            }}
            onCreateNew={(q) => { setQuickContactName(q); setQuickContactOpen(true); }}
            placeholder="Search contacts..."
            createLabel="Contact"
          />
        </div>
      )}
      <div className="space-y-1.5 mb-6">
        {(contacts ?? []).length === 0 && <p className="text-sm text-slate-400">No contacts linked yet.</p>}
        {(contacts ?? []).map((c) => (
          <div
            key={c._id}
            role="button"
            tabIndex={0}
            onClick={() => setOpenContactId(c._id)}
            onKeyDown={(e) => { if (e.key === "Enter") setOpenContactId(c._id); }}
            className="block panel p-3 hover:bg-slate-50 cursor-pointer"
          >
            <span className="font-medium text-sm">{c.name}</span>
            {c.type && <span className="pill pill-slate ml-2">{c.type}</span>}
          </div>
        ))}
      </div>

      <PropertiesForAccountSection here={here} deals={deals ?? []} accountId={id} contacts={contacts ?? []} />
      <ListingsForAccountSection here={here} ownDeals={deals ?? []} accountId={id} contacts={contacts ?? []} />
      <BovsForAccountSection here={here} rows={bovs ?? []} ownDeals={deals ?? []} />
      </div>

      <ConfirmDialog
        open={delOpen}
        title="Delete account"
        message={`Delete ${account.name}? Linked contacts will be unlinked, and every property/BOV/task referencing it will lose the reference.`}
        onConfirm={async () => { await remove({ id }); window.location.href = "/companies"; }}
        onCancel={() => setDelOpen(false)}
      />

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="New contact">
        <div className="space-y-3">
          <label className="field-label">Contact name</label>
          <input className="input" autoFocus value={quickContactName} onChange={(e) => setQuickContactName(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setQuickContactOpen(false)}>Back</button>
            <button
              className="btn-primary"
              onClick={async () => {
                if (!quickContactName.trim()) return;
                const newContactId = await createContact({ name: quickContactName.trim(), companyId: id });
                autoPin("contact", newContactId);
                setQuickContactName("");
                setQuickContactOpen(false);
                setContactPickerOpen(false);
              }}
            >
              Create
            </button>
          </div>
        </div>
      </Modal>
      </div>
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="field-label">{label}</label>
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

// ---------- Properties tied to this account ----------
function PropertiesForAccountSection({
  here, deals, accountId, contacts,
}: { here: string; deals: any[]; accountId: Id<"accounts">; contacts: any[] }) {
  const [addOpen, setAddOpen] = useState(false);
  return (
    <div className="detail-section">
      <SectionHeader
        title="Properties tied to this account"
        action={
          <button
            type="button"
            className="btn-text text-xs whitespace-nowrap"
            disabled={contacts.length === 0}
            title={contacts.length === 0 ? "Add a contact to this account first" : undefined}
            onClick={() => setAddOpen(true)}
            style={contacts.length === 0 ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
          >
            + Add property
          </button>
        }
      />
      {deals.length === 0 && <div className="detail-empty">No properties linked yet.</div>}
      {deals.map((d) => {
        const h = dealHeadline(d);
        return (
          <Link key={d._id} href={withBack(`/properties?edit=${d._id}`, here)} className="detail-list-item">
            <div className="n">{h.bold}</div>
            <div className="l">{h.sub || "No description"}</div>
          </Link>
        );
      })}
      {contacts.length > 0 && (
        <AddPropertyForAccountModal open={addOpen} onClose={() => setAddOpen(false)} accountId={accountId} contacts={contacts} />
      )}
    </div>
  );
}

// ---------- Add property (scoped to this account; contact picked from its linked contacts) ----------
function AddPropertyForAccountModal({
  open, onClose, accountId, contacts,
}: { open: boolean; onClose: () => void; accountId: Id<"accounts">; contacts: any[] }) {
  const createDeal = useMutation(api.deals.create);
  const setDealCoords = useMutation(api.deals.setCoords);
  const autoPin = useAutoPinOnCreate();

  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);

  const [contactId, setContactId] = useState<Id<"contacts"> | null>(contacts.length === 1 ? contacts[0]._id : null);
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
  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name }));

  function close() {
    setContactId(contacts.length === 1 ? contacts[0]._id : null);
    setProperty(""); setTenant(""); setFranchisee(""); setPropertyType(""); setSubtype("");
    setAddress(""); setCity(""); setState(""); setZip(""); setLat(null); setLng(null);
    setYearBuilt(""); setLotSize(""); setBuildingSize(""); setLeaseType(""); setLeaseExpiration("");
    setNotes(""); setError("");
    onClose();
  }

  async function handleSave() {
    if (!contactId) { setError("Pick which contact this property is tied to."); return; }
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
            <label className="field-label">Contact this property is tied to</label>
            <EntityCombobox items={contactItems} value={contactId} onSelect={(v) => setContactId(v as Id<"contacts">)} placeholder="Search contacts..." />
          </div>
          <div>
            <label className="field-label">Concept</label>
            <InlineSelect value={tenant} options={tenantOptions} onCommit={setTenant} createLabel="tenant" placeholder="Search or type a concept..." />
          </div>
        </div>
        <div>
          <label className="field-label">Property Description</label>
          <InlineText value={property} onCommit={setProperty} placeholder="—" />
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

// ---------- Listings tied to this account ----------
function ListingsForAccountSection({
  here, ownDeals, accountId, contacts,
}: { here: string; ownDeals: any[]; accountId: Id<"accounts">; contacts: any[] }) {
  const [addOpen, setAddOpen] = useState(false);
  const deals = ownDeals.filter((d) => d.isListing);
  const listableDeals = ownDeals.filter((d) => !d.isListing);
  return (
    <div className="detail-section">
      <SectionHeader
        title="Listings tied to this account"
        action={
          <button
            type="button"
            className="btn-text text-xs whitespace-nowrap"
            disabled={listableDeals.length === 0}
            title={listableDeals.length === 0 ? "No properties available to list yet" : undefined}
            onClick={() => setAddOpen(true)}
            style={listableDeals.length === 0 ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
          >
            + Add listing
          </button>
        }
      />
      {deals.length === 0 && <div className="detail-empty">None of this account&apos;s properties are currently listed.</div>}
      {deals.map((d) => {
        const h = dealHeadline(d);
        return (
          <Link key={d._id} href={withBack(`/properties?edit=${d._id}`, here)} className="detail-list-item" style={{ borderColor: "#7FE6CE" }}>
            <div className="n">{h.bold}</div>
            <div className="l">{h.sub || "No description"}</div>
          </Link>
        );
      })}
      <AddListingForAccountModal open={addOpen} onClose={() => setAddOpen(false)} listableDeals={listableDeals} />
    </div>
  );
}

// ---------- Add listing (scoped to this account's own properties) ----------
function AddListingForAccountModal({
  open, onClose, listableDeals,
}: { open: boolean; onClose: () => void; listableDeals: any[] }) {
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
            <label className="field-label">Pick one of this account&apos;s properties (not already listed)</label>
            {listableDeals.length === 0 && (
              <p className="text-sm text-slate-400">This account has no properties available to list yet — add a property first.</p>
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

// ---------- BOVs tied to this account ----------
function BovsForAccountSection({ here, rows, ownDeals }: { here: string; rows: any[]; ownDeals: any[] }) {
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
        title="BOVs/Proposals tied to this account"
        action={<button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setOpen(true)}>+ Add BOV</button>}
      />
      {rows.length === 0 && <div className="detail-empty">No BOVs/Proposals logged for this account yet.</div>}
      {rows.map((b) => {
        const deal = ownDeals.find((d) => d._id === b.dealId);
        return (
          <div key={b._id} className="detail-list-item flex items-center justify-between group">
            <div>
              <div className="n">{deal ? `${dealTitle(deal)} - ${deal.address || ""}` : "Property"}</div>
              <div className="l">Presented {b.datePresented ? new Date(b.datePresented).toLocaleDateString() : "—"}</div>
            </div>
            <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: b._id })}>Delete</button>
          </div>
        );
      })}
      <Modal open={open} onClose={() => setOpen(false)} title="New BOV">
        <div className="space-y-3">
          <label className="field-label">Property (this account&apos;s)</label>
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
