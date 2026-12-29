"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import ContactDetailView from "@/components/ContactDetailView";
import AddExchangeModal from "@/components/AddExchangeModal";
import ResizableTh from "@/components/ResizableTh";
import { InlineDate, InlineText, InlineCurrency } from "@/components/InlineEdit";
import EstValueRangeCell from "@/components/EstValueRangeCell";
import { EXCHANGE_STATUSES } from "@/lib/constants";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { ltvRangeText } from "@/lib/exchangeMath";
import EmptyState from "@/components/EmptyState";
import { Repeat } from "lucide-react";

const EXCHANGES_COL_DEFAULTS = [143, 117, 169, 169, 220, 120, 120, 130, 117, 117, 182, 208, 1];

type ExchangeRow = {
  _id: Id<"exchanges">;
  clientContactId?: Id<"contacts">;
  contactName: string;
  lastContacted?: string;
  atRisk?: boolean;
  atRiskReason?: string;
  relinquishedProperty?: string;
  replacementProperty?: string;
  estValueMin?: number;
  estValueMax?: number;
  debtAmount?: number;
  relinquishedCloseDate?: string;
  deadline45?: string;
  deadline180?: string;
  status: string;
  notes?: string;
};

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

function ExchangeTable({
  rows, storageKey, colDefaults, onOpenContact, emptyMessage, showClosedActions,
}: {
  rows: ExchangeRow[];
  storageKey: string;
  colDefaults: number[];
  onOpenContact: (id: Id<"contacts">) => void;
  emptyMessage: string;
  showClosedActions: boolean;
}) {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths(storageKey, colDefaults, { 1: 110 });
  const update = useMutation(api.exchanges.update);
  const remove = useMutation(api.exchanges.remove);

  return (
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
          {rows.map((e) => (
            <tr key={e._id} className="group">
              <td>
                <div className="flex items-center gap-2">
                  {e.clientContactId ? (
                    <button type="button" className="hover:underline" style={{ color: "var(--text)" }} onClick={() => onOpenContact(e.clientContactId!)}>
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
                  {showClosedActions && (
                    <>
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
                    </>
                  )}
                  <button className="btn-danger-text" onClick={() => remove({ id: e._id })}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={13}><EmptyState icon={Repeat} message={emptyMessage} /></td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function ExchangesPage() {
  const exchanges = useQuery(api.exchanges.list);
  const contacts = useQuery(api.contacts.list);
  const [addOpen, setAddOpen] = useState(false);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);

  // "Active" here means still in motion — everything else (won, lost, or
  // failed for either reason) is history, kept visible below instead of
  // mixed into the working list or deleted.
  const activeRows = (exchanges ?? []).filter((e) => !e.status.startsWith("Closed") && !e.status.startsWith("Failed"));
  const closedRows = (exchanges ?? []).filter((e) => e.status.startsWith("Closed") || e.status.startsWith("Failed"));

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Active 1031 Exchanges</h1>
          <p className="page-subtitle">45/180-day deadlines auto-calculated from close date.</p>
        </div>
        <button onClick={() => setAddOpen(true)} className="btn-primary">+ Add exchange</button>
      </div>

      <ExchangeTimeline exchanges={activeRows} onOpenContact={setOpenContactId} />

      <ExchangeTable
        rows={activeRows}
        storageKey="exchanges"
        colDefaults={EXCHANGES_COL_DEFAULTS}
        onOpenContact={setOpenContactId}
        emptyMessage="No active exchanges yet."
        showClosedActions
      />

      {closedRows.length > 0 && (
        <div className="mt-10">
          <div className="flex items-baseline gap-2 mb-3">
            <h2 className="text-lg font-semibold">Closed &amp; Past Exchanges</h2>
            <span className="text-sm" style={{ color: "var(--text-dimmer)" }}>({closedRows.length})</span>
          </div>
          <ExchangeTable
            rows={closedRows}
            storageKey="exchanges-closed"
            colDefaults={EXCHANGES_COL_DEFAULTS}
            onOpenContact={setOpenContactId}
            emptyMessage="No closed exchanges yet."
            showClosedActions={false}
          />
        </div>
      )}

      {addOpen && <AddExchangeModal onClose={() => setAddOpen(false)} contacts={contacts ?? []} />}
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}
