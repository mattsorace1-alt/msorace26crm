"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import ContactDetailView from "@/components/ContactDetailView";
import EntityCombobox from "@/components/EntityCombobox";
import FilterMultiSelect from "@/components/FilterMultiSelect";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import QuickContactForm from "@/components/QuickContactForm";
import FullContactForm from "@/components/FullContactForm";
import FullAccountForm from "@/components/FullAccountForm";
import ResizableTh from "@/components/ResizableTh";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { InlineText, InlineSelect, InlineCurrency } from "@/components/InlineEdit";
import BackLink, { withBack } from "@/components/BackLink";
import {
  DEAL_STAGES, LEASE_TYPES, LEASE_ESCALATION_OPTIONS, LEASE_RENEWAL_OPTIONS, DEFAULT_TENANTS, US_STATES, LISTING_INTEREST_LEVELS, LOI_STATUSES,
} from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { yearsRemaining, formatYearsRemaining } from "@/lib/dateMath";
import { geocodeCityState } from "@/lib/geocode";
import { downloadCSV } from "@/lib/csvExport";
import { recordVisit } from "@/lib/recentlyViewed";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import { dealTitle } from "@/lib/dealDisplay";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import { subtypeForTenant, typeForTenant, DEFAULT_TENANT_TYPES } from "@/lib/tenantTypes";
import SuggestedChip from "@/components/SuggestedChip";
import ImportListingsModal from "@/components/ImportListingsModal";
import MatchReasonTag from "@/components/MatchReasonTag";
import DuplicateBadge from "@/components/DuplicateBadge";
import { useDuplicateDealIds } from "@/lib/useDuplicateIds";
import PinToWorkspace from "@/components/PinToWorkspace";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import BulkPinBar from "@/components/BulkPinBar";
import EmptyState from "@/components/EmptyState";
import { Building2, MapPin } from "lucide-react";

const PROPERTIES_COL_DEFAULTS = [20, 40, 234, 130, 130, 208, 130, 130, 130, 150, 130, 1];

