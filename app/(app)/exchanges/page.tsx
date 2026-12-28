"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Modal from "@/components/Modal";
import ContactDetailView from "@/components/ContactDetailView";
import EntityCombobox from "@/components/EntityCombobox";
import QuickContactForm from "@/components/QuickContactForm";
import ResizableTh from "@/components/ResizableTh";
import { InlineDate, InlineText, InlineCurrency } from "@/components/InlineEdit";
import EstValueRangeCell from "@/components/EstValueRangeCell";
import { EXCHANGE_STATUSES } from "@/lib/constants";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import EmptyState from "@/components/EmptyState";
import { Repeat } from "lucide-react";

const EXCHANGES_COL_DEFAULTS = [143, 117, 169, 169, 220, 120, 120, 117, 117, 182, 208, 1];

function ltv(debtAmount: number | undefined, value: number | undefined) {
  if (!debtAmount || !value) return undefined;
  return Math.round((debtAmount / value) * 100 * 10) / 10;
}

// Same range logic as Upcoming Exchanges: a smaller estimated value means
// more leverage, so min value -> the high end of the LTV range and vice versa.
function ltvRangeText(debtAmount: number | undefined, min: number | undefined, max: number | undefined) {
  const hi = ltv(debtAmount, min);
  const lo = ltv(debtAmount, max);
  if (lo === undefined && hi === undefined) return "—";
  if (lo === undefined || hi === undefined || lo === hi) return `${lo ?? hi}%`;
  return `${lo}%–${hi}%`;
}

