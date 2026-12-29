"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useEffect, useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import DatePresets from "@/components/DatePresets";
import EntityCombobox from "@/components/EntityCombobox";
import FullContactForm from "@/components/FullContactForm";
import FullAccountForm from "@/components/FullAccountForm";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import { TASK_PRIORITIES } from "@/lib/constants";

export default function EditTaskModal({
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
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");
  // Set after a nested "+ New Account" started from inside the quick
  // contact form finishes, so FullContactForm can pick it up and select it
  // automatically instead of leaving its own Account field empty.
  const [pendingAccountId, setPendingAccountId] = useState<string | null>(null);

  // FullContactForm only ever reads `_id`/`name` off each entry — adapting
  // the already-fetched companyItems list here means every EditTaskModal
  // caller doesn't also have to thread the raw accounts query through.
  const companiesForForm = companyItems.map((c) => ({ _id: c.id, name: c.name }));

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
    setQuickContactOpen(false);
    setQuickCompanyOpen(false);
    setPendingAccountId(null);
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
          <label className="field-label">Subject</label>
          <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="field-label">Description</label>
          <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add description..." />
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
                <Link href={`/contacts/${contactId}`} className="text-xs font-semibold" style={{ color: "var(--accent-ring)" }}>
                  View contact &rarr;
                </Link>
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
          <label className="field-label">Workspace</label>
          <WorkspaceMultiSelect kind="task" recordId={task._id} />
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
            <button className="btn-secondary" style={{ color: "var(--danger-text)" }} onClick={() => setDelConfirm(true)}>Delete</button>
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
    </Modal>
  );
}
