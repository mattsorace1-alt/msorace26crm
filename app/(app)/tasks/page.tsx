"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Modal from "@/components/Modal";
import DatePresets from "@/components/DatePresets";
import EntityCombobox from "@/components/EntityCombobox";
import { InlineDate } from "@/components/InlineEdit";
import EditTaskModal from "@/components/EditTaskModal";
import ContactDetailView from "@/components/ContactDetailView";
import CompanyDetailView from "@/components/CompanyDetailView";
import { TASK_PRIORITIES } from "@/lib/constants";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import { dealTitle } from "@/lib/dealDisplay";
import MatchReasonTag from "@/components/MatchReasonTag";
import EmptyState from "@/components/EmptyState";
import { CheckSquare, Users2, MapPin, Locate } from "lucide-react";
import { nominatimReverse, formatReverseAddress } from "@/lib/nominatim";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";

const PropertyMap = dynamic(() => import("@/components/PropertyMap"), { ssr: false });
const GoogleDealsMap = dynamic(() => import("@/components/GoogleDealsMap"), { ssr: false });
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

// Tasks with no due date sort after everything that has one, so the
// closest deadline is always at the top (rule).
function byDueDateAsc(a: { due?: string }, b: { due?: string }) {
  if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
  if (a.due) return -1;
  if (b.due) return 1;
  return 0;
}

// Most-recently-finished first — tasks with no doneAt (done before this
// field existed) sort to the bottom rather than crowding the top.
function byDoneAtDesc(a: { doneAt?: string }, b: { doneAt?: string }) {
  if (a.doneAt && b.doneAt) return a.doneAt > b.doneAt ? -1 : a.doneAt < b.doneAt ? 1 : 0;
  if (a.doneAt) return -1;
  if (b.doneAt) return 1;
  return 0;
}

