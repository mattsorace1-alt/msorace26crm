"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useEffect, useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import DatePresets from "@/components/DatePresets";
import EntityCombobox from "@/components/EntityCombobox";
import { InlineDate } from "@/components/InlineEdit";
import { TASK_PRIORITIES } from "@/lib/constants";
import { taskMatchesWorkspace } from "@/lib/workspaceMatch";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import { dealTitle } from "@/lib/dealDisplay";
import MatchReasonTag from "@/components/MatchReasonTag";

// Tasks with no due date sort after everything that has one, so the
// closest deadline is always at the top (rule).
function byDueDateAsc(a: { due?: string }, b: { due?: string }) {
  if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
  if (a.due) return -1;
  if (b.due) return 1;
  return 0;
}

export default function TasksPage() {
  const tasks = useQuery(api.tasks.list);
  const deals = useQuery(api.deals.list);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const buyerNeeds = useQuery(api.buyerNeeds.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const createTask = useMutation(api.tasks.create);
  const updateTask = useMutation(api.tasks.update);
  const toggleDone = useMutation(api.tasks.toggleDone);
  const removeTask = useMutation(api.tasks.remove);

  const [editingTaskId, setEditingTaskId] = useState<Id<"tasks"> | null>(null);
  const [tab, setTab] = useState<"open" | "buyer-matches">("open");
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [due, setDue] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState(TASK_PRIORITIES[1]);
  const [dealId, setDealId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const dealItems = (deals ?? []).map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  // Who/what a task is tied to, for the Contact column — prefers the
  // linked contact (showing its company underneath), falling back to a
  // directly-linked account when there's no contact.
  function linkedFor(t: { contactId?: string; accountId?: string }) {
    const contact = t.contactId ? (contacts ?? []).find((c) => c._id === t.contactId) : undefined;
    if (contact) {
      return { name: contact.name, sub: contact.companyName, href: `/contacts/${contact._id}` };
    }
    const account = t.accountId ? (companies ?? []).find((a) => a._id === t.accountId) : undefined;
    if (account) return { name: account.name, sub: undefined, href: `/companies/${account._id}` };
    return null;
  }

  const wsReasonByTask = new Map<string, string>();
  const wsFilter = (t: { _id: string; desc?: string; notes?: string; contactId?: string; dealId?: string; accountId?: string }) => {
    if (!activeWorkspace) return true;
    const result = taskMatchesWorkspace(t, activeWorkspace, deals ?? [], contacts ?? [], companies ?? [], buyerNeeds ?? []);
    if (result.matched) wsReasonByTask.set(t._id, result.reasons[0]);
    return result.matched;
  };

  const openAll = (tasks ?? []).filter((t) => !t.done && wsFilter(t));
  // Auto-generated buyer matches get their own tab — they arrive in bulk
  // from the nightly matching cron and would otherwise drown out the
  // follow-ups actually worth acting on today.
  const open = openAll.filter((t) => !t.source).sort(byDueDateAsc);
  const buyerMatches = openAll.filter((t) => t.source === "buyer-match").sort(byDueDateAsc);
  const listingExpirations = openAll.filter((t) => t.source === "listing-expiration").sort(byDueDateAsc);
  const done = (tasks ?? []).filter((t) => t.done && wsFilter(t));
  const activeList = tab === "open" ? open : buyerMatches;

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
            ]).map((o) => (
              <button
                key={o.key}
                type="button"
                onClick={() => setTab(o.key)}
                className="px-3 py-2 text-sm font-medium"
                style={{
                  borderBottom: tab === o.key ? "2px solid var(--accent)" : "2px solid transparent",
                  color: tab === o.key ? "var(--text)" : "var(--text-dim)",
                  marginBottom: -1,
                }}
              >
                {o.label}
              </button>
            ))}
          </div>

          {activeList.length > 0 && (
            <div className="flex items-center gap-3 px-4 pb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-dimmer)" }}>
              <span style={{ width: "13px" }} />
              <span className="flex-1 min-w-0">Task</span>
              <span className="shrink-0" style={{ width: "11rem" }}>Contact</span>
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
                    if (target.closest("input, button, a")) return;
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
                      <Link href={linked.href} className="block min-w-0 hover:underline" style={{ color: "var(--accent)" }}>
                        <span className="block text-sm truncate">{linked.name}</span>
                        {linked.sub && <span className="block text-xs truncate" style={{ color: "var(--text-dimmer)" }}>{linked.sub}</span>}
                      </Link>
                    ) : (
                      <span className="text-sm" style={{ color: "var(--text-dimmer)" }}>—</span>
                    )}
                  </div>
                  <div className="shrink-0" style={{ width: "9.5rem" }}>
                    <InlineDate value={t.due} onCommit={(due) => updateTask({ id: t._id, due: due ?? "" })} />
                  </div>
                  <button onClick={() => removeTask({ id: t._id })} className="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 text-left" style={{ width: "3rem" }}>Delete</button>
                </div>
              );
            })}
            {activeList.length === 0 && (
              <div className="text-slate-400 text-sm">
                {tab === "open" ? "Nothing open — nice." : "No buyer matches right now."}
              </div>
            )}
          </div>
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
          <h2 className="text-sm font-semibold text-slate-500 mb-2">Done ({done.length})</h2>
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
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => { setModalOpen(false); resetForm(); }} title="Add task" wide>
        <div className="space-y-3">
          <div>
            <label className="field-label">Description</label>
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
            <label className="field-label">Notes</label>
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
    </div>
  );
}

