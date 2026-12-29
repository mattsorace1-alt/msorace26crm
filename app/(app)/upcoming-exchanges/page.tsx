"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import ContactDetailView from "@/components/ContactDetailView";
import AddExchangeModal from "@/components/AddExchangeModal";
import EntityCombobox from "@/components/EntityCombobox";
import QuickContactForm from "@/components/QuickContactForm";
import ResizableTh from "@/components/ResizableTh";
import { InlineDate, InlineSelect, InlineText, InlineCurrency } from "@/components/InlineEdit";
import EstValueRangeCell from "@/components/EstValueRangeCell";
import { UPX_STATUSES } from "@/lib/constants";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import EmptyState from "@/components/EmptyState";
import { Clock } from "lucide-react";

const UPX_COL_DEFAULTS = [143, 117, 182, 220, 120, 120, 130, 156, 208, 1];

function ltv(debtAmount: number | undefined, value: number | undefined) {
  if (!debtAmount || !value) return undefined;
  return Math.round((debtAmount / value) * 100 * 10) / 10;
}

// "35.2%–45.0%" from debt against the low/high range (a smaller estimated
// value means more leverage, so min value -> the high end of the LTV range
// and vice versa) — falls back to a single "%" when only one side of the
// range is known, or the record predates the range and only has a point
// estimate.
function ltvRangeText(debtAmount: number | undefined, min: number | undefined, max: number | undefined) {
  const hi = ltv(debtAmount, min);
  const lo = ltv(debtAmount, max);
  if (lo === undefined && hi === undefined) return "—";
  if (lo === undefined || hi === undefined || lo === hi) return `${lo ?? hi}%`;
  return `${lo}%–${hi}%`;
}

export default function UpcomingExchangesPage() {
  const rows = useQuery(api.upcomingExchanges.list);
  const contacts = useQuery(api.contacts.list);
  const update = useMutation(api.upcomingExchanges.update);
  const remove = useMutation(api.upcomingExchanges.remove);
  const router = useRouter();
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("upcoming-exchanges", UPX_COL_DEFAULTS, { 1: 110 });
  const [addOpen, setAddOpen] = useState(false);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [convertingRow, setConvertingRow] = useState<NonNullable<typeof rows>[number] | null>(null);
  const statusOptions = Array.from(new Set([...UPX_STATUSES, ...(rows ?? []).map((r) => r.status)]));

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Upcoming 1031 Exchanges</h1>
          <p className="page-subtitle">Prospecting list for clients who haven&apos;t started a 1031 yet.</p>
        </div>
        <button onClick={() => setAddOpen(true)} className="btn-primary">+ Add</button>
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
              <ResizableTh index={2} onResizeStart={startResize}>Property They Own</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Est. Value</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Debt</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>LTV</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Expected Timing of Downleg Sale</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Status</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>Notes</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r._id} className="group">
                <td>
                  {r.clientContactId ? (
                    <button type="button" className="hover:underline" style={{ color: "var(--text)" }} onClick={() => setOpenContactId(r.clientContactId ?? null)}>
                      {r.contactName}
                    </button>
                  ) : "—"}
                </td>
                <td className="text-slate-500">{r.lastContacted ? new Date(r.lastContacted).toLocaleDateString() : "—"}</td>
                <td><InlineText value={r.property ?? ""} onCommit={(property) => update({ id: r._id, property })} placeholder="—" /></td>
                <td>
                  <EstValueRangeCell
                    min={r.estValueMin ?? r.estValue}
                    max={r.estValueMax ?? r.estValue}
                    onCommitMin={(estValueMin) => update({ id: r._id, estValueMin })}
                    onCommitMax={(estValueMax) => update({ id: r._id, estValueMax })}
                  />
                </td>
                <td>
                  <InlineCurrency value={r.debtAmount} onCommit={(debtAmount) => update({ id: r._id, debtAmount })} placeholder="—" />
                </td>
                <td className="text-slate-500">{ltvRangeText(r.debtAmount, r.estValueMin ?? r.estValue, r.estValueMax ?? r.estValue)}</td>
                <td><InlineDate value={r.expectedTiming} onCommit={(expectedTiming) => update({ id: r._id, expectedTiming })} /></td>
                <td><InlineSelect value={r.status} options={statusOptions} onCommit={(status) => update({ id: r._id, status })} createLabel="status" /></td>
                <td><InlineText value={r.notes ?? ""} onCommit={(notes) => update({ id: r._id, notes })} placeholder="—" /></td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <button
                      className="btn-text"
                      onClick={() => setConvertingRow(r)}
                    >
                      → Convert to Active
                    </button>
                    <button className="btn-danger-text" onClick={() => remove({ id: r._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {(rows ?? []).length === 0 && (
              <tr><td colSpan={10}><EmptyState icon={Clock} message="None yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddUpcomingModal open={addOpen} onClose={() => setAddOpen(false)} contacts={contacts ?? []} />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {convertingRow && (
        <AddExchangeModal
          title="Convert to Active 1031 Exchange"
          submitLabel="Convert to Active"
          onClose={() => setConvertingRow(null)}
          contacts={contacts ?? []}
          initial={{
            clientContactId: convertingRow.clientContactId,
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
            router.push("/exchanges");
          }}
        />
      )}
    </div>
  );
}

function AddUpcomingModal({ open, onClose, contacts }: { open: boolean; onClose: () => void; contacts: any[] }) {
  const create = useMutation(api.upcomingExchanges.create);
  const createContact = useMutation(api.contacts.create);
  const createCompany = useMutation(api.accounts.create);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const [clientContactId, setClientContactId] = useState<string | null>(null);
  const [property, setProperty] = useState("");
  const [estValueMin, setEstValueMin] = useState("");
  const [estValueMax, setEstValueMax] = useState("");
  const [debtAmount, setDebtAmount] = useState("");
  const [expectedTiming, setExpectedTiming] = useState("");
  const [status, setStatus] = useState(UPX_STATUSES[0]);
  const [notes, setNotes] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");

  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  const ltvPreview = debtAmount
    ? ltvRangeText(Number(debtAmount), estValueMin ? Number(estValueMin) : undefined, estValueMax ? Number(estValueMax) : undefined)
    : "";

  function close() {
    setClientContactId(null);
    setProperty(""); setEstValueMin(""); setEstValueMax(""); setDebtAmount(""); setExpectedTiming("");
    setStatus(UPX_STATUSES[0]); setNotes("");
    onClose();
  }

  return (
    <Modal open={open} onClose={close} title="Add upcoming exchange" xl>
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
            <label className="field-label">Property They Currently Own (Planned Downleg)</label>
            <input className="input" value={property} onChange={(e) => setProperty(e.target.value)} placeholder='Address, or description' />
          </div>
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
                clientContactId: (clientContactId as Id<"contacts">) || undefined,
                property: property || undefined,
                estValueMin: estValueMin ? Number(estValueMin) : undefined,
                estValueMax: estValueMax ? Number(estValueMax) : undefined,
                debtAmount: debtAmount ? Number(debtAmount) : undefined,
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