function fmtDoneAt(iso?: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export default function TasksPage() {
  const tasks = useQuery(api.tasks.list);
  const deals = useQuery(api.deals.list);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const createTask = useMutation(api.tasks.create);
  const updateTask = useMutation(api.tasks.update);
  const toggleDone = useMutation(api.tasks.toggleDone);
  const removeTask = useMutation(api.tasks.remove);
  const autoPin = useAutoPinOnCreate();

  // Same flow as the Dashboard map's flag feature — looks up the real
  // street address (free, via OpenStreetMap) so a site flagged straight
  // from this map is immediately readable instead of raw coordinates.
  async function createFlaggedTask(p: { lat: number; lng: number; desc: string }) {
    const geo = await nominatimReverse(p.lat, p.lng);
    const address = geo.ok ? formatReverseAddress(geo.result) : "Flagged location (address lookup failed)";
    const id = await createTask({ desc: address, notes: p.desc || undefined, priority: "Medium", lat: p.lat, lng: p.lng });
    autoPin("task", id);
  }

  const [editingTaskId, setEditingTaskId] = useState<Id<"tasks"> | null>(null);
  const [pinnedMapSelectedId, setPinnedMapSelectedId] = useState<string | null>(null);
  const pinnedMapRef = useRef<HTMLDivElement>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [tab, setTab] = useState<"open" | "buyer-matches" | "pinned-properties">("open");
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [due, setDue] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState(TASK_PRIORITIES[1]);
  const [dealId, setDealId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  // Embedded, not a route navigation (see ContactDetailView/
  // CompanyDetailView) — opening a task's linked contact/account used to
  // jump to /contacts/[id] or /companies/[id], a real page change, so the
  // dimmed background behind it showed that unrelated list instead of
  // this Tasks page.
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [openAccountId, setOpenAccountId] = useState<Id<"accounts"> | null>(null);

  const dealItems = (deals ?? []).map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  // Who/what a task is tied to, for the Contact column — prefers the
  // linked contact (showing its company underneath), falling back to a
  // directly-linked account when there's no contact.
  function linkedFor(t: { contactId?: string; accountId?: string }) {
    const contact = t.contactId ? (contacts ?? []).find((c) => c._id === t.contactId) : undefined;
    if (contact) {
      return { name: contact.name, sub: contact.companyName, kind: "contact" as const, id: contact._id };
    }
    const account = t.accountId ? (companies ?? []).find((a) => a._id === t.accountId) : undefined;
    if (account) return { name: account.name, sub: undefined, kind: "account" as const, id: account._id };
    return null;
  }

  const wsReasonByTask = new Map<string, string>();
  // Strictly pinned-only while a workspace is active — see contacts/page.tsx.
  const wsFilter = (t: { _id: Id<"tasks"> }) => {
    if (!activeWorkspace) return true;
    const pinned = (activeWorkspace.pinnedTaskIds ?? []).includes(t._id);
    if (pinned) wsReasonByTask.set(t._id, "Pinned");
    return pinned;
  };

  // A site flagged off the map (lat/lng set, no address field of its own —
  // just whatever street address got reverse-geocoded at flag time, which
  // isn't always reliable for land/rural spots) — pulled into its own
  // section below rather than mixed into the regular Open list.
  const isFlaggedProperty = (t: { lat?: number; lng?: number }) => typeof t.lat === "number" && typeof t.lng === "number";

  const openAll = (tasks ?? []).filter((t) => !t.done && !isFlaggedProperty(t) && wsFilter(t));
  // Auto-generated buyer matches get their own tab — they arrive in bulk
  // from the nightly matching cron and would otherwise drown out the
  // follow-ups actually worth acting on today.
  const open = openAll.filter((t) => !t.source).sort(byDueDateAsc);
  const buyerMatches = openAll.filter((t) => t.source === "buyer-match").sort(byDueDateAsc);
  const listingExpirations = openAll.filter((t) => t.source === "listing-expiration").sort(byDueDateAsc);
  const done = (tasks ?? []).filter((t) => t.done && wsFilter(t)).sort(byDoneAtDesc);
  const activeList = tab === "open" ? open : buyerMatches;

  // In a workspace, only sites pinned to THIS one (an exact pin check, not
  // the fuzzy text-match wsFilter uses elsewhere — a flagged site's only
  // real "match" signal is being pinned). With no workspace active, every
  // flagged site shows regardless of which workspace(s) it belongs to — so
  // nothing flagged ever goes missing just because you're not currently
  // "in" that workspace. The row's own WorkspaceMultiSelect shows/edits
  // every workspace it's actually pinned to, not just one.
  const pinnedProperties = (tasks ?? [])
    .filter((t) => !t.done && isFlaggedProperty(t))
    .filter((t) => !activeWorkspace || (activeWorkspace.pinnedTaskIds ?? []).includes(t._id))
    .sort(byDueDateAsc);

  function resetForm() {
    setDesc(""); setDue(""); setDueTime(""); setPriority(TASK_PRIORITIES[1]);
    setDealId(null); setContactId(null); setAccountId(null); setNotes("");
  }

  async function handleSave() {
    if (!desc.trim()) return;
    await createTask({
      desc: desc.trim(),
      due: due || undefined,
      dueTime: dueTime || undefined,
      priority,
      dealId: (dealId as Id<"deals">) || undefined,
      contactId: (contactId as Id<"contacts">) || undefined,
      accountId: (accountId as Id<"accounts">) || undefined,
      notes: notes || undefined,
    });
    resetForm();
    setModalOpen(false);
  }

  return (
    <div>
      <WorkspaceBanner workspace={activeWorkspace} note="the lists below are narrowed to it." />
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-subtitle">Follow-ups tied to properties and contacts.</p>
        </div>
        <button onClick={() => setModalOpen(true)} className="btn-primary">
          + Add task
        </button>
      </div>

      <div className="grid grid-cols-3 gap-6 mb-8 items-start">
        <div className="col-span-2">
          <div className="flex gap-1 mb-3" style={{ borderBottom: "1px solid var(--border-soft)" }}>
            {([
              { key: "open" as const, label: `Open (${open.length})` },
              { key: "buyer-matches" as const, label: `Buyer Matches (${buyerMatches.length})` },
              { key: "pinned-properties" as const, label: `Pinned Properties (Need Research) (${pinnedProperties.length})` },
            ]).map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => setTab(o.key)}
                className="px-3 py-2 text-sm font-medium"
                style={{
                  borderBottom: tab === o.key ? "2px solid var(--accent-ring)" : "2px solid transparent",
                  color: tab === o.key ? "var(--text)" : "var(--text-dim)",
                  marginBottom: -1,
                }}
              >
                {o.label}
              </button>
            ))}
          </div>

          {tab === "pinned-properties" ? (
            <>
              {/* Sites flagged off the Dashboard map — not "a task to do"
                  the way everything else here is, more "a place to go look
                  into," so they get their own map (every pin at once,
                  regardless of which property table row is scrolled into
                  view) plus a bigger, unmissable Maps button per row — the
                  auto-resolved address is only ever a best guess, useless
                  for land/rural spots with no real street address, while
                  lat/lng always points at the exact spot. */}
              <div ref={pinnedMapRef} className="rounded-lg overflow-hidden mb-4" style={{ border: "1px solid var(--border-soft)" }}>
                {GOOGLE_MAPS_KEY ? (
                  <GoogleDealsMap
                    deals={[]}
                    flags={pinnedProperties.map((t) => ({ _id: t._id, lat: t.lat as number, lng: t.lng as number, desc: t.desc }))}
                    selectedId={pinnedMapSelectedId}
                    onRemoveFlag={(id) => toggleDone({ id: id as Id<"tasks"> })}
                    onCreateFlag={createFlaggedTask}
                    onOpenFlag={(id) => setEditingTaskId(id as Id<"tasks">)}
                  />
                ) : (
                  <PropertyMap
                    deals={[]}
                    flags={pinnedProperties.map((t) => ({ _id: t._id, lat: t.lat as number, lng: t.lng as number, desc: t.desc }))}
                    selectedId={pinnedMapSelectedId}
                    onCreateFlag={createFlaggedTask}
                    onOpenFlag={(id) => setEditingTaskId(id as Id<"tasks">)}
                  />
                )}
              </div>

              {pinnedProperties.length > 0 && (
                <div className="flex items-center gap-3 px-4 pb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-dimmer)" }}>
                  <span style={{ width: "13px" }} />
                  <span className="flex-1 min-w-0">Address</span>
                  <span className="shrink-0" style={{ width: "14rem" }}>Workspace</span>
                  <span className="shrink-0" style={{ width: "19rem" }} />
                  <span className="shrink-0" style={{ width: "3rem" }} />
                </div>
              )}

              <div className="space-y-2">
                {pinnedProperties.map((t) => (
                  <div
                    key={t._id}
                    className="group bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center gap-3 cursor-pointer hover:border-slate-300"
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest("input, button, a, select")) return;
                      setEditingTaskId(t._id);
                    }}
                  >
                    <input type="checkbox" checked={false} onChange={() => toggleDone({ id: t._id })} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm">{t.desc}</div>
                      {t.notes && <div className="text-xs text-slate-400 truncate">{t.notes}</div>}
                    </div>
                    {/* Every workspace this flag is pinned to, not just the
                        first match — same multi-select used on Contacts, so
                        a site can live in more than one workspace at once
                        and still be unpinned from just one with a click. */}
                    <div className="shrink-0 min-w-0" style={{ width: "14rem" }}>
                      <WorkspaceMultiSelect kind="task" recordId={t._id} />
                    </div>
                    <div className="shrink-0 flex items-center gap-2" style={{ width: "19rem" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setPinnedMapSelectedId(t._id);
                          pinnedMapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }}
                        className="btn-secondary flex items-center justify-center gap-1.5"
                        style={{ width: "9rem", borderColor: "var(--accent-ring)", color: "var(--accent-ring)" }}
                      >
                        <Locate size={14} /> Locate on Map
                      </button>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${t.lat},${t.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary flex items-center justify-center gap-1.5"
                        style={{ width: "9rem" }}
                      >
                        <MapPin size={14} /> View on Maps
                      </a>
                    </div>
                    <button onClick={() => removeTask({ id: t._id })} className="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 text-left" style={{ width: "3rem" }}>Delete</button>
                  </div>
                ))}
                {pinnedProperties.length === 0 && (
                  <EmptyState icon={MapPin} message="No flagged properties right now." />
                )}
              </div>
            </>
          ) : (
            <>
              {activeList.length > 0 && (
                <div className="flex items-center gap-3 px-4 pb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-dimmer)" }}>
                  <span style={{ width: "13px" }} />
                  <span className="flex-1 min-w-0">Task</span>
                  <span className="shrink-0" style={{ width: "11rem" }}>Contact</span>
                  <span className="shrink-0" style={{ width: "14rem" }}>Workspace</span>
                  <span className="shrink-0" style={{ width: "9.5rem" }}>Due</span>
                  <span className="shrink-0" style={{ width: "3rem" }} />
                </div>
              )}

              <div className="space-y-2">
                {activeList.map((t) => {
                  const linked = linkedFor(t);
                  return (
                    <div
                      key={t._id}
                      className="group bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center gap-3 cursor-pointer hover:border-slate-300"
                      onClick={(e) => {
                        const target = e.target as HTMLElement;
                        if (target.closest("input, button, a, select")) return;
                        setEditingTaskId(t._id);
                      }}
                    >
                      <input type="checkbox" checked={false} onChange={() => toggleDone({ id: t._id })} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm">{t.desc}</div>
                        {t.notes && <div className="text-xs text-slate-400 truncate">{t.notes}</div>}
                        {activeWorkspace && <MatchReasonTag reason={wsReasonByTask.get(t._id)} />}
                      </div>
                      <div className="shrink-0 min-w-0" style={{ width: "11rem" }}>
                        {linked ? (
                          <button
                            type="button"
                            className="block min-w-0 hover:underline text-left"
                            style={{ color: "var(--accent-ring)" }}
                            onClick={() => (linked.kind === "contact" ? setOpenContactId(linked.id) : setOpenAccountId(linked.id))}
                          >
                            <span className="block text-sm truncate">{linked.name}</span>
                            {linked.sub && <span className="block text-xs truncate" style={{ color: "var(--text-dimmer)" }}>{linked.sub}</span>}
                          </button>
                        ) : (
                          <span className="text-sm" style={{ color: "var(--text-dimmer)" }}>—</span>
                        )}
                      </div>
                      <div className="shrink-0 min-w-0" style={{ width: "14rem" }}>
                        <WorkspaceMultiSelect kind="task" recordId={t._id} />
                      </div>
                      <div className="shrink-0" style={{ width: "9.5rem" }}>
                        <InlineDate value={t.due} onCommit={(due) => updateTask({ id: t._id, due: due ?? "" })} />
                      </div>
                      <button onClick={() => removeTask({ id: t._id })} className="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 text-left" style={{ width: "3rem" }}>Delete</button>
                    </div>
                  );
                })}
                {activeList.length === 0 && (
                  <EmptyState icon={tab === "open" ? CheckSquare : Users2} message={tab === "open" ? "Nothing open — nice." : "No buyer matches right now."} />
                )}
              </div>
            </>
          )}
        </div>

        {/* Listing expirations live in their own quieter column, off to the
            side — so day-to-day follow-ups (calls, voicemails) stay the
            focal point of the main list instead of getting buried. */}
        <div>
          <h2 className="text-sm font-semibold text-slate-500 mb-2">Listing Expirations ({listingExpirations.length})</h2>
          <div className="space-y-2">
            {listingExpirations.map((t) => (
              <div
                key={t._id}
                className="group bg-white border border-slate-100 rounded-lg px-3 py-2.5 flex items-start gap-2.5 cursor-pointer hover:border-slate-300"
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("input, button")) return;
                  setEditingTaskId(t._id);
                }}
              >
                <input type="checkbox" checked={false} onChange={() => toggleDone({ id: t._id })} className="mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{t.desc}</div>
                  <div className="text-xs text-slate-400">{t.due ?? "No due date"}</div>
                  {t.notes && <div className="text-xs text-slate-400 truncate">{t.notes}</div>}
                </div>
                <button onClick={() => removeTask({ id: t._id })} className="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">Delete</button>
              </div>
            ))}
            {listingExpirations.length === 0 && <div className="text-slate-400 text-sm">None coming up.</div>}
          </div>
        </div>
      </div>

      {done.length > 0 && (
        <div>
          <div className="collapsible-header" onClick={() => setDoneOpen((v) => !v)}>
            {doneOpen ? "▾" : "▸"} Done ({done.length})
          </div>
          {doneOpen && (
            <div className="space-y-2">
              {done.map((t) => (
                <div
                  key={t._id}
                  className="bg-white border border-slate-100 rounded-lg px-4 py-3 flex items-center gap-3 opacity-60 cursor-pointer hover:opacity-80"
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("input, button")) return;
                    setEditingTaskId(t._id);
                  }}
                >
                  <input type="checkbox" checked={true} onChange={() => toggleDone({ id: t._id })} />
                  <div className="flex-1 text-sm line-through">{t.desc}</div>
                  <div className="shrink-0 text-xs" style={{ color: "var(--text-dimmer)" }}>
                    {fmtDoneAt(t.doneAt) ?? "—"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => { setModalOpen(false); resetForm(); }} title="Add task" wide>
        <div className="space-y-3">
          <div>
            <label className="field-label">Subject</label>
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Send LOI to buyer's broker" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Due date</label>
              <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
              <DatePresets onPick={setDue} />
            </div>
            <div>
              <label className="field-label">Time <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(optional)</span></label>
              <input type="time" className="input" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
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
              <label className="field-label">Related contact</label>
              <EntityCombobox
                items={contactItems}
                value={contactId}
                onSelect={setContactId}
                allowCreate={false}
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
                allowCreate={false}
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
            <button className="btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>Add task</button>
          </div>
        </div>
      </Modal>

      <EditTaskModal
        task={(tasks ?? []).find((t) => t._id === editingTaskId) ?? null}
        onClose={() => setEditingTaskId(null)}
        dealItems={dealItems}
        contactItems={contactItems}
        companyItems={companyItems}
      />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {openAccountId && <CompanyDetailView id={openAccountId} onClose={() => setOpenAccountId(null)} />}
    </div>
  );
}
