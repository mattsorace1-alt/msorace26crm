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
import { InlineDate, InlineText } from "@/components/InlineEdit";
import { withBack } from "@/components/BackLink";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { dealTitle } from "@/lib/dealDisplay";
import EmptyState from "@/components/EmptyState";
import { FileText } from "lucide-react";

const BOVS_COL_DEFAULTS = [208, 182, 104, 104, 143, 117, 143, 143, 182, 1];

export default function BovsPage() {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("bovs", BOVS_COL_DEFAULTS, { 5: 110 });
  const bovs = useQuery(api.bovs.list);
  const deals = useQuery(api.deals.list);
  const update = useMutation(api.bovs.update);
  const remove = useMutation(api.bovs.remove);

  const [addOpen, setAddOpen] = useState(false);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  // Embedded, not a route navigation (see EditPropertyPanel) — opening a
  // property used to jump to /properties?edit=X, a real page change, so
  // the dimmed background behind it showed the unrelated Properties list
  // instead of this BOVs table.
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);
  const [search, setSearch] = useState("");

  const filtered = (bovs ?? []).filter((b) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return [b.deal?.tenant, b.deal?.address, b.contactName, b.accountName].filter(Boolean).join(" ").toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="page-title">BOVs/Proposals</h1>
          <p className="page-subtitle">Pick a property — the contact and account fill in automatically. Type notes right in the row.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <input
            className="input" style={{ width: "18rem" }}
            placeholder="Search property, contact, account..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={() => setAddOpen(true)} className="btn-primary whitespace-nowrap">+ Add BOV/Proposal</button>
        </div>
      </div>

      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Tenant / Address</ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Property Description</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Subtype</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Contact</ResizableTh>
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Account</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Date Presented</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>Notes</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((b) => (
              <tr key={b._id} className="group">
                <td className="font-medium">
                  {b.deal ? (
                    <button
                      type="button"
                      className="hover:underline text-left"
                      style={{ color: "var(--text)" }}
                      onClick={() => setOpenDealId(b.deal!._id)}
                    >
                      {dealTitle(b.deal)} - {b.deal.address}
                    </button>
                  ) : "—"}
                </td>
                <td className="text-slate-500">{b.deal?.property || "—"}</td>
                <td className="text-slate-500">{b.deal?.propertyType || "—"}</td>
                <td className="text-slate-500">{b.deal?.subtype || "—"}</td>
                <td>
                  {b.contactId ? (
                    <button type="button" className="hover:underline" style={{ color: "var(--text-dim)" }} onClick={() => setOpenContactId(b.contactId ?? null)}>
                      {b.contactName}
                    </button>
                  ) : "—"}
                </td>
                <td className="text-slate-500">{b.lastContacted ? new Date(b.lastContacted).toLocaleDateString() : "—"}</td>
                <td>
                  {b.accountId ? (
                    <Link href={withBack(`/companies/${b.accountId}`, "/bovs")} className="hover:underline" style={{ color: "var(--text-dim)" }}>
                      {b.accountName}
                    </Link>
                  ) : "—"}
                </td>
                <td>
                  <InlineDate value={b.datePresented} onCommit={(datePresented) => update({ id: b._id, datePresented })} />
                </td>
                <td>
                  <InlineText value={b.notes ?? ""} onCommit={(notes) => update({ id: b._id, notes })} placeholder="—" />
                </td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <button className="btn-danger-text" onClick={() => remove({ id: b._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={10}><EmptyState icon={FileText} message="No BOVs logged yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddBovModal open={addOpen} onClose={() => setAddOpen(false)} deals={deals ?? []} />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
    </div>
  );
}

function AddBovModal({ open, onClose, deals }: { open: boolean; onClose: () => void; deals: any[] }) {
  const create = useMutation(api.bovs.create);
  const [search, setSearch] = useState("");
  const [dealId, setDealId] = useState<Id<"deals"> | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isDup = useQuery(api.bovs.checkRecentDuplicate, dealId ? { dealId } : "skip");

  const matches = search ? deals.filter((d) => `${d.tenant ?? ""} ${d.address ?? ""}`.toLowerCase().includes(search.toLowerCase())) : deals;

  async function handleAdd() {
    if (!dealId) return;
    if (isDup) { setConfirmOpen(true); return; }
    await create({ dealId });
    close();
  }

  function close() {
    setDealId(null);
    setSearch("");
    onClose();
  }

  return (
    <Modal open={open} onClose={close} title="New BOV">
      <div className="space-y-3">
        <label className="field-label">Property</label>
        <input className="input" placeholder="Search properties..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="max-h-48 overflow-y-auto overflow-x-hidden border rounded-md" style={{ borderColor: "var(--border)" }}>
          {matches.map((d) => (
            <div
              key={d._id}
              className={`dropdown-option ${dealId === d._id ? "dropdown-option-active" : ""}`}
              onClick={() => setDealId(d._id)}
            >
              {dealTitle(d)} - {d.address}
            </div>
          ))}
          {matches.length === 0 && <div className="dropdown-option text-slate-400">No properties found.</div>}
        </div>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={close}>Cancel</button>
          <button className="btn-primary" disabled={!dealId} onClick={handleAdd}>Add BOV</button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Recent BOV exists"
        message="A BOV was already sent for this property within the last 6 months — create another anyway?"
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={async () => { if (dealId) await create({ dealId }); setConfirmOpen(false); close(); }}
        onCancel={() => setConfirmOpen(false)}
      />
    </Modal>
  );
}
