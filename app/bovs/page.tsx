"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import ResizableTh from "@/components/ResizableTh";
import { InlineDate, InlineText } from "@/components/InlineEdit";
import { withBack } from "@/components/BackLink";
import { useColumnWidths } from "@/lib/useColumnWidths";

const BOVS_COL_DEFAULTS = [208, 182, 104, 104, 143, 117, 143, 143, 182, 1];

export default function BovsPage() {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("bovs", BOVS_COL_DEFAULTS);
  const bovs = useQuery(api.bovs.list);
  const deals = useQuery(api.deals.list);
  const update = useMutation(api.bovs.update);
  const remove = useMutation(api.bovs.remove);

  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [writeupDealId, setWriteupDealId] = useState<Id<"deals"> | null>(null);
  const [writeupLabel, setWriteupLabel] = useState("");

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
              <ResizableTh index={5} onResizeStart={startResize}>Last Contacted</ResizableTh>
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
                    <Link href={withBack(`/properties?edit=${b.deal._id}`, "/bovs")} className="hover:underline" style={{ color: "var(--text)" }}>
                      {b.deal.tenant || "Untitled"} - {b.deal.address}
                    </Link>
                  ) : "—"}
                </td>
                <td className="text-slate-500">{b.deal?.property || "—"}</td>
                <td className="text-slate-500">{b.deal?.propertyType || "—"}</td>
                <td className="text-slate-500">{b.deal?.subtype || "—"}</td>
                <td>
                  {b.contactId ? (
                    <Link href={withBack(`/contacts/${b.contactId}`, "/bovs")} className="hover:underline" style={{ color: "var(--text-dim)" }}>
                      {b.contactName}
                    </Link>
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
                    {b.deal && (
                      <button
                        className="btn-secondary text-xs flex items-center gap-1"
                        title="Draft BOV/OM write-up"
                        onClick={() => {
                          setWriteupDealId(b.deal!._id);
                          setWriteupLabel(`${b.deal!.tenant || "Untitled"} - ${b.deal!.address ?? ""}`);
                        }}
                      >
                        <Sparkles size={13} /> Write-up
                      </button>
                    )}
                    <button className="btn-danger-text" onClick={() => remove({ id: b._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={10} className="text-center text-slate-400 py-6">No BOVs logged yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddBovModal open={addOpen} onClose={() => setAddOpen(false)} deals={deals ?? []} />
      <BovWriteupModal
        dealId={writeupDealId}
        label={writeupLabel}
        onClose={() => setWriteupDealId(null)}
      />
    </div>
  );
}

// Opt-in AI draft of the BOV/OM write-up for a property — not auto-run, not
// persisted, regenerate any time (same pattern as RelationshipSummary).
function BovWriteupModal({ dealId, label, onClose }: { dealId: Id<"deals"> | null; label: string; onClose: () => void }) {
  const draft = useAction(api.ai.draftBovWriteup);
  const [writeup, setWriteup] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function handleGenerate() {
    if (!dealId) return;
    setLoading(true);
    setError("");
    setWriteup(null);
    setCopied(false);
    try {
      setWriteup(await draft({ dealId }));
    } catch (err: any) {
      setError(err?.message ?? "Couldn't generate a write-up.");
    } finally {
      setLoading(false);
    }
  }

  function close() {
    setWriteup(null);
    setError("");
    setCopied(false);
    onClose();
  }

  return (
    <Modal open={!!dealId} onClose={close} title="BOV / OM write-up" xl>
      <div className="space-y-3">
        <p className="text-sm" style={{ color: "var(--text-dim)" }}>{label}</p>
        <div className="flex items-center gap-2">
          <button className="btn-secondary text-xs flex items-center gap-1.5" onClick={handleGenerate} disabled={loading}>
            <Sparkles size={13} /> {loading ? "Drafting…" : writeup ? "Regenerate" : "Draft write-up"}
          </button>
          {writeup && (
            <button
              className="btn-secondary text-xs"
              onClick={async () => { await navigator.clipboard.writeText(writeup); setCopied(true); }}
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          )}
        </div>
        {error && <p className="text-sm" style={{ color: "#C0392B" }}>{error}</p>}
        {writeup && (
          <p className="text-sm p-3 rounded-md whitespace-pre-wrap" style={{ background: "var(--panel-2)", color: "var(--text)" }}>
            {writeup}
          </p>
        )}
      </div>
    </Modal>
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
              {d.tenant || "Untitled"} - {d.address}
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
