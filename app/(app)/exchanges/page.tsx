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

const EXCHANGES_COL_DEFAULTS = [143, 117, 169, 169, 220, 120, 120, 130, 117, 117, 182, 208, 1];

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

// Every exchange runs on its own 180-day clock starting from its own
// downleg close date, so there's no single shared calendar axis that
// would let two exchanges' real dates sit side by side meaningfully.
// What IS comparable across all of them is "how many days into my own
// 180-day window am I" — so the chart normalizes every exchange onto
// one shared 0-180-day bar (day 0 = their close date) instead of a
// real-date Gantt chart, which is what actually answers "who's furthest
// along / closest to blowing a deadline" at a glance.
const ID_PERIOD_DAYS = 45;
const TOTAL_EXCHANGE_DAYS = 180;

function daysSince(dateStr: string): number {
  const close = new Date(dateStr + "T00:00:00Z");
  const today = new Date();
  const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((todayUTC - close.getTime()) / 86400000);
}

// A fixed, perceptually-distinct palette (not the phase colors, which are
// reserved for the bar's two zones) so each buyer keeps a recognizable
// dot color of their own — picked deterministically from their contact
// id so it stays stable across renders/sessions rather than shifting
// whenever the sort order changes.
const DOT_COLORS = [
  "#60A5FA", "#F472B6", "#FB923C", "#A78BFA", "#22D3EE",
  "#E879F9", "#A3E635", "#FDE047", "#2DD4BF", "#FDA4AF",
];
function colorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return DOT_COLORS[Math.abs(hash) % DOT_COLORS.length];
}
const ID_DEADLINE_PERCENT = (ID_PERIOD_DAYS / TOTAL_EXCHANGE_DAYS) * 100;

