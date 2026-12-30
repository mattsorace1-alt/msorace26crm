"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import ContactDetailView from "@/components/ContactDetailView";
import { EditPropertyPanel } from "@/app/(app)/properties/page";
import ResizableTh from "@/components/ResizableTh";
import { InlineCurrency, InlineDate, InlineMultiSelect, InlineSelect, InlineText } from "@/components/InlineEdit";
import { withBack } from "@/components/BackLink";
import { ACCOUNT_CONTACT_TYPES, DEAL_STAGES, DEFAULT_TAGS, LISTING_INTEREST_LEVELS } from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { dealTitle } from "@/lib/dealDisplay";
import { formatYearsRemaining, formatMonthsDaysUntil } from "@/lib/dateMath";
import EmptyState from "@/components/EmptyState";
import { ClipboardList, Users } from "lucide-react";

const LISTINGS_COL_DEFAULTS = [260, 182, 100, 156, 143, 156, 130, 104, 156, 156];
// Interest Level (an InlineSelect stretched to fill its column, like Buyer
// Needs' Status) is the last data column here with no buffer column after
// it — same reason that one keeps a small reserved actions width instead
// of the floating hover-overlay used elsewhere.
const LISTINGS_ACTIVITY_COL_DEFAULTS = [143, 156, 104, 130, 247, 104, 143, 104, 91, 143, 70];

// Per-listing LOI summary for the table's LOIs column — count of LOIs still
// in play (excludes terminal Rejected/Withdrawn), plus whether one of them
// has been Accepted, so the badge can read "Accepted" instead of a count.
function loiCountsByDeal(lois: any[]): Map<string, { count: number; accepted: boolean }> {
  const map = new Map<string, { count: number; accepted: boolean }>();
  for (const l of lois) {
    const cur = map.get(l.dealId) ?? { count: 0, accepted: false };
    if (l.status !== "Rejected" && l.status !== "Withdrawn") cur.count++;
    if (l.status === "Accepted") cur.accepted = true;
    map.set(l.dealId, cur);
  }
  return map;
}

