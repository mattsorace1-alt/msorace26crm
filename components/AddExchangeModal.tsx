"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Modal from "@/components/Modal";
import EntityCombobox from "@/components/EntityCombobox";
import QuickContactForm from "@/components/QuickContactForm";
import { EXCHANGE_STATUSES } from "@/lib/constants";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import { addDaysPreview, ltvRangeText } from "@/lib/exchangeMath";

export type AddExchangeInitial = {
  clientContactId?: string;
  debtAmount?: number;
  estValueMin?: number;
  estValueMax?: number;
  relinquishedProperty?: string;
  relinquishedPrice?: number;
  relinquishedCloseDate?: string;
  deadline45?: string;
  status?: string;
  notes?: string;
};

// Shared by the Active 1031 Exchanges page's "+ Add exchange" AND by
// converting an Upcoming 1031 Exchange into an Active one — the same
// review form either way, just pre-filled with whatever's already known
// in the convert case, so nothing carries over missing or silently
// outdated (the broker sees and can correct every field before it's
// saved, instead of a blind background copy).
//
// No `open` prop on purpose — callers mount this conditionally
// (`{adding && <AddExchangeModal .../>}`) rather than always rendering it
// with `open` toggling visibility. That way every field's useState just
// initializes from `initial` directly: a fresh mount per "convert this
// row" click naturally gets fresh state, with no effect needed to re-seed
// an existing instance (which would mean synchronously calling setState
// inside an effect just to copy props into state — an anti-pattern).
export default function AddExchangeModal({
  onClose, contacts, initial, title = "Add 1031 exchange", submitLabel = "Add exchange", onCreated,
}: {
  onClose: () => void;
  contacts: { _id: Id<"contacts">; name: string; companyName?: string }[];
  initial?: AddExchangeInitial;
  title?: string;
  submitLabel?: string;
  onCreated?: (newExchangeId: Id<"exchanges">) => void;
}) {
  const create = useMutation(api.exchanges.create);
  const createContact = useMutation(api.contacts.create);
  const createCompany = useMutation(api.accounts.create);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const [clientContactId, setClientContactId] = useState<string | null>(initial?.clientContactId ?? null);
  const [debtAmount, setDebtAmount] = useState(initial?.debtAmount !== undefined ? String(initial.debtAmount) : "");
  const [estValueMin, setEstValueMin] = useState(initial?.estValueMin !== undefined ? String(initial.estValueMin) : "");
  const [estValueMax, setEstValueMax] = useState(initial?.estValueMax !== undefined ? String(initial.estValueMax) : "");
  const [relinquishedProperty, setRelinquishedProperty] = useState(initial?.relinquishedProperty ?? "");
  const [relinquishedPrice, setRelinquishedPrice] = useState(initial?.relinquishedPrice !== undefined ? String(initial.relinquishedPrice) : "");
  const [relinquishedCloseDate, setRelinquishedCloseDate] = useState(initial?.relinquishedCloseDate ?? "");
  // A prefilled close date (converting from an Upcoming Exchange) should
  // immediately show its derived 45-day deadline, same as typing the close
  // date in by hand would — not sit blank until the user re-triggers the
  // calculation themselves.
  const [deadline45, setDeadline45] = useState(
    initial?.deadline45 ?? (initial?.relinquishedCloseDate ? addDaysPreview(initial.relinquishedCloseDate, 45) ?? "" : "")
  );
  const [status, setStatus] = useState(initial?.status ?? EXCHANGE_STATUSES[0]);
  const [notes, setNotes] = useState(initial?.notes ?? "");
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

  return (
    <Modal open={true} onClose={onClose} title={title} xl>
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
          <button className="btn-secondary" onClick={onClose}>Back</button>
          <button
            className="btn-primary"
            onClick={async () => {
              const newId = await create({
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
              onCreated?.(newId);
              onClose();
            }}
          >
            {submitLabel}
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