function ExchangeTimeline({
  exchanges, onOpenContact,
}: {
  exchanges: Array<{ _id: Id<"exchanges">; contactName: string; clientContactId?: Id<"contacts">; relinquishedCloseDate?: string; status: string }>;
  onOpenContact: (id: Id<"contacts">) => void;
}) {
  const active = exchanges.filter((e) => !e.status.startsWith("Closed") && !e.status.startsWith("Failed"));
  const withDate = active.filter((e) => e.relinquishedCloseDate);
  const withoutDate = active.length - withDate.length;

  const points = withDate
    .map((e) => {
      const elapsed = daysSince(e.relinquishedCloseDate!);
      return {
        ...e,
        elapsed,
        percent: Math.min(100, Math.max(0, (elapsed / TOTAL_EXCHANGE_DAYS) * 100)),
        overdue: elapsed > TOTAL_EXCHANGE_DAYS,
        inIdPeriod: elapsed <= ID_PERIOD_DAYS,
      };
    })
    .sort((a, b) => b.elapsed - a.elapsed);

  return (
    <div className="panel p-6 mb-6">
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-lg font-semibold">Exchange Timeline</h2>
        <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>
          Each exchange plotted on its own 180-day clock from its downleg close date
        </span>
      </div>

      {points.length === 0 ? (
        <p className="text-sm py-4" style={{ color: "var(--text-dimmer)" }}>
          No active exchange has a Downleg Closing Date set yet — add one to plot it here.
        </p>
      ) : (
        <>
          <div className="relative mt-8" style={{ height: 72 }}>
            <div
              className="absolute inset-y-0 left-0 rounded-l-xl"
              style={{ width: `${ID_DEADLINE_PERCENT}%`, background: "#92400E" }}
            />
            <div
              className="absolute inset-y-0 right-0 rounded-r-xl"
              style={{ width: `${100 - ID_DEADLINE_PERCENT}%`, background: "#065F46" }}
            />
            <div
              className="absolute inset-y-0"
              style={{ left: `${ID_DEADLINE_PERCENT}%`, width: 2, background: "var(--text)" }}
            />
            {/* All three day labels get the same bold, bright treatment —
                Day 45 sits exactly on the seam between the two zones
                (45/180 of the way across, same x-position as the divider
                line), not spread evenly across the bar's width. */}
            <span
              className="absolute text-xs font-semibold whitespace-nowrap"
              style={{ left: 0, top: -24, color: "var(--text)" }}
            >
              Day 0 — Downleg Closes
            </span>
            <span
              className="absolute text-xs font-semibold whitespace-nowrap"
              style={{ left: `${ID_DEADLINE_PERCENT}%`, transform: "translateX(-50%)", top: -24, color: "var(--text)" }}
            >
              Day {ID_PERIOD_DAYS} — ID Deadline
            </span>
            <span
              className="absolute text-xs font-semibold whitespace-nowrap"
              style={{ right: 0, top: -24, color: "var(--text)" }}
            >
              Day {TOTAL_EXCHANGE_DAYS} — Must Close
            </span>
            {points.map((p) => {
              const color = colorForKey(p.clientContactId ?? p._id);
              return (
                <div
                  key={p._id}
                  title={`${p.contactName} — day ${p.elapsed} of ${TOTAL_EXCHANGE_DAYS}${p.overdue ? " (past the 180-day deadline)" : p.inIdPeriod ? " (identification period)" : " (closing period)"}`}
                  className="absolute cursor-pointer"
                  style={{ left: `${p.percent}%`, top: "50%", transform: "translate(-50%, -50%)" }}
                  onClick={() => p.clientContactId && onOpenContact(p.clientContactId)}
                >
                  <div
                    className="rounded-full"
                    style={{
                      width: 30, height: 30,
                      background: color,
                      border: p.overdue ? "4px solid var(--chip-red-text)" : "3px solid var(--panel)",
                      boxShadow: "0 2px 6px rgba(var(--shadow-tint),0.5)",
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* One color per person everywhere — the dot on the bar, the
              swatch here, and this pill's own border all use the exact
              same colorForKey() value, so there's never a case where a
              buyer appears as one color on the bar and a different one
              in the legend. Phase/urgency is conveyed separately, as
              text, not by recoloring the whole pill. */}
          <div className="flex flex-wrap gap-2 mt-5">
            {points.map((p) => {
              const color = colorForKey(p.clientContactId ?? p._id);
              return (
                <button
                  key={p._id}
                  type="button"
                  className="pill flex items-center gap-1.5"
                  style={{
                    background: "var(--panel-2)",
                    border: `4px solid ${color}`,
                    color,
                    cursor: p.clientContactId ? "pointer" : "default",
                  }}
                  onClick={() => p.clientContactId && onOpenContact(p.clientContactId)}
                >
                  <span className="rounded-full flex-shrink-0" style={{ width: 9, height: 9, background: color }} />
                  {p.contactName || "—"} · Day {p.elapsed}
                  {p.overdue && <span style={{ color: "var(--chip-red-text)", fontWeight: 700 }}> · OVERDUE</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
      {withoutDate > 0 && (
        <p className="text-xs mt-3" style={{ color: "var(--text-dimmer)" }}>
          {withoutDate} active exchange{withoutDate === 1 ? "" : "s"} not shown — no Downleg Closing Date set yet.
        </p>
      )}
    </div>
  );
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

      <ExchangeTimeline exchanges={exchanges ?? []} onOpenContact={setOpenContactId} />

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
              <ResizableTh index={7} onResizeStart={startResize}>Downleg Closing Date</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>45-Day ID Period Deadline</ResizableTh>
              <ResizableTh index={9} onResizeStart={startResize}>180-Day Deadline</ResizableTh>
              <ResizableTh index={10} onResizeStart={startResize}>Status</ResizableTh>
              <ResizableTh index={11} onResizeStart={startResize}>Notes</ResizableTh>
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
                <td><InlineDate value={e.relinquishedCloseDate} onCommit={(relinquishedCloseDate) => update({ id: e._id, relinquishedCloseDate })} /></td>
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
                    <button
                      className="btn-text"
                      style={{ color: "var(--chip-emerald-text)" }}
                      onClick={() => update({ id: e._id, status: "Closed - Won" })}
                    >
                      Closed Won
                    </button>
                    <button
                      className="btn-text"
                      style={{ color: "var(--chip-red-text)" }}
                      onClick={() => update({ id: e._id, status: "Closed - Lost" })}
                    >
                      Closed Lost
                    </button>
                    <button className="btn-danger-text" onClick={() => remove({ id: e._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {(exchanges ?? []).length === 0 && (
              <tr><td colSpan={13}><EmptyState icon={Repeat} message="No active exchanges yet." /></td></tr>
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
  const [deadline45, setDeadline45] = useState("");
  const [status, setStatus] = useState(EXCHANGE_STATUSES[0]);
  const [notes, setNotes] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");

  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  // Same flexibility as the list view: the broker fills in whichever date
  // the client actually gave them, and the other one derives from it —
  // editing the close date re-derives the 45-day deadline (close + 45),
  // editing the 45-day deadline re-derives the close date instead
  // (45-day - 45), and the 180-day deadline always follows the 45-day
  // deadline (+135), whichever way it got set.
  function onCloseDateChange(v: string) {
    setRelinquishedCloseDate(v);
    if (v) setDeadline45(addDaysPreview(v, 45) ?? "");
  }
  function onDeadline45Change(v: string) {
    setDeadline45(v);
    if (v) setRelinquishedCloseDate(addDaysPreview(v, -45) ?? "");
  }
  const deadline180Preview = addDaysPreview(deadline45, 135) ?? "";
  const ltvPreview = debtAmount
    ? ltvRangeText(Number(debtAmount), estValueMin ? Number(estValueMin) : undefined, estValueMax ? Number(estValueMax) : undefined)
    : "";

  function close() {
    setClientContactId(null);
    setDebtAmount(""); setEstValueMin(""); setEstValueMax("");
    setRelinquishedProperty(""); setRelinquishedPrice(""); setRelinquishedCloseDate("");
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
        <div>
          <label className="field-label">Relinquished Property (Downleg) Sale Price ($)</label>
          <input type="number" className="input" value={relinquishedPrice} onChange={(e) => setRelinquishedPrice(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Estimated Low Value ($)</label>
            <input type="number" className="input" value={estValueMin} onChange={(e) => setEstValueMin(e.target.value)} placeholder="4000000" />
          </div>
          <div>
            <label className="field-label">Estimated High Value ($)</label>
            <input type="number" className="input" value={estValueMax} onChange={(e) => setEstValueMax(e.target.value)} placeholder="4500000" />
          </div>
        </div>
        <div>
          <label className="field-label">LTV <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(calculated)</span></label>
          <input type="text" className="input" value={ltvPreview} disabled />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">Downleg Closing Date</label>
            <input type="date" className="input" value={relinquishedCloseDate} onChange={(e) => onCloseDateChange(e.target.value)} />
          </div>
          <div>
            <label className="field-label">45-Day ID Period Deadline</label>
            <input type="date" className="input" value={deadline45} onChange={(e) => onDeadline45Change(e.target.value)} />
          </div>
          <div>
            <label className="field-label">180-Day Deadline <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(auto-set)</span></label>
            <input type="date" className="input" value={deadline180Preview} disabled />
          </div>
        </div>
        <div>
          <label className="field-label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            {EXCHANGE_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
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