export default function ListingsPage() {
  const deals = useQuery(api.deals.list);
  const lois = useQuery(api.lois.list);
  const tenantOptions = useMasterList("tenants", []);
  const [addOpen, setAddOpen] = useState(false);
  const loiCounts = loiCountsByDeal(lois ?? []);
  // Embedded, not a route navigation (see EditPropertyPanel) — opening a
  // listing used to jump to /properties?edit=X, a real page change, so the
  // dimmed background behind it showed the unrelated Properties list
  // instead of this Listings table.
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);

  const listings = (deals ?? []).filter((d) => d.isListing);
  // One section per pipeline stage (DEAL_STAGES is already in pipeline
  // order), plus a catch-all for anything with a stage that doesn't match
  // one of those exactly (blank, or a legacy value) so a listing can never
  // silently disappear from this page.
  const knownStages = new Set(DEAL_STAGES);
  const otherStageListings = listings.filter((d) => !knownStages.has(d.stage ?? ""));

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Listings</h1>
          <p className="page-subtitle">Active listings and who&apos;s shown interest in them.</p>
        </div>
        <button className="btn-primary" onClick={() => setAddOpen(true)}>+ Add listing</button>
      </div>

      {DEAL_STAGES.map((stage) => (
        <ListingsStageSection
          key={stage}
          title={stage}
          rows={listings.filter((d) => d.stage === stage)}
          storageKey={`listings-${stage.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          tenantOptions={tenantOptions}
          onOpenDeal={setOpenDealId}
          loiCounts={loiCounts}
        />
      ))}
      {otherStageListings.length > 0 && (
        <ListingsStageSection
          title="Other"
          rows={otherStageListings}
          storageKey="listings-other"
          tenantOptions={tenantOptions}
          onOpenDeal={setOpenDealId}
          loiCounts={loiCounts}
        />
      )}

      <ListingDetailSection deals={deals ?? []} />

      <AddListingModal open={addOpen} onClose={() => setAddOpen(false)} deals={(deals ?? []).filter((d) => !d.isListing)} />
      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
    </div>
  );
}

// ---------- One Listings table, scoped to a single stage ----------
// Extracted so each stage section (Listed - On Market, Negotiating LOI,
// Negotiating PSA, Under Contract, Closed, plus a Other catch-all) gets its
// own independently resizable/persisted set of columns, same pattern as
// Active vs. Closed & Past Exchanges on the 1031 Exchanges page.
function ListingsStageSection({
  title,
  rows,
  storageKey,
  tenantOptions,
  onOpenDeal,
  loiCounts,
}: {
  title: string;
  rows: any[];
  storageKey: string;
  tenantOptions: string[];
  onOpenDeal: (id: Id<"deals">) => void;
  loiCounts: Map<string, { count: number; accepted: boolean }>;
}) {
  const update = useMutation(api.deals.update);
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths(storageKey, LISTINGS_COL_DEFAULTS, { 6: 110 });

  return (
    <div className="mb-10">
      <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--text-dim)" }}>{title} ({rows.length})</h2>
      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Property</ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Tenant</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>LOIs</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Listing Expiration</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Time Until Listing Expires</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Purchase Price</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>NOI</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Cap Rate</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>Lease Expiration</ResizableTh>
              <ResizableTh index={-1}>Lease Term Remaining</ResizableTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const loiInfo = loiCounts.get(d._id);
              return (
                <tr key={d._id}>
                  <td className="font-medium">
                    <button
                      type="button"
                      className="hover:underline text-left"
                      style={{ color: "var(--text)" }}
                      onClick={() => onOpenDeal(d._id)}
                    >
                      {dealTitle(d)} - {d.address}
                    </button>
                  </td>
                  <td><InlineSelect value={d.tenant ?? ""} options={tenantOptions} onCommit={(tenant) => update({ id: d._id, tenant })} createLabel="tenant" /></td>
                  <td>
                    {!loiInfo || loiInfo.count === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : loiInfo.accepted ? (
                      <span className="pill pill-emerald">Accepted</span>
                    ) : (
                      <span className="pill pill-amber">{loiInfo.count} LOI{loiInfo.count > 1 ? "s" : ""}</span>
                    )}
                  </td>
                  <td><InlineDate value={d.listingExpiration} onCommit={(listingExpiration) => update({ id: d._id, listingExpiration })} /></td>
                  <td className="text-slate-500">{formatMonthsDaysUntil(d.listingExpiration)}</td>
                  <td>
                    <InlineCurrency value={d.price} onCommit={(price) => update({ id: d._id, price })} />
                  </td>
                  <td>
                    <InlineCurrency value={d.noi} onCommit={(noi) => update({ id: d._id, noi })} />
                  </td>
                  <td className="text-slate-500">{d.capRate ? `${d.capRate}%` : "—"}</td>
                  <td><InlineDate value={d.leaseExpiration} onCommit={(leaseExpiration) => update({ id: d._id, leaseExpiration })} /></td>
                  <td className="text-slate-500">{formatYearsRemaining(d.leaseExpiration)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={10}><EmptyState icon={ClipboardList} message={`No listings in ${title} yet.`} /></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Shared "pick a listing" state feeding both the buyer-activity table and
// the BOVs list below it — same information architecture as the Contact/
// Account detail pages' "tied to this X" sections, just scoped to one
// selected listing instead of a whole record. The Workspace dropdown next
// to it is an alternate way into the same kind of view — instead of "who's
// shown interest in this one property," it's "everyone pinned to this
// workspace" — so picking one clears the other rather than trying to
// combine two different scopes into a single list.
function ListingDetailSection({ deals }: { deals: any[] }) {
  const workspaces = useQuery(api.workspaces.list);
  const [dealId, setDealId] = useState<Id<"deals"> | null>(null);
  const [workspaceId, setWorkspaceId] = useState<Id<"workspaces"> | null>(null);

  return (
    <div>
      <div className="flex flex-wrap gap-4 mb-4">
        <div className="max-w-md flex-1" style={{ minWidth: 220 }}>
          <label className="field-label">Listing</label>
          <select
            className="input"
            value={dealId ?? ""}
            onChange={(e) => { setDealId((e.target.value || null) as Id<"deals"> | null); setWorkspaceId(null); }}
          >
            <option value="">— select a listing —</option>
            {deals.map((d) => (
              <option key={d._id} value={d._id}>{dealTitle(d)} - {d.address}</option>
            ))}
          </select>
        </div>
        <div className="max-w-md flex-1" style={{ minWidth: 220 }}>
          <label className="field-label">Workspace</label>
          <select
            className="input"
            value={workspaceId ?? ""}
            onChange={(e) => { setWorkspaceId((e.target.value || null) as Id<"workspaces"> | null); setDealId(null); }}
          >
            <option value="">— select a workspace —</option>
            {(workspaces ?? []).map((ws) => (
              <option key={ws._id} value={ws._id}>{ws.name}</option>
            ))}
          </select>
        </div>
      </div>

      {dealId && (
        <>
          <BovsForListingSection dealId={dealId} />
          <BuyerActivitySection dealId={dealId} />
        </>
      )}

      {workspaceId && <WorkspaceContactsSection workspaceId={workspaceId} />}
    </div>
  );
}

// The Workspace-picker counterpart to BuyerActivitySection below — same
// table shape, but the membership comes from the workspace's own pinned
// contacts rather than listingActivity rows for one deal, so there's no
// per-listing Interest Level or "remove from listing" column here.
function WorkspaceContactsSection({ workspaceId }: { workspaceId: Id<"workspaces"> }) {
  const workspaces = useQuery(api.workspaces.list);
  const allContacts = useQuery(api.contacts.list);
  const updateContact = useMutation(api.contacts.update);
  const setType = useMutation(api.contacts.setType);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths(
    "listings-workspace-contacts",
    [182, 182, 156, 156, 247, 143, 156, 143, 143]
  );
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  const workspace = (workspaces ?? []).find((w) => w._id === workspaceId);
  const pinnedIds = new Set(workspace?.pinnedContactIds ?? []);
  const rows = (allContacts ?? []).filter((c) => pinnedIds.has(c._id));

  return (
    <div>
      <h2 className="text-base font-semibold mb-3" style={{ color: "var(--text)" }}>Contacts pinned to this workspace</h2>
      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Name</ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Contact Group</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Account</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Contact Summary</ResizableTh>
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Email</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Mobile Phone</ResizableTh>
              <ResizableTh index={-1}>City / State</ResizableTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c._id}>
                <td className="font-medium">
                  <button type="button" className="hover:underline" style={{ color: "var(--accent-ring)" }} onClick={() => setOpenContactId(c._id)}>{c.name}</button>
                </td>
                <td>
                  <InlineMultiSelect values={c.tags ?? []} options={tagOptions} onCommit={(tags) => updateContact({ id: c._id, tags })} />
                </td>
                <td>
                  <InlineSelect value={c.type ?? ""} options={ACCOUNT_CONTACT_TYPES} allowCreate={false} onCommit={(type) => setType({ id: c._id, type })} />
                </td>
                <td>
                  {c.companyId ? (
                    <Link href={withBack(`/companies/${c.companyId}`, "/listings")} className="hover:underline" style={{ color: "var(--text-dim)" }}>{c.companyName}</Link>
                  ) : "—"}
                </td>
                <td className="text-slate-500">{c.notes || "—"}</td>
                <td className="text-slate-500">{c.lastContacted ? new Date(c.lastContacted).toLocaleDateString() : "—"}</td>
                <td><InlineText value={c.email ?? ""} onCommit={(email) => updateContact({ id: c._id, email })} placeholder="—" /></td>
                <td><InlineText value={c.phone ?? ""} onCommit={(phone) => updateContact({ id: c._id, phone })} placeholder="—" /></td>
                <td className="text-slate-500">{[c.city, c.state].filter(Boolean).join(", ") || "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={9}><EmptyState icon={Users} message="No contacts pinned to this workspace yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}

// ---------- BOVs tied to this listing ----------
function BovsForListingSection({ dealId }: { dealId: Id<"deals"> }) {
  const rows = useQuery(api.bovs.byDeal, { dealId });
  const create = useMutation(api.bovs.create);
  const remove = useMutation(api.bovs.remove);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isDup = useQuery(api.bovs.checkRecentDuplicate, { dealId });

  async function handleAdd() {
    if (isDup) { setConfirmOpen(true); return; }
    await create({ dealId });
  }

  return (
    <div className="detail-section mb-6">
      <div className="detail-section-title">
        <span>BOVs/Proposals tied to this listing</span>
        <button type="button" className="btn-text text-xs whitespace-nowrap" onClick={handleAdd}>+ Add BOV</button>
      </div>
      {(rows ?? []).length === 0 && <div className="detail-empty">No BOVs/Proposals logged for this listing yet.</div>}
      {(rows ?? []).map((b) => (
        <div key={b._id} className="detail-list-item flex items-center justify-between group">
          <div>
            <div className="n">{b.contactName || "No contact"}</div>
            <div className="l">Presented {b.datePresented ? new Date(b.datePresented).toLocaleDateString() : "—"}</div>
          </div>
          <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => remove({ id: b._id })}>Delete</button>
        </div>
      ))}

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

function AddListingModal({ open, onClose, deals }: { open: boolean; onClose: () => void; deals: any[] }) {
  const createListing = useMutation(api.deals.createListing);
  const [search, setSearch] = useState("");
  const [dealId, setDealId] = useState<Id<"deals"> | null>(null);
  const [listingExpiration, setListingExpiration] = useState("");
  const [leaseExpiration, setLeaseExpiration] = useState("");
  const [price, setPrice] = useState("");
  const [noi, setNoi] = useState("");

  const matches = search ? deals.filter((d) => `${d.tenant ?? ""} ${d.address ?? ""}`.toLowerCase().includes(search.toLowerCase())) : deals;
  const capRate = price && noi ? Math.round((Number(noi) / Number(price)) * 100 * 100) / 100 : undefined;

  function close() {
    setSearch(""); setDealId(null); setListingExpiration(""); setLeaseExpiration(""); setPrice(""); setNoi("");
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
            <label className="field-label">Pick an existing property (not already listed)</label>
            <input className="input" placeholder="Search properties..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="max-h-56 overflow-y-auto overflow-x-hidden border rounded-md" style={{ borderColor: "var(--border)" }}>
              {matches.map((d) => (
                <div key={d._id} className="dropdown-option" onClick={() => pickDeal(d)}>
                  {dealTitle(d)} - {d.address}
                </div>
              ))}
              {matches.length === 0 && <div className="dropdown-option text-slate-400">No properties found.</div>}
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
              Create Listing
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function BuyerActivitySection({ dealId }: { dealId: Id<"deals"> }) {
  const rows = useQuery(api.listingActivity.byDeal, { dealId });
  const create = useMutation(api.listingActivity.create);
  const removeRow = useMutation(api.listingActivity.remove);
  const updateRow = useMutation(api.listingActivity.update);
  const updateContact = useMutation(api.contacts.update);
  const setType = useMutation(api.contacts.setType);
  const allContacts = useQuery(api.contacts.list);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("listings-activity", LISTINGS_ACTIVITY_COL_DEFAULTS, { 5: 110 });

  const [addSearch, setAddSearch] = useState("");
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  const existingContactIds = new Set((rows ?? []).map((r) => r.contactId));
  const addMatches = addSearch
    ? (allContacts ?? []).filter((c) => !existingContactIds.has(c._id) && c.name.toLowerCase().includes(addSearch.toLowerCase()))
    : [];

  return (
    <div>
      <h2 className="text-base font-semibold mb-3" style={{ color: "var(--text)" }}>Contacts tied to this listing</h2>
      <>
          <div className="relative max-w-md mb-4">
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

          <div className="crm-table-wrap scrollable" ref={wrapRef}>
            <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
              <colgroup>
                {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
              </colgroup>
              <thead>
                <tr>
                  <ResizableTh index={0} onResizeStart={startResize}>Name</ResizableTh>
                  <ResizableTh index={1} onResizeStart={startResize}>Contact Group</ResizableTh>
                  <ResizableTh index={2} onResizeStart={startResize}>Type</ResizableTh>
                  <ResizableTh index={3} onResizeStart={startResize}>Account</ResizableTh>
                  <ResizableTh index={4} onResizeStart={startResize}>Contact Summary</ResizableTh>
                  <ResizableTh index={-1}>Last Contacted</ResizableTh>
                  <ResizableTh index={6} onResizeStart={startResize}>Email</ResizableTh>
                  <ResizableTh index={7} onResizeStart={startResize}>Mobile Phone</ResizableTh>
                  <ResizableTh index={8} onResizeStart={startResize}>City / State</ResizableTh>
                  <ResizableTh index={9} onResizeStart={startResize}>Interest Level</ResizableTh>
                  <ResizableTh index={-1}></ResizableTh>
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).map((r) => {
                  const c = r.contact;
                  if (!c) return null;
                  return (
                    <tr key={r._id} className="group">
                      <td className="font-medium">
                        <button type="button" className="hover:underline" style={{ color: "var(--accent-ring)" }} onClick={() => setOpenContactId(c._id)}>{c.name}</button>
                      </td>
                      <td>
                        <InlineMultiSelect values={c.tags ?? []} options={tagOptions} onCommit={(tags) => updateContact({ id: c._id, tags })} />
                      </td>
                      <td>
                        <InlineSelect value={c.type ?? ""} options={ACCOUNT_CONTACT_TYPES} allowCreate={false} onCommit={(type) => setType({ id: c._id, type })} />
                      </td>
                      <td>
                        {c.companyId ? (
                          <Link href={withBack(`/companies/${c.companyId}`, "/listings")} className="hover:underline" style={{ color: "var(--text-dim)" }}>{c.companyName}</Link>
                        ) : "—"}
                      </td>
                      <td className="text-slate-500">{c.notes || "—"}</td>
                      <td className="text-slate-500">{c.lastContacted ? new Date(c.lastContacted).toLocaleDateString() : "—"}</td>
                      <td><InlineText value={c.email ?? ""} onCommit={(email) => updateContact({ id: c._id, email })} placeholder="—" /></td>
                      <td><InlineText value={c.phone ?? ""} onCommit={(phone) => updateContact({ id: c._id, phone })} placeholder="—" /></td>
                      <td className="text-slate-500">{[c.city, c.state].filter(Boolean).join(", ") || "—"}</td>
                      <td>
                        <InlineSelect value={r.interestLevel ?? ""} options={LISTING_INTEREST_LEVELS} allowCreate={false} onCommit={(interestLevel) => updateRow({ id: r._id, interestLevel })} />
                      </td>
                      <td className="text-right">
                        <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeRow({ id: r._id })}>Remove</button>
                      </td>
                    </tr>
                  );
                })}
                {(rows ?? []).length === 0 && (
                  <tr><td colSpan={11}><EmptyState icon={Users} message="No contacts tied to this listing yet." /></td></tr>
                )}
              </tbody>
            </table>
          </div>
      </>
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}