function EditTaskModal({
  task, onClose, dealItems, contactItems, companyItems,
}: {
  task: any;
  onClose: () => void;
  dealItems: { id: string; name: string }[];
  contactItems: { id: string; name: string; sub?: string }[];
  companyItems: { id: string; name: string }[];
}) {
  const update = useMutation(api.tasks.update);
  const removeTask = useMutation(api.tasks.remove);
  const toggleDone = useMutation(api.tasks.toggleDone);

  const [desc, setDesc] = useState("");
  const [notes, setNotes] = useState("");
  const [due, setDue] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState(TASK_PRIORITIES[1]);
  const [dealId, setDealId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [delConfirm, setDelConfirm] = useState(false);

  useEffect(() => {
    if (!task) return;
    setDesc(task.desc ?? "");
    setNotes(task.notes ?? "");
    setDue(task.due ?? "");
    setDueTime(task.dueTime ?? "");
    setPriority(task.priority ?? TASK_PRIORITIES[1]);
    setDealId(task.dealId ?? null);
    setContactId(task.contactId ?? null);
    setAccountId(task.accountId ?? null);
  }, [task]);

  if (!task) return null;

  async function handleSave() {
    if (!desc.trim()) return;
    await update({
      id: task._id,
      desc: desc.trim(),
      // Sent as the raw (possibly empty) string, not `|| undefined` — this is
      // an edit of an existing task, so an empty value here means the user
      // cleared it. Convex mutation args drop keys whose value is literally
      // `undefined` before they ever reach the server, so `|| undefined`
      // would silently leave the old value in place instead of clearing it.
      notes,
      due,
      dueTime,
      priority,
      dealId: (dealId as Id<"deals">) || undefined,
      contactId: (contactId as Id<"contacts">) || undefined,
      accountId: (accountId as Id<"accounts">) || undefined,
    });
    onClose();
  }

  return (
    <Modal open={!!task} onClose={onClose} title="Edit task" wide>
      <div className="space-y-3">
        <div>
          <label className="field-label">Description</label>
          <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add notes..." />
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
            <EntityCombobox items={dealItems} value={dealId} onSelect={setDealId} allowCreate={false} placeholder="Search properties..." createLabel="Property" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between">
              <label className="field-label">Related contact</label>
              {contactId && (
                <Link href={`/contacts/${contactId}`} className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                  View contact &rarr;
                </Link>
              )}
            </div>
            <EntityCombobox items={contactItems} value={contactId} onSelect={setContactId} allowCreate={false} placeholder="Search contacts..." createLabel="Contact" />
          </div>
          <div>
            <label className="field-label">Related account</label>
            <EntityCombobox items={companyItems} value={accountId} onSelect={setAccountId} allowCreate={false} placeholder="Search accounts..." createLabel="Account" />
          </div>
        </div>

        {contactId && (
          <div className="panel p-3 flex items-center justify-between" style={{ background: "var(--panel-2)" }}>
            <div className="text-xs" style={{ color: "var(--text-dim)" }}>
              Done with this task? Log what happened and line up the next one.
            </div>
            <Link href={`/contacts/${contactId}`} className="btn-secondary whitespace-nowrap">
              Log it on the contact &rarr;
            </Link>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!task.done} onChange={() => toggleDone({ id: task._id })} />
            Done
          </label>
          <div className="flex gap-2">
            <button className="btn-secondary" style={{ color: "#C0392B" }} onClick={() => setDelConfirm(true)}>Delete</button>
            <button className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>Save</button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={delConfirm}
        title="Delete task"
        message={`Delete "${task.desc}"? This can't be undone.`}
        onConfirm={async () => { await removeTask({ id: task._id }); setDelConfirm(false); onClose(); }}
        onCancel={() => setDelConfirm(false)}
      />

    </Modal>
  );
}