export default function ExchangesPage() {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("exchanges", EXCHANGES_COL_DEFAULTS, { 1: 110 });
  const exchanges = useQuery(api.exchanges.list);
  const contacts = useQuery(api.contacts.list);
  const update = useMutation(api.exchanges.update);
  const remove = useMutation(api.exchanges.remove);
  const [addOpen, setAddOpen] = useState(false);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Active 1031 Exchanges</h1>
          <p className="page-subtitle">45/180-day deadlines auto-calculated from close date.</p>
        </div>
        <button onClick={() => setAddOpen(true)} className="btn-primary">+ Add exchange</button>
      </div>

      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Contact</ResizableTh>
              <ResizableTh index={-1}>Last Contacted</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Relinquished Property</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Replacement Property</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Est. Value</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Debt</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>LTV</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>45-Day ID Period</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>180-Day Deadline</ResizableTh>
              <ResizableTh index={9} onResizeStart={startResize}>Status</ResizableTh>
              <ResizableTh index={10} onResizeStart={startResize}>Notes</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {(exchanges ?? []).map((e) => (
              <tr key={e._id} className="group">
                <td>
                  <div className="flex items-center gap-2">
                    {e.clientContactId ? (
                      <button type="button" className="hover:underline" style={{ color: "var(--text)" }} onClick={() => setOpenContactId(e.clientContactId ?? null)}>
                        {e.contactName}
                      </button>
                    ) : "—"}
                    {e.atRisk && (
                      <span className="pill pill-red" title={e.atRiskReason}>At Risk</span>
                    )}
                  </div>
                </td>
                <td className="text-slate-500">{e.lastContacted ? new Date(e.lastContacted).toLocaleDateString() : "—"}</td>
                <td><InlineText value={e.relinquishedProperty ?? ""} onCommit={(relinquishedProperty) => update({ id: e._id, relinquishedProperty })} placeholder="—" /></td>
                <td><InlineText value={e.replacementProperty ?? ""} onCommit={(replacementProperty) => update({ id: e._id, replacementProperty })} placeholder="—" /></td>
                <td>
                  <EstValueRangeCell
                    min={e.estValueMin}
                    max={e.estValueMax}
                    onCommitMin={(estValueMin) => update({ id: e._id, estValueMin })}
                    onCommitMax={(estValueMax) => update({ id: e._id, estValueMax })}
                  />
                </td>
                <td>
                  <InlineCurrency value={e.debtAmount} onCommit={(debtAmount) => update({ id: e._id, debtAmount })} placeholder="—" />
                </td>
                <td className="text-slate-500">{ltvRangeText(e.debtAmount, e.estValueMin, e.estValueMax)}</td>
                <td><InlineDate value={e.deadline45} onCommit={(deadline45) => update({ id: e._id, deadline45 })} /></td>
                <td className="text-slate-500">{e.deadline180 ? new Date(e.deadline180 + "T00:00:00").toLocaleDateString() : "—"}</td>
                <td>
                  <select className="input" value={e.status} onChange={(ev) => update({ id: e._id, status: ev.target.value })}>
                    {EXCHANGE_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td><InlineText value={e.notes ?? ""} onCommit={(notes) => update({ id: e._id, notes })} placeholder="—" /></td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <button className="btn-danger-text" onClick={() => remove({ id: e._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {(exchanges ?? []).length === 0 && (
              <tr><td colSpan={12}><EmptyState icon={Repeat} message="No active exchanges yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddExchangeModal open={addOpen} onClose={() => setAddOpen(false)} contacts={contacts ?? []} />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}

// Live preview only — the mutation itself is the source of truth for the
// real saved deadline45/deadline180.
function addDaysPreview(dateStr: string, days: number): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function AddExchangeModal({ open, onClose, contacts }: { open: boolean; onClose: () => void; contacts: any[] }) {
  const create = useMutation(api.exchanges.create);
  const createContact = useMutation(api.contacts.create);
  const createCompany = useMutation(api.accounts.create);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const [clientContactId, setClientContactId] = useState<string | null>(null);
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
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");

  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  const effectiveDeadline45 = deadline45 || addDaysPreview(relinquishedCloseDate, 45) || "";
  const deadline180Preview = addDaysPreview(effectiveDeadline45, 135);
  const ltvPreview = debtAmount
    ? ltvRangeText(Number(debtAmount), estValueMin ? Number(estValueMin) : undefined, estValueMax ? Number(estValueMax) : undefined)
    : "";

  function close() {
    setClientContactId(null);
    setDebtAmount(""); setEstValueMin(""); setEstValueMax("");
    setRelinquishedProperty(""); setRelinquishedPrice(""); setRelinquishedCloseDate("");
    setReplacementProperty(""); setReplacementPrice(""); setReplacementCloseDate("");
    setDeadline45(""); setStatus(EXCHANGE_STATUSES[0]); setNotes("");
    onClose();
  }

  return (
    <Modal open={open} onClose={close} title="Add 1031 exchange" xl>
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Client</label>
            <EntityCombobox
              items={contactItems}
              value={clientContactId}
              onSelect={setClientContactId}
              onCreateNew={(query) => { setQuickContactName(query); setQuickContactOpen(true); }}
              placeholder="Search contacts..."
              createLabel="Contact"
            />
          </div>
          <div>
            <label className="field-label">Debt to replace ($) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(0 is fine)</span></label>
            <input type="number" className="input" value={debtAmount} onChange={(e) => setDebtAmount(e.target.value)} placeholder="0" />
          </div>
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
            <label className="field-label">Estimated Value ($) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>while still sourcing</span></label>
            <input type="number" className="input" value={estValueMin} onChange={(e) => setEstValueMin(e.target.value)} placeholder="4000000" />
          </div>
          <div>
            <label className="field-label">High Range ($)</label>
            <input type="number" className="input" value={estValueMax} onChange={(e) => setEstValueMax(e.target.value)} placeholder="4500000" />
          </div>
        </div>
        <div>
          <label className="field-label">LTV <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(calculated)</span></label>
          <input type="text" className="input" value={ltvPreview} disabled />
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
                clientContactId: (clientContactId as Id<"contacts">) || undefined,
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

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="New contact">
        <QuickContactForm
          initialName={quickContactName}
          companies={companyItems}
          onCreateAccount={(query) => { setQuickCompanyName(query); setQuickCompanyOpen(true); }}
          onCancel={() => setQuickContactOpen(false)}
          onCreate={async (name, cId) => {
            const id = await createContact({ name, companyId: cId as Id<"accounts"> });
            autoPin("contact", id);
            setClientContactId(id);
            setQuickContactOpen(false);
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
                const id = await createCompany({ name: quickCompanyName.trim() });
                autoPin("account", id);
                setQuickCompanyOpen(false);
              }}
            >
              Create
            </button>
          </div>
        </div>
      </Modal>
    </Modal>
  );
}