export default function PropertiesPage() {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("properties", PROPERTIES_COL_DEFAULTS, { 10: 110 });
  const deals = useQuery(api.deals.list);
  const contacts = useQuery(api.contacts.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  // Falls back to the built-in seed while the live, Manage-Lists-editable
  // map is still loading, so filtering works on first render instead of
  // briefly treating every tenant as unclassified.
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap) ?? DEFAULT_TENANT_TYPES;
  const duplicateDealIds = useDuplicateDealIds();
  const updateDeal = useMutation(api.deals.update);
  const removeDeal = useMutation(api.deals.remove);
  const contactNameById = new Map((contacts ?? []).map((c) => [c._id, c.name]));

  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);

  const [search, setSearch] = useState("");
  const [tenantFilter, setTenantFilter] = useState<string[]>([]);
  const [stageFilter, setStageFilter] = useState<string[]>([]);
  const [subtypeFilter, setSubtypeFilter] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [delId, setDelId] = useState<Id<"deals"> | null>(null);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [view, setView] = useState<"table" | "board">("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const wsReasonByDeal = new Map<string, string>();
  const filtered = (deals ?? []).filter((d) => {
    const matchesSearch = [d.property, d.tenant, d.address, d.city, d.state]
      .filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase());
    const matchesTenant = tenantFilter.length === 0 || tenantFilter.includes(d.tenant ?? "");
    const matchesStage = stageFilter.length === 0 || stageFilter.includes(d.stage);
    // Fall back to the tenant's implied Subtype only when the property's
    // own Subtype field is blank — an explicitly set Subtype always wins,
    // this just fills the gap when nobody has set one by hand yet.
    const matchesSubtype = subtypeFilter.length === 0
      || subtypeFilter.includes(d.subtype ?? "")
      || (!d.subtype && !!subtypeForTenant(tenantTypeMap, d.tenant) && subtypeFilter.includes(subtypeForTenant(tenantTypeMap, d.tenant)!));
    // Strictly pinned-only while a workspace is active — see contacts/page.tsx.
    let matchesWorkspace = true;
    if (activeWorkspace) {
      matchesWorkspace = (activeWorkspace.pinnedDealIds ?? []).includes(d._id);
      if (matchesWorkspace) wsReasonByDeal.set(d._id, "Pinned");
    }
    return matchesSearch && matchesTenant && matchesStage && matchesSubtype && matchesWorkspace;
  });

  return (
    <div>
      <WorkspaceBanner workspace={activeWorkspace} note="the list below is narrowed to it." />
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="page-title">Properties</h1>
          <p className="page-subtitle">Every property in sourcing, underwriting, or under contract.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex rounded-md overflow-hidden border" style={{ borderColor: "var(--border)" }}>
            <button
              className="px-3 py-1.5 text-sm"
              style={{ background: view === "table" ? "var(--accent)" : "transparent", color: view === "table" ? "#fff" : "var(--text-dim)" }}
              onClick={() => setView("table")}
            >
              Table
            </button>
            <button
              className="px-3 py-1.5 text-sm"
              style={{ background: view === "board" ? "var(--accent)" : "transparent", color: view === "board" ? "#fff" : "var(--text-dim)" }}
              onClick={() => setView("board")}
            >
              Board
            </button>
          </div>
          <input
            className="input" style={{ width: "16rem" }}
            placeholder="Search property, tenant, address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <FilterMultiSelect label="Tenant" values={tenantFilter} options={tenantOptions} onChange={setTenantFilter} />
          <FilterMultiSelect label="Stage" values={stageFilter} options={DEAL_STAGES} onChange={setStageFilter} />
          <FilterMultiSelect label="Subtype" values={subtypeFilter} options={subtypeOptions} onChange={setSubtypeFilter} />
          <button
            className="btn-secondary whitespace-nowrap"
            onClick={() =>
              downloadCSV("properties", filtered, [
                { header: "Property", value: (d) => `${dealTitle(d)} - ${d.address || ""}` },
                { header: "City", value: (d) => d.city ?? "" },
                { header: "State", value: (d) => d.state ?? "" },
                { header: "Tenant", value: (d) => d.tenant ?? "" },
                { header: "Property Description", value: (d) => d.property ?? "" },
                { header: "Type", value: (d) => d.propertyType ?? "" },
                { header: "Subtype", value: (d) => d.subtype ?? "" },
                { header: "Stage", value: (d) => d.stage },
                { header: "Contact", value: (d) => (d.contactId ? contactNameById.get(d.contactId) ?? "" : "") },
                { header: "Last Contacted", value: (d) => d.lastContacted ?? "" },
              ])
            }
          >
            Export CSV
          </button>
          <button className="btn-secondary whitespace-nowrap" onClick={() => setImportOpen(true)}>
            Import CSV
          </button>
          <button onClick={() => setAddOpen(true)} className="btn-primary whitespace-nowrap">
            + Add property
          </button>
        </div>
      </div>

      {view === "board" ? (
        <PropertiesBoard deals={filtered} onMoveStage={(id, stage) => updateDeal({ id, stage })} />
      ) : (
      <>
      <BulkPinBar kind="deal" selectedIds={Array.from(selected)} onDone={() => setSelected(new Set())} />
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
                  checked={filtered.length > 0 && filtered.every((d) => selected.has(d._id))}
                  onChange={() => {
                    if (filtered.every((d) => selected.has(d._id))) setSelected(new Set());
                    else setSelected(new Set(filtered.map((d) => d._id)));
                  }}
                />
              </ResizableTh>
              <ResizableTh index={-1}></ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Property</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>City / State</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Tenant</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Property Description</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Subtype</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>Contact</ResizableTh>
              <ResizableTh index={9} onResizeStart={startResize}>Workspaces</ResizableTh>
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d) => (
              <tr key={d._id} className="group">
                <td>
                  <input type="checkbox" checked={selected.has(d._id)} onChange={() => toggleSelect(d._id)} />
                </td>
                <td>
                  {(() => {
                    const mapsQuery =
                      d.lat != null && d.lng != null
                        ? `${d.lat},${d.lng}`
                        : [d.address, d.city, d.state].filter(Boolean).join(", ");
                    if (!mapsQuery) return null;
                    return (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View on Google Maps"
                        className="inline-flex items-center justify-center"
                        style={{ color: "var(--text-dimmer)" }}
                      >
                        <MapPin size={15} />
                      </a>
                    );
                  })()}
                </td>
                <td>
                  <Link href={`/properties?edit=${d._id}`} className="font-semibold hover:underline block" style={{ color: "var(--text)" }}>
                    {dealTitle(d)} - {d.address || "No address"}
                  </Link>
                  {duplicateDealIds.has(d._id) && <DuplicateBadge />}
                  {activeWorkspace && <MatchReasonTag reason={wsReasonByDeal.get(d._id)} />}
                </td>
                <td>
                  <div className="flex items-center">
                    <InlineText className="!w-auto" value={d.city ?? ""} onCommit={(city) => updateDeal({ id: d._id, city })} placeholder="City" />
                    {(d.city || d.state) && <span className="text-slate-400 mr-1">,</span>}
                    <InlineText className="!w-auto" value={d.state ?? ""} onCommit={(state) => updateDeal({ id: d._id, state })} placeholder="State" />
                  </div>
                </td>
                <td>
                  <InlineSelect value={d.tenant ?? ""} options={tenantOptions} onCommit={(tenant) => updateDeal({ id: d._id, tenant })} createLabel="tenant" placeholder="—" />
                </td>
                <td>
                  <InlineText value={d.property ?? ""} onCommit={(property) => updateDeal({ id: d._id, property })} placeholder="—" />
                </td>
                <td>
                  <InlineSelect value={d.propertyType ?? ""} options={typeOptions} onCommit={(propertyType) => updateDeal({ id: d._id, propertyType })} createLabel="type" placeholder="—" />
                  {!d.propertyType && typeForTenant(tenantTypeMap, d.tenant) && (
                    <SuggestedChip
                      label={typeForTenant(tenantTypeMap, d.tenant)!}
                      onApply={() => updateDeal({ id: d._id, propertyType: typeForTenant(tenantTypeMap, d.tenant)! })}
                    />
                  )}
                </td>
                <td>
                  <InlineSelect value={d.subtype ?? ""} options={subtypeOptions} onCommit={(subtype) => updateDeal({ id: d._id, subtype })} createLabel="subtype" placeholder="—" />
                  {!d.subtype && subtypeForTenant(tenantTypeMap, d.tenant) && (
                    <SuggestedChip
                      label={subtypeForTenant(tenantTypeMap, d.tenant)!}
                      onApply={() => updateDeal({ id: d._id, subtype: subtypeForTenant(tenantTypeMap, d.tenant)! })}
                    />
                  )}
                </td>
                <td>
                  {d.contactId ? (
                    <ContactLink id={d.contactId} onSelect={setOpenContactId} />
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td>
                  <WorkspaceMultiSelect kind="deal" recordId={d._id} />
                </td>
                <td className="text-slate-500">{d.lastContacted ? new Date(d.lastContacted).toLocaleDateString() : "—"}</td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <Link href={`/properties?edit=${d._id}`} className="btn-text">Edit</Link>
                    <button className="btn-danger-text" onClick={() => setDelId(d._id)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={12}><EmptyState icon={Building2} message="No properties yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>
      </>
      )}

      <AddPropertyModal open={addOpen} onClose={() => setAddOpen(false)} />
      <ImportListingsModal open={importOpen} onClose={() => setImportOpen(false)} />

      <Suspense fallback={null}>
        <EditPropertyPanel />
      </Suspense>

      <ConfirmDialog
        open={delId !== null}
        title="Delete property"
        message="Delete this property? Any BOVs or listing activity tied only to it will be permanently removed."
        onConfirm={async () => { if (delId) await removeDeal({ id: delId }); setDelId(null); }}
        onCancel={() => setDelId(null)}
      />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}

function ContactLink({ id, onSelect }: { id: Id<"contacts">; onSelect: (id: Id<"contacts">) => void }) {
  const contact = useQuery(api.contacts.get, { id });
  if (!contact) return <span className="text-slate-400">—</span>;
  return (
    <button type="button" className="hover:underline" style={{ color: "var(--text-dim)" }} onClick={() => onSelect(id)}>
      {contact.name}
    </button>
  );
}

// ---------- Add property ----------
function AddPropertyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const createDeal = useMutation(api.deals.create);
  const setDealCoords = useMutation(api.deals.setCoords);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap) ?? DEFAULT_TENANT_TYPES;

  const [property, setProperty] = useState("");
  const [stage, setStage] = useState("");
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
  const [contactId, setContactId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  const [pendingAccountId, setPendingAccountId] = useState<string | null>(null);

  const isDuplicateAddress = useQuery(
    api.deals.checkDuplicateAddress,
    address.trim() ? { address: address.trim() } : "skip"
  );

  const selectedContact = (contacts ?? []).find((c) => c._id === contactId);
  // Account auto-fills and locks to the contact's *current* account —
  // re-derived live from the contact record, never cached (rule 6).
  const accountId = selectedContact?.companyId;
  const accountName = selectedContact?.companyName;
  const leaseTermRemaining = yearsRemaining(leaseExpiration || undefined);

  useEffect(() => {
    if (!open) {
      setProperty(""); setStage(""); setTenant(""); setFranchisee(""); setPropertyType(""); setSubtype("");
      setAddress(""); setCity(""); setState(""); setZip(""); setLat(null); setLng(null);
      setYearBuilt(""); setLotSize(""); setBuildingSize(""); setLeaseType(""); setLeaseExpiration("");
      setContactId(null); setNotes(""); setError(""); setPendingAccountId(null);
    }
  }, [open]);

  const router = useRouter();
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));

  async function handleSave() {
    if (!stage) { setError("Pick a stage first."); return; }
    if (!address.trim()) { setError("Street address is required."); return; }
    if (isDuplicateAddress) { setError("A property with this street address already exists."); return; }
    if (!contactId) { setError("Pick a contact for this property first."); return; }
    if (!accountId) { setError("That contact has no account — pick a contact whose account is set."); return; }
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
      stage,
      contactId: contactId as Id<"contacts">,
      accountId: accountId as Id<"accounts">,
      notes: notes || undefined,
    });
    if (lat == null && city && state) {
      const coords = await geocodeCityState(city, state);
      if (coords) await setDealCoords({ id: newId, lat: coords.lat, lng: coords.lng });
    } else if (lat != null && lng != null) {
      await setDealCoords({ id: newId, lat, lng });
    }
    autoPin("deal", newId);
    onClose();
    router.push(`/properties?edit=${newId}`);
  }

  return (
    <Modal open={open} onClose={onClose} title="Add property" xl>
      <div className="space-y-2 form-fields">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">Stage</label>
            <InlineSelect value={stage} options={DEAL_STAGES} allowCreate={false} onCommit={setStage} placeholder="—" />
          </div>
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
            {!propertyType && typeForTenant(tenantTypeMap, tenant) && (
              <SuggestedChip label={typeForTenant(tenantTypeMap, tenant)!} onApply={() => setPropertyType(typeForTenant(tenantTypeMap, tenant)!)} />
            )}
          </div>
          <div>
            <label className="field-label">Subtype</label>
            <InlineSelect value={subtype} options={subtypeOptions} onCommit={setSubtype} createLabel="subtype" placeholder="—" />
            {!subtype && subtypeForTenant(tenantTypeMap, tenant) && (
              <SuggestedChip label={subtypeForTenant(tenantTypeMap, tenant)!} onApply={() => setSubtype(subtypeForTenant(tenantTypeMap, tenant)!)} />
            )}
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
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Contact (required)</label>
            <EntityCombobox
              items={contactItems}
              value={contactId}
              onSelect={setContactId}
              onCreateNew={(q) => { setQuickContactName(q); setQuickContactOpen(true); }}
              placeholder="Search contacts..."
              createLabel="Contact"
            />
          </div>
          <div>
            <label className="field-label">Account (required, auto-filled from contact)</label>
            <div className="inline-cell-empty text-sm" style={{ padding: "9px 12px", background: "var(--panel-2)", borderRadius: 8 }}>
              {accountName || "Pick a contact first"}
            </div>
          </div>
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="text-sm" style={{ color: "var(--danger-text)" }}>{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button className="btn-secondary" onClick={onClose}>Back</button>
          <button className="btn-primary" onClick={handleSave}>Add property</button>
        </div>
      </div>

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="Add contact" xl>
        <FullContactForm
          initialName={quickContactName}
          companies={companies ?? []}
          pendingAccountId={pendingAccountId}
          onCreateAccount={(q) => { setQuickCompanyName(q); setQuickCompanyOpen(true); }}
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

// ---------- Edit property (wide panel) ----------
// Embeddable like ContactDetailView/CompanyDetailView: pass `id`+`onClose`
// to render this in place (no navigation at all, e.g. from the Listings
// page) so the dimmed background behind it stays exactly whatever page you
// were actually looking at — opening a listing used to always navigate to
// /properties?edit=X, which is a real route change, so the blur showed the
// unrelated Properties list instead of the Listings table you'd been on.
// With no props (the Properties page's own usage), falls back to the
// ?edit= query param + router.back(), unchanged from before.
export function EditPropertyPanel({ id: propId, onClose }: { id?: Id<"deals">; onClose?: () => void } = {}) {
  const params = useSearchParams();
  const router = useRouter();
  const editId = propId ?? (params.get("edit") as Id<"deals"> | null);

  const deal = useQuery(api.deals.get, editId ? { id: editId } : "skip");
  const update = useMutation(api.deals.update);
  const setCoords = useMutation(api.deals.setCoords);
  const addNote = useMutation(api.deals.addNote);
  const updateNote = useMutation(api.deals.updateNote);
  const removeNote = useMutation(api.deals.removeNote);
  const createListing = useMutation(api.deals.createListing);
  const createContact = useMutation(api.contacts.create);
  const createCompany = useMutation(api.accounts.create);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap) ?? DEFAULT_TENANT_TYPES;

  const [newNote, setNewNote] = useState("");
  const [listingOpen, setListingOpen] = useState(false);
  const [addressDraft, setAddressDraft] = useState(deal?.address ?? "");
  useEffect(() => setAddressDraft(deal?.address ?? ""), [deal?.address]);
  useEffect(() => {
    if (deal && editId) {
      recordVisit({ id: editId, kind: "property", label: `${dealTitle(deal)} - ${deal.address || ""}`, href: `/properties?edit=${editId}` });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal?.tenant, deal?.property, deal?.address, editId]);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [underContractPromptOpen, setUnderContractPromptOpen] = useState(false);
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  if (!editId) return null;
  if (deal === undefined) return null;
  if (deal === null) return null;

  // Embedded callers (e.g. Listings) pass onClose and render this with no
  // navigation at all — closing just unmounts the overlay, leaving the
  // caller's own page/URL/scroll untouched. Otherwise (the Properties
  // page's own ?edit= usage) falls back to router.back() — rule 11's
  // behavior — so closing returns to wherever this was actually opened
  // from, not a hardcoded router.push("/properties").
  const close = onClose ?? (() => router.back());

  return (
    <>
    <Modal open={true} onClose={close} title={`${dealTitle(deal)} - ${deal.address}`} xl scrollKey={`property-edit:${editId}`}>
      <div className="space-y-4 form-fields">
        <Suspense fallback={null}>
          <BackLink />
        </Suspense>
        <div className="flex items-center gap-2">
          <PinToWorkspace kind="deal" recordId={editId} />
          <WorkspaceMultiSelect kind="deal" recordId={editId} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FieldR label="Property Description">
            <InlineText value={deal.property ?? ""} onCommit={(property) => update({ id: editId, property })} placeholder="—" />
          </FieldR>
          <FieldR label="Concept">
            <InlineSelect value={deal.tenant ?? ""} options={tenantOptions} onCommit={(tenant) => update({ id: editId, tenant })} createLabel="tenant" />
          </FieldR>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <FieldR label="Franchisee / Operator">
            <InlineText value={deal.franchisee ?? ""} onCommit={(franchisee) => update({ id: editId, franchisee })} placeholder="—" />
          </FieldR>
          <FieldR label="Property Type">
            <InlineSelect value={deal.propertyType ?? ""} options={typeOptions} onCommit={(propertyType) => update({ id: editId, propertyType })} createLabel="type" />
            {!deal.propertyType && typeForTenant(tenantTypeMap, deal.tenant) && (
              <SuggestedChip
                label={typeForTenant(tenantTypeMap, deal.tenant)!}
                onApply={() => update({ id: editId, propertyType: typeForTenant(tenantTypeMap, deal.tenant)! })}
              />
            )}
          </FieldR>
          <FieldR label="Subtype">
            <InlineSelect value={deal.subtype ?? ""} options={subtypeOptions} onCommit={(subtype) => update({ id: editId, subtype })} createLabel="subtype" />
            {!deal.subtype && subtypeForTenant(tenantTypeMap, deal.tenant) && (
              <SuggestedChip
                label={subtypeForTenant(tenantTypeMap, deal.tenant)!}
                onApply={() => update({ id: editId, subtype: subtypeForTenant(tenantTypeMap, deal.tenant)! })}
              />
            )}
          </FieldR>
        </div>

        <FieldR label="Street Address">
          <AddressAutocomplete
            value={addressDraft}
            onChange={setAddressDraft}
            inputClassName="inline-cell"
            placeholder="Start typing an address..."
            onBlurCommit={(address) => { if (address !== (deal.address ?? "")) update({ id: editId, address }); }}
            onFill={(fill) => {
              update({ id: editId, address: fill.address, city: fill.city, state: fill.state, zip: fill.zip });
              setCoords({ id: editId, lat: fill.lat, lng: fill.lng });
            }}
          />
        </FieldR>

        <div className="grid grid-cols-3 gap-3">
          <FieldR label="City">
            <InlineText value={deal.city ?? ""} onCommit={(city) => update({ id: editId, city })} />
          </FieldR>
          <FieldR label="State">
            <InlineText value={deal.state ?? ""} onCommit={(state) => update({ id: editId, state })} />
          </FieldR>
          <FieldR label="Zip">
            <InlineText value={deal.zip ?? ""} onCommit={(zip) => update({ id: editId, zip })} placeholder="—" />
          </FieldR>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <FieldR label="Year Built">
            <InlineText value={deal.yearBuilt?.toString() ?? ""} onCommit={(v) => update({ id: editId, yearBuilt: v ? Number(v) : undefined })} />
          </FieldR>
          <FieldR label="Lot Size (ac)">
            <InlineText value={deal.lotSize?.toString() ?? ""} onCommit={(v) => update({ id: editId, lotSize: v ? Number(v) : undefined })} />
          </FieldR>
          <FieldR label="Building Size (sf)">
            <InlineText value={deal.buildingSize?.toString() ?? ""} onCommit={(v) => update({ id: editId, buildingSize: v ? Number(v) : undefined })} />
          </FieldR>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <FieldR label="Lease Type (optional)">
            <InlineSelect value={deal.leaseType ?? ""} options={LEASE_TYPES} allowCreate={false} onCommit={(leaseType) => update({ id: editId, leaseType })} />
          </FieldR>
          <FieldR label="Lease Expiration (optional)">
            <input type="date" className="inline-cell" value={deal.leaseExpiration ?? ""} onChange={(e) => update({ id: editId, leaseExpiration: e.target.value || undefined })} />
          </FieldR>
          <FieldR label="Lease Term Remaining">
            <div className="inline-cell-empty">{deal.leaseExpiration ? `${yearsRemaining(deal.leaseExpiration)} years` : "—"}</div>
          </FieldR>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <FieldR label="Base Rent ($/yr)">
            <InlineText value={deal.leaseBaseRent?.toString() ?? ""} onCommit={(v) => update({ id: editId, leaseBaseRent: v ? Number(v) : undefined })} placeholder="—" />
          </FieldR>
          <FieldR label="Escalations">
            <InlineSelect value={deal.leaseEscalations ?? ""} options={LEASE_ESCALATION_OPTIONS} createLabel="escalation" onCommit={(leaseEscalations) => update({ id: editId, leaseEscalations })} placeholder="—" />
          </FieldR>
          <FieldR label="Renewal Options">
            <InlineSelect value={deal.leaseRenewalOptions ?? ""} options={LEASE_RENEWAL_OPTIONS} createLabel="renewal option" onCommit={(leaseRenewalOptions) => update({ id: editId, leaseRenewalOptions })} placeholder="—" />
          </FieldR>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FieldR label="Stage">
            <InlineSelect
              value={deal.stage ?? ""}
              options={DEAL_STAGES}
              allowCreate={false}
              onCommit={(stage) => {
                if (stage === "Under Contract" && deal.stage !== "Under Contract") {
                  setUnderContractPromptOpen(true);
                } else {
                  update({ id: editId, stage });
                }
              }}
            />
          </FieldR>
        </div>

        {deal.stage === "Under Contract" && (
          <div className="panel p-3" style={{ background: "var(--panel-2)" }}>
            <div className="text-xs font-semibold mb-2" style={{ color: "var(--text-dim)" }}>DUE DILIGENCE / CLOSING</div>
            <div className="grid grid-cols-3 gap-3">
              <FieldR label="Contract Date">
                <input type="date" className="inline-cell" value={deal.contractDate ?? ""} onChange={(e) => update({ id: editId, contractDate: e.target.value || undefined })} />
              </FieldR>
              <FieldR label="DD Period Length (Days)">
                <InlineText value={deal.ddPeriodDays?.toString() ?? ""} onCommit={(v) => update({ id: editId, ddPeriodDays: v ? Number(v) : undefined })} placeholder="—" />
              </FieldR>
              <FieldR label="DD Period Expiration">
                <input type="date" className="inline-cell" value={deal.dueDiligenceExpiration ?? ""} onChange={(e) => update({ id: editId, dueDiligenceExpiration: e.target.value || undefined })} />
              </FieldR>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-2">
              <div />
              <FieldR label="Closing Period (Days)">
                <InlineText value={deal.closingPeriodDays?.toString() ?? ""} onCommit={(v) => update({ id: editId, closingPeriodDays: v ? Number(v) : undefined })} placeholder="—" />
              </FieldR>
              <FieldR label="Closing Date">
                <input type="date" className="inline-cell" value={deal.targetClose ?? ""} onChange={(e) => update({ id: editId, targetClose: e.target.value || undefined })} />
              </FieldR>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-2">
              <FieldR label="Earnest Money Deposit">
                <InlineCurrency value={deal.earnestMoneyDeposit} onCommit={(earnestMoneyDeposit) => update({ id: editId, earnestMoneyDeposit })} />
              </FieldR>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <FieldR label="Contact">
            {contactPickerOpen ? (
              <EntityCombobox
                items={contactItems}
                value={deal.contactId ?? null}
                onSelect={(id) => {
                  const picked = (contacts ?? []).find((c) => c._id === id);
                  if (picked?.companyId) {
                    update({ id: editId, contactId: id as Id<"contacts">, accountId: picked.companyId as Id<"accounts"> });
                    setContactPickerOpen(false);
                  }
                }}
                onCreateNew={(q) => { setQuickContactName(q); setQuickContactOpen(true); }}
                placeholder="Search contacts..."
                createLabel="Contact"
              />
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" className="inline-cell hover:underline" style={{ color: "var(--accent-ring)" }} onClick={() => setOpenContactId(deal.contactId ?? null)}>
                  {deal.contactName || "—"}
                </button>
                <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setContactPickerOpen(true)}>
                  + Add
                </button>
              </div>
            )}
          </FieldR>
          <FieldR label="Account">
            {accountPickerOpen ? (
              <EntityCombobox
                items={companyItems}
                value={deal.accountId ?? null}
                onSelect={(id) => {
                  update({ id: editId, accountId: id as Id<"accounts"> });
                  setAccountPickerOpen(false);
                }}
                onCreateNew={(q) => { setQuickCompanyName(q); setQuickCompanyOpen(true); }}
                placeholder="Search accounts..."
                createLabel="Account"
              />
            ) : (
              <div className="flex items-center gap-2">
                <Link href={withBack(`/companies/${deal.accountId}`, `/properties?edit=${editId}`, deal.tenant)} className="inline-cell hover:underline" style={{ color: "var(--accent-ring)" }}>
                  {deal.accountName || "—"}
                </Link>
                <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setAccountPickerOpen(true)}>
                  + Add
                </button>
              </div>
            )}
          </FieldR>
        </div>

        {deal.isListing && (
          <div className="panel p-3" style={{ background: "var(--panel-2)" }}>
            <div className="text-xs font-semibold mb-2" style={{ color: "var(--text-dim)" }}>LISTING DETAILS</div>
            <div className="grid grid-cols-3 gap-3">
              <FieldR label="Purchase Price">
                <InlineCurrency value={deal.price} onCommit={(price) => update({ id: editId, price })} />
              </FieldR>
              <FieldR label="NOI">
                <InlineCurrency value={deal.noi} onCommit={(noi) => update({ id: editId, noi })} />
              </FieldR>
              <FieldR label="Cap Rate (derived)">
                <div className="inline-cell-empty">{deal.capRate ? `${deal.capRate}%` : "—"}</div>
              </FieldR>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-2">
              <FieldR label="Listing Expiration">
                <input type="date" className="inline-cell" value={deal.listingExpiration ?? ""} onChange={(e) => update({ id: editId, listingExpiration: e.target.value || undefined })} />
              </FieldR>
              <FieldR label="Lease Term at Listing">
                <InlineText value={deal.leaseTermAtListing ?? ""} onCommit={(v) => update({ id: editId, leaseTermAtListing: v })} />
              </FieldR>
            </div>
          </div>
        )}

        {deal.isListing && <MatchingBuyersSection dealId={editId} />}
        {deal.isListing && <ContactsForListingSection dealId={editId} />}
        {deal.isListing && <LoisForPropertySection dealId={editId} />}

        <BovsForPropertySection dealId={editId} />

        <div className="pt-3 border-t" style={{ borderColor: "var(--border-soft)" }}>
          <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--text-dim)" }}>Notes Log</h3>
          <div className="space-y-2 mb-2 max-h-48 overflow-y-auto overflow-x-hidden">
            {(deal.notesLog ?? []).slice().reverse().map((n) => (
              <div key={n.id} className="panel p-2 text-sm group">
                <div className="text-xs text-slate-400 mb-1">{new Date(n.date).toLocaleString()}</div>
                <NoteRow
                  text={n.text}
                  onSave={(text) => updateNote({ id: editId, noteId: n.id, text })}
                  onDelete={() => removeNote({ id: editId, noteId: n.id })}
                />
              </div>
            ))}
            {(deal.notesLog ?? []).length === 0 && <p className="text-sm text-slate-400">No notes yet.</p>}
          </div>
          <div className="flex gap-2">
            <input className="input" placeholder="Add a note..." value={newNote} onChange={(e) => setNewNote(e.target.value)} />
            <button
              className="btn-secondary"
              onClick={async () => { if (newNote.trim()) { await addNote({ id: editId, text: newNote.trim() }); setNewNote(""); } }}
            >
              Add
            </button>
          </div>
        </div>

        {!deal.isListing && (
          <div className="flex gap-2 pt-2 border-t" style={{ borderColor: "var(--border-soft)" }}>
            <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setListingOpen(true)}>Create Listing</button>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button className="btn-secondary" onClick={close}>Close</button>
        </div>
      </div>

      <CreateListingModal
        open={listingOpen}
        onClose={() => setListingOpen(false)}
        deal={deal}
        onCreate={async (payload) => { await createListing({ id: editId, ...payload }); setListingOpen(false); }}
      />

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="New contact">
        <QuickContactForm
          initialName={quickContactName}
          companies={(companies ?? []).map((c) => ({ id: c._id, name: c.name }))}
          onCreateAccount={() => setQuickCompanyOpen(true)}
          onCancel={() => setQuickContactOpen(false)}
          onCreate={async (name, cId) => {
            const newContactId = await createContact({ name, companyId: cId as Id<"accounts"> });
            autoPin("contact", newContactId);
            await update({ id: editId, contactId: newContactId, accountId: cId as Id<"accounts"> });
            setQuickContactOpen(false);
            setContactPickerOpen(false);
          }}
        />
      </Modal>

      <Modal open={quickCompanyOpen} onClose={() => setQuickCompanyOpen(false)} title="New account">
        <div className="space-y-3">
          <label className="field-label">Account name</label>
          <input className="input" autoFocus value={quickCompanyName} onChange={(e) => setQuickCompanyName(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setQuickCompanyOpen(false)}>Back</button>
            <button
              className="btn-primary"
              onClick={async () => {
                if (!quickCompanyName.trim()) return;
                const newAccountId = await createCompany({ name: quickCompanyName.trim() });
                autoPin("account", newAccountId);
                if (accountPickerOpen) {
                  await update({ id: editId, accountId: newAccountId });
                  setAccountPickerOpen(false);
                }
                setQuickCompanyOpen(false);
              }}
            >
              Create
            </button>
          </div>
        </div>
      </Modal>

      <UnderContractModal
        open={underContractPromptOpen}
        onClose={() => setUnderContractPromptOpen(false)}
        dealId={editId}
        onConfirm={async (payload) => {
          await update({ id: editId, stage: "Under Contract", ...payload });
          setUnderContractPromptOpen(false);
        }}
      />
    </Modal>
    {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </>
  );
}

// ---------- Move to Under Contract popup ----------
// Pre-fills DD period / closing period / EMD from the deal's accepted LOI
// (if any) since those terms are already known by the time the PSA is
// signed — still freely editable before confirming.
function UnderContractModal({
  open,
  onClose,
  dealId,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  dealId: Id<"deals">;
  onConfirm: (payload: { contractDate?: string; ddPeriodDays?: number; closingPeriodDays?: number; earnestMoneyDeposit?: number }) => Promise<void>;
}) {
  const lois = useQuery(api.lois.byDeal, open ? { dealId } : "skip");
  const accepted = (lois ?? []).find((l) => l.status === "Accepted");

  const [contractDate, setContractDate] = useState("");
  const [ddDays, setDdDays] = useState("");
  const [closingDays, setClosingDays] = useState("");
  const [emd, setEmd] = useState("");

  useEffect(() => {
    if (!open) return;
    setContractDate(new Date().toISOString().slice(0, 10));
    setDdDays(accepted?.ddPeriodDays?.toString() ?? "");
    setClosingDays(accepted?.closingPeriodDays?.toString() ?? "");
    setEmd(accepted?.earnestMoneyDeposit?.toString() ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accepted?._id]);

  return (
    <Modal open={open} onClose={onClose} title="Move to Under Contract">
      <div className="space-y-3">
        {accepted && (
          <p className="text-sm text-slate-500">Pre-filled from the accepted LOI — adjust if the PSA changed any terms.</p>
        )}
        <FieldR label="Contract Date">
          <input className="input" type="date" value={contractDate} onChange={(e) => setContractDate(e.target.value)} />
        </FieldR>
        <div className="grid grid-cols-2 gap-3">
          <FieldR label="DD Period Length (Days)">
            <input className="input" type="number" value={ddDays} onChange={(e) => setDdDays(e.target.value)} />
          </FieldR>
          <FieldR label="Closing Period (Days)">
            <input className="input" type="number" value={closingDays} onChange={(e) => setClosingDays(e.target.value)} />
          </FieldR>
        </div>
        <FieldR label="Earnest Money Deposit">
          <input className="input" type="number" value={emd} onChange={(e) => setEmd(e.target.value)} />
        </FieldR>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            onClick={() =>
              onConfirm({
                contractDate: contractDate || undefined,
                ddPeriodDays: ddDays ? Number(ddDays) : undefined,
                closingPeriodDays: closingDays ? Number(closingDays) : undefined,
                earnestMoneyDeposit: emd ? Number(emd) : undefined,
              })
            }
          >
            Move to Under Contract
          </button>
        </div>
      </div>
    </Modal>
  );
}

function NoteRow({ text, onSave, onDelete }: { text: string; onSave: (t: string) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  if (editing) {
    return (
      <div>
        <textarea className="input" rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex gap-2 mt-1">
          <button className="btn-text text-xs" onClick={() => { onSave(draft); setEditing(false); }}>Save</button>
          <button className="btn-text text-xs" onClick={() => { setDraft(text); setEditing(false); }}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="whitespace-pre-wrap">{text}</p>
      <div className="flex gap-3 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button className="btn-text text-xs" onClick={() => setEditing(true)}>Edit</button>
        <button className="btn-danger-text text-xs" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}

// Matches the Listings page's "Add listing" modal field-for-field (once a
// property is picked there) — Listing Expiration + Lease Expiration side by
// side, a calculated (not editable) Lease Term Remaining, Purchase
// Price/NOI, and a derived Cap Rate. No property picker here since the
// property is already fixed to whichever record this panel is open on.
function CreateListingModal({
  open, onClose, deal, onCreate,
}: {
  open: boolean;
  onClose: () => void;
  deal: any;
  onCreate: (payload: { listingExpiration?: string; leaseExpiration?: string; price?: number; noi?: number; leaseTermAtListing?: string }) => void;
}) {
  const [listingExpiration, setListingExpiration] = useState("");
  const [leaseExpiration, setLeaseExpiration] = useState(deal?.leaseExpiration ?? "");
  const [price, setPrice] = useState(deal?.price?.toString() ?? "");
  const [noi, setNoi] = useState(deal?.noi?.toString() ?? "");

  const capRate = price && noi ? Math.round((Number(noi) / Number(price)) * 100 * 100) / 100 : undefined;

  return (
    <Modal open={open} onClose={onClose} title="Create Listing" wide>
      <div className="space-y-4">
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
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            onClick={() => onCreate({
              listingExpiration: listingExpiration || undefined,
              leaseExpiration: leaseExpiration || undefined,
              price: price ? Number(price) : undefined,
              noi: noi ? Number(noi) : undefined,
              leaseTermAtListing: formatYearsRemaining(leaseExpiration || undefined),
            })}
          >
            Create Listing
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Pipeline board (drag a card between DEAL_STAGES columns) ----------
function PropertiesBoard({ deals, onMoveStage }: { deals: any[]; onMoveStage: (id: Id<"deals">, stage: string) => void }) {
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  return (
    <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: 400 }}>
      {DEAL_STAGES.map((stage) => {
        const cards = deals.filter((d) => d.stage === stage);
        return (
          <div
            key={stage}
            className="flex-shrink-0 rounded-md"
            style={{ width: 260, background: "var(--panel-2)", border: dragOverStage === stage ? "2px dashed var(--accent-ring)" : "2px dashed transparent" }}
            onDragOver={(e) => { e.preventDefault(); setDragOverStage(stage); }}
            onDragLeave={() => setDragOverStage((s) => (s === stage ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverStage(null);
              const id = e.dataTransfer.getData("text/plain");
              if (id) onMoveStage(id as Id<"deals">, stage);
            }}
          >
            <div className="px-3 py-2 text-xs font-semibold flex items-center justify-between" style={{ color: "var(--text-dim)" }}>
              <span>{stage}</span>
              <span className="pill pill-slate">{cards.length}</span>
            </div>
            <div className="px-2 pb-2 space-y-2" style={{ minHeight: 40 }}>
              {cards.map((d) => (
                <Link
                  key={d._id}
                  href={`/properties?edit=${d._id}`}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", d._id)}
                  className="block bg-white rounded-md p-3 border hover:shadow-sm transition-shadow cursor-grab"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="text-sm font-semibold truncate">{dealTitle(d)}</div>
                  <div className="text-xs text-slate-500 truncate">{d.address || "No address"}</div>
                </Link>
              ))}
              {cards.length === 0 && <div className="text-xs text-slate-400 px-1 py-2">No properties here.</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Smart buyer matching (deterministic property type + geography match) ----------
function MatchingBuyersSection({ dealId }: { dealId: Id<"deals"> }) {
  const matches = useQuery(api.buyerNeeds.matchesForDeal, { dealId });
  const logActivity = useMutation(api.listingActivity.create);
  const [logged, setLogged] = useState<Set<string>>(new Set());
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  if (matches === undefined) return null;

  return (
    <>
    <div className="panel p-3" style={{ background: "var(--panel-2)" }}>
      <div className="text-xs font-semibold mb-2" style={{ color: "var(--text-dim)" }}>
        MATCHING BUYER NEEDS
      </div>
      {matches.length === 0 && (
        <p className="text-sm text-slate-400">
          No open buyer needs currently match this property&apos;s type and location.
        </p>
      )}
      <div className="space-y-1.5">
        {matches.map((m) => (
          <div key={m._id} className="flex items-center justify-between bg-white rounded-md px-3 py-2 border" style={{ borderColor: "var(--border)" }}>
            <div className="min-w-0">
              <button type="button" className="text-sm font-medium hover:underline" style={{ color: "var(--accent-ring)" }} onClick={() => setOpenContactId(m.contactId ?? null)}>
                {m.contactName || "—"}
              </button>
              <div className="text-xs text-slate-500 truncate">
                {(m.propertyTypes ?? []).join(", ")} · {(m.geography ?? []).join(", ")}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0 ml-3">
              <button
                className="btn-text text-xs whitespace-nowrap"
                disabled={logged.has(m._id)}
                onClick={async () => {
                  if (!m.contactId) return;
                  await logActivity({ dealId, contactId: m.contactId });
                  setLogged((s) => new Set(s).add(m._id));
                }}
              >
                {logged.has(m._id) ? "Added ✓" : "+ Add to listing activity"}
              </button>
            </div>
          </div>
        ))}
      </div>

    </div>
    {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </>
  );
}

// ---------- BOVs tied to this property ----------
function BovsForPropertySection({ dealId }: { dealId: Id<"deals"> }) {
  const rows = useQuery(api.bovs.byDeal, { dealId });
  const create = useMutation(api.bovs.create);
  const remove = useMutation(api.bovs.remove);
  const isDup = useQuery(api.bovs.checkRecentDuplicate, { dealId });
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleAdd() {
    if (isDup) { setConfirmOpen(true); return; }
    await create({ dealId });
  }

  return (
    <div className="pt-3 border-t" style={{ borderColor: "var(--border-soft)" }}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-dim)" }}>BOVs/Proposals tied to this property</h3>
        <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={handleAdd}>+ Add BOV</button>
      </div>
      {(rows ?? []).length === 0 && <p className="text-sm text-slate-400">No BOVs/Proposals logged for this property yet.</p>}
      <div className="space-y-1.5">
        {(rows ?? []).map((b) => (
          <div key={b._id} className="panel p-2 text-sm flex items-center justify-between group">
            <div>
              <div className="font-medium">{b.contactName || "No contact"}</div>
              <div className="text-xs text-slate-400">Presented {b.datePresented ? new Date(b.datePresented).toLocaleDateString() : "—"}</div>
            </div>
            <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: b._id })}>Delete</button>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Recent BOV exists"
        message="A BOV was already sent for this property within the last 6 months — create another anyway?"
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={async () => { await create({ dealId }); setConfirmOpen(false); }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

// ---------- Letters of Intent tied to this listing ----------
function LoisForPropertySection({ dealId }: { dealId: Id<"deals"> }) {
  const rows = useQuery(api.lois.byDeal, { dealId });
  const createLoi = useMutation(api.lois.create);
  const updateLoi = useMutation(api.lois.update);
  const removeLoi = useMutation(api.lois.remove);
  const [formOpen, setFormOpen] = useState(false);

  const sorted = (rows ?? []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="pt-3 border-t" style={{ borderColor: "var(--border-soft)" }}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-dim)" }}>Letters of Intent</h3>
        <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => setFormOpen(true)}>+ Add LOI</button>
      </div>
      {sorted.length === 0 && <p className="text-sm text-slate-400">No LOIs logged for this listing yet.</p>}
      <div className="space-y-1.5">
        {sorted.map((l) => (
          <div key={l._id} className="panel p-2 text-sm group">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">{l.contactName || "No contact"}</div>
              <div className="flex items-center gap-2 shrink-0">
                <InlineSelect
                  value={l.status}
                  options={LOI_STATUSES}
                  allowCreate={false}
                  onCommit={(status) => updateLoi({ id: l._id, status })}
                />
                {l.status !== "Accepted" && (
                  <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={() => updateLoi({ id: l._id, status: "Accepted" })}>
                    Accept
                  </button>
                )}
              </div>
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {l.offerPrice != null ? `$${l.offerPrice.toLocaleString()}` : "—"}
              {" · DD "}{l.ddPeriodDays ?? "—"}{"d · Closing "}{l.closingPeriodDays ?? "—"}{"d · EMD "}
              {l.earnestMoneyDeposit != null ? `$${l.earnestMoneyDeposit.toLocaleString()}` : "—"}
            </div>
            <div className="flex items-center justify-between mt-1">
              <div className="text-xs text-slate-400">
                Submitted {l.submittedDate ? new Date(l.submittedDate).toLocaleDateString() : new Date(l.createdAt).toLocaleDateString()}
              </div>
              <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeLoi({ id: l._id })}>Delete</button>
            </div>
          </div>
        ))}
      </div>

      <LoiFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onCreate={async (payload) => { await createLoi({ dealId, ...payload }); setFormOpen(false); }}
      />
    </div>
  );
}

function LoiFormModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    contactId?: Id<"contacts">;
    offerPrice?: number;
    earnestMoneyDeposit?: number;
    ddPeriodDays?: number;
    closingPeriodDays?: number;
    submittedDate?: string;
    notes?: string;
  }) => Promise<void>;
}) {
  const contacts = useQuery(api.contacts.list);
  const [contactId, setContactId] = useState<string | null>(null);
  const [offerPrice, setOfferPrice] = useState("");
  const [emd, setEmd] = useState("");
  const [ddDays, setDdDays] = useState("");
  const [closingDays, setClosingDays] = useState("");
  const [submittedDate, setSubmittedDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));

  useEffect(() => {
    if (!open) return;
    setContactId(null);
    setOfferPrice("");
    setEmd("");
    setDdDays("");
    setClosingDays("");
    setSubmittedDate(new Date().toISOString().slice(0, 10));
    setNotes("");
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title="New LOI">
      <div className="space-y-3">
        <FieldR label="Buyer Contact">
          <EntityCombobox items={contactItems} value={contactId} onSelect={setContactId} placeholder="Search contacts..." allowCreate={false} />
        </FieldR>
        <div className="grid grid-cols-2 gap-3">
          <FieldR label="Offer Price">
            <input className="input" type="number" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} />
          </FieldR>
          <FieldR label="Earnest Money Deposit">
            <input className="input" type="number" value={emd} onChange={(e) => setEmd(e.target.value)} />
          </FieldR>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FieldR label="DD Period (Days)">
            <input className="input" type="number" value={ddDays} onChange={(e) => setDdDays(e.target.value)} />
          </FieldR>
          <FieldR label="Closing Period (Days)">
            <input className="input" type="number" value={closingDays} onChange={(e) => setClosingDays(e.target.value)} />
          </FieldR>
        </div>
        <FieldR label="Submitted Date">
          <input className="input" type="date" value={submittedDate} onChange={(e) => setSubmittedDate(e.target.value)} />
        </FieldR>
        <FieldR label="Notes">
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </FieldR>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            onClick={() =>
              onCreate({
                contactId: contactId ? (contactId as Id<"contacts">) : undefined,
                offerPrice: offerPrice ? Number(offerPrice) : undefined,
                earnestMoneyDeposit: emd ? Number(emd) : undefined,
                ddPeriodDays: ddDays ? Number(ddDays) : undefined,
                closingPeriodDays: closingDays ? Number(closingDays) : undefined,
                submittedDate: submittedDate || undefined,
                notes: notes.trim() || undefined,
              })
            }
          >
            Add LOI
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Contacts tied to this listing (buyer interest) ----------
function ContactsForListingSection({ dealId }: { dealId: Id<"deals"> }) {
  const rows = useQuery(api.listingActivity.byDeal, { dealId });
  const create = useMutation(api.listingActivity.create);
  const removeRow = useMutation(api.listingActivity.remove);
  const updateRow = useMutation(api.listingActivity.update);
  const allContacts = useQuery(api.contacts.list);
  const [addSearch, setAddSearch] = useState("");
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  const existingContactIds = new Set((rows ?? []).map((r) => r.contactId));
  const addMatches = addSearch
    ? (allContacts ?? []).filter((c) => !existingContactIds.has(c._id) && c.name.toLowerCase().includes(addSearch.toLowerCase()))
    : [];

  return (
    <>
    <div className="pt-3 border-t" style={{ borderColor: "var(--border-soft)" }}>
      <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--text-dim)" }}>Contacts tied to this listing</h3>
      <div className="relative mb-2">
        <input
          className="input"
          placeholder="Search contacts to add..."
          value={addSearch}
          onChange={(e) => setAddSearch(e.target.value)}
        />
        {addMatches.length > 0 && (
          <div className="dropdown-panel w-full">
            {addMatches.map((c) => (
              <div
                key={c._id}
                className="dropdown-option"
                onClick={async () => { await create({ dealId, contactId: c._id }); setAddSearch(""); }}
              >
                {c.name} <span className="text-slate-400">— {c.companyName}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {(rows ?? []).length === 0 && <p className="text-sm text-slate-400">No contacts tied to this listing yet.</p>}
      <div className="space-y-1.5">
        {(rows ?? []).map((r) => (
          <div key={r._id} className="panel p-2 text-sm flex items-center justify-between group">
            <div>
              {r.contact ? (
                <button type="button" className="font-medium hover:underline" style={{ color: "var(--accent-ring)" }} onClick={() => setOpenContactId(r.contactId)}>
                  {r.contact.name}
                </button>
              ) : (
                <span className="font-medium">Unknown contact</span>
              )}
              <div className="mt-1">
                <InlineSelect
                  value={r.interestLevel ?? ""}
                  options={LISTING_INTEREST_LEVELS}
                  allowCreate={false}
                  onCommit={(interestLevel) => updateRow({ id: r._id, interestLevel })}
                  placeholder="Interest level"
                />
              </div>
            </div>
            <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeRow({ id: r._id })}>Remove</button>
          </div>
        ))}
      </div>
    </div>
    {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </>
  );
}

function FieldR({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      {children}
    </div>
  );
}
