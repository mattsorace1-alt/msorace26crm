"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Fragment, useState } from "react";
import Modal from "@/components/Modal";
import DatePresets from "@/components/DatePresets";
import EntityCombobox from "@/components/EntityCombobox";
import FullContactForm from "@/components/FullContactForm";
import FullAccountForm from "@/components/FullAccountForm";
import ContactDetailView from "@/components/ContactDetailView";
import { TASK_PRIORITIES } from "@/lib/constants";
import { dealTitle } from "@/lib/dealDisplay";
import { fmtTime } from "@/lib/time";

function getWeekStart(d: Date) {
  const dt = new Date(d);
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() - dt.getDay());
  return dt;
}
function fmtDate(d: Date) {
  return d.toISOString().slice(0, 10);
}
function hourLabel(h: number) {
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12} ${period}`;
}

export default function CalendarPage() {
  const tasks = useQuery(api.tasks.list);
  const deals = useQuery(api.deals.list);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const createTask = useMutation(api.tasks.create);
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [due, setDue] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [dueTimeEnd, setDueTimeEnd] = useState("");
  const [priority, setPriority] = useState(TASK_PRIORITIES[1]);
  const [dealId, setDealId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  // Embedded, not a route navigation (see ContactDetailView) — this used
  // to jump to /contacts/[id], a real page change, so the dimmed
  // background behind it showed the Contacts list instead of Calendar.
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  // Set after a nested "+ New Account" started from inside the quick
  // contact form finishes, so FullContactForm can pick it up and select it
  // automatically instead of leaving its own Account field empty.
  const [pendingAccountId, setPendingAccountId] = useState<string | null>(null);

  const dealItems = (deals ?? []).map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));
  // FullContactForm only ever reads `_id`/`name` off each entry.
  const companiesForForm = companyItems.map((c) => ({ _id: c.id, name: c.name }));

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });
  const hours = Array.from({ length: 17 }, (_, i) => i + 7); // 7am - 11pm

  function openSlot(date: string, hour: number) {
    setDesc(""); setNotes("");
    setDue(date);
    setDueTime(`${String(hour).padStart(2, "0")}:00`);
    // Defaults to a 1-hour block — the common case — but it's just a
    // starting point, adjustable before saving.
    setDueTimeEnd(`${String((hour + 1) % 24).padStart(2, "0")}:00`);
    setPriority(TASK_PRIORITIES[1]);
    setDealId(null); setContactId(null); setAccountId(null);
    setQuickContactOpen(false); setQuickCompanyOpen(false); setPendingAccountId(null);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
  }

  async function handleSave() {
    if (!desc.trim()) return;
    await createTask({
      desc: desc.trim(),
      due: due || undefined,
      dueTime: dueTime || undefined,
      dueTimeEnd: dueTimeEnd || undefined,
      priority,
      dealId: (dealId as Id<"deals">) || undefined,
      contactId: (contactId as Id<"contacts">) || undefined,
      accountId: (accountId as Id<"accounts">) || undefined,
      notes: notes || undefined,
    });
    setModalOpen(false);
  }

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 56px)" }}>
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-subtitle">Click any open time slot to schedule a task there.</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <button className="px-2 py-1 border rounded" onClick={() => setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() - 7); return d; })}>←</button>
          <button className="px-2 py-1 border rounded" onClick={() => setWeekStart(getWeekStart(new Date()))}>Today</button>
          <button className="px-2 py-1 border rounded" onClick={() => setWeekStart((w) => { const d = new Date(w); d.setDate(d.getDate() + 7); return d; })}>→</button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-auto" style={{ flex: 1, minHeight: 0 }}>
        <div className="grid" style={{ gridTemplateColumns: "64px repeat(7, minmax(120px, 1fr))" }}>
          <div className="bg-slate-50 border-b border-r border-slate-100" style={{ position: "sticky", top: 0, zIndex: 1 }}></div>
          {days.map((d) => (
            <div
              key={d.toISOString()}
              className="bg-slate-50 border-b border-r border-slate-100 text-center py-2 text-xs font-medium text-slate-500"
              style={{ position: "sticky", top: 0, zIndex: 1 }}
            >
              {d.toLocaleDateString("en-US", { weekday: "short" })}
              <div className="text-sm font-semibold text-slate-800">{d.getDate()}</div>
            </div>
          ))}
          <div className="text-right pr-2 pt-1 text-[10px] text-slate-400 border-b border-r border-slate-100 bg-slate-50">
            All day
          </div>
          {days.map((d) => {
            const dateStr = fmtDate(d);
            // Tasks with a due date but no specific time (most auto-created
            // deadline/reminder tasks — 45/180-day exchange deadlines,
            // follow-ups, etc.) have nowhere to render in the hourly grid
            // below and would otherwise be invisible on this page entirely.
            const allDayTasks = (tasks ?? []).filter((t) => t.due === dateStr && !t.dueTime);
            return (
              <div key={`allday-${dateStr}`} className="border-b border-r border-slate-100 min-h-[28px] p-1">
                {allDayTasks.map((t) => (
                  <div key={t._id} className="bg-emerald-100 text-emerald-800 text-[10px] rounded px-1 mb-0.5 truncate">
                    {t.desc}
                  </div>
                ))}
              </div>
            );
          })}
          {hours.map((h) => (
            <Fragment key={h}>
              <div className="text-right pr-2 pt-1 text-[10px] text-slate-400 border-b border-r border-slate-100 bg-slate-50">
                {hourLabel(h)}
              </div>
              {days.map((d) => {
                const dateStr = fmtDate(d);
                const cellTasks = (tasks ?? []).filter((t) => t.due === dateStr && t.dueTime && parseInt(t.dueTime.split(":")[0]) === h);
                return (
                  <div
                    key={`${dateStr}-${h}`}
                    className="border-b border-r border-slate-100 min-h-[44px] p-1 cursor-pointer hover:bg-slate-50"
                    onClick={() => openSlot(dateStr, h)}
                  >
                    {cellTasks.map((t) => (
                      <div key={t._id} className="bg-emerald-100 text-emerald-800 text-[10px] rounded px-1 mb-0.5 truncate" title={t.desc}>
                        {t.dueTimeEnd && <span className="font-medium">{fmtTime(t.dueTime!)}–{fmtTime(t.dueTimeEnd)} </span>}
                        {t.desc}
                      </div>
                    ))}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      <Modal open={modalOpen} onClose={closeModal} title="Add task" wide>
        <div className="space-y-3">
          <div>
            <label className="field-label">Subject</label>
            <input className="input" autoFocus value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Send LOI to buyer's broker" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">Due date</label>
              <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
              <DatePresets onPick={setDue} />
            </div>
            <div>
              <label className="field-label">Start time</label>
              <input type="time" className="input" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
            </div>
            <div>
              <label className="field-label">End time</label>
              <input type="time" className="input" value={dueTimeEnd} onChange={(e) => setDueTimeEnd(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Priority</label>
              <select className="input" value={priority} onChange={(e) => setPriority(e.target.value)}>
                {TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">Related property</label>
              <EntityCombobox
                items={dealItems}
                value={dealId}
                onSelect={setDealId}
                allowCreate={false}
                placeholder="Search properties..."
                createLabel="Property"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between">
                <label className="field-label">Related contact</label>
                {contactId && (
                  <button
                    type="button"
                    onClick={() => setOpenContactId(contactId as Id<"contacts">)}
                    className="text-xs font-semibold"
                    style={{ color: "var(--accent-ring)" }}
                  >
                    View contact &rarr;
                  </button>
                )}
              </div>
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
              <label className="field-label">Related account</label>
              <EntityCombobox
                items={companyItems}
                value={accountId}
                onSelect={setAccountId}
                onCreateNew={(q) => { setQuickCompanyName(q); setQuickCompanyOpen(true); }}
                placeholder="Search accounts..."
                createLabel="Account"
              />
            </div>
          </div>
          <div>
            <label className="field-label">Description</label>
            <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={closeModal}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>Add task</button>
          </div>
        </div>
      </Modal>

      <Modal open={quickContactOpen} onClose={() => setQuickContactOpen(false)} title="Add contact" xl>
        <FullContactForm
          initialName={quickContactName}
          companies={companiesForForm}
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
            // A "+ New Account" started from the Related account field
            // lands here directly; one started from inside the nested
            // contact form instead hands off via pendingAccountId so that
            // form can select it on its own Account field.
            if (quickContactOpen) {
              setPendingAccountId(id);
            } else {
              setAccountId(id);
            }
            setQuickCompanyOpen(false);
          }}
        />
      </Modal>
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}
