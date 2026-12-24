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
import FilterMultiSelect from "@/components/FilterMultiSelect";
import { InlineDate, InlineSelect, InlineText } from "@/components/InlineEdit";
import { PE_STATUSES } from "@/lib/constants";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import EmptyState from "@/components/EmptyState";
import { Landmark } from "lucide-react";

const PE_COL_DEFAULTS = [182, 182, 182, 156, 130, 143, 143, 234, 1];

export default function PeFirmsPage() {
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("pe-firms", PE_COL_DEFAULTS);
  const firms = useQuery(api.peFirms.list);
  const contacts = useQuery(api.contacts.list);
  const update = useMutation(api.peFirms.update);
  const remove = useMutation(api.peFirms.remove);
  const [addOpen, setAddOpen] = useState(false);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([]);

  const filtered = (firms ?? []).filter((f) => {
    if (statusFilter.length && !statusFilter.includes(f.status)) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return [f.firmName, f.contact?.name, f.investmentFocus].filter(Boolean).join(" ").toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="page-title">Private Equity Firm Prospecting</h1>
          <p className="page-subtitle">PE firms you&apos;re tracking as capital sources or acquisition targets.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <input
            className="input" style={{ width: "16rem" }}
            placeholder="Search firm, contact, focus..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <FilterMultiSelect label="Status" values={statusFilter} options={PE_STATUSES} onChange={setStatusFilter} />
          <button onClick={() => setAddOpen(true)} className="btn-primary whitespace-nowrap">+ Add PE firm</button>
        </div>
      </div>

      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={0} onResizeStart={startResize}>Firm</ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Contact</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Investment Focus</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Geography</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Fund Size</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Last Contact</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Status</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Notes</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((f) => (
              <tr key={f._id} className="group">
                <td className="font-medium">
                  <InlineText value={f.firmName ?? ""} onCommit={(firmName) => update({ id: f._id, firmName })} placeholder="—" />
                </td>
                <td>
                  {f.contact ? (
                    <button type="button" className="hover:underline" style={{ color: "var(--text-dim)" }} onClick={() => setOpenContactId(f.contact!._id)}>
                      {f.contact.name}
                    </button>
                  ) : "—"}
                </td>
                <td><InlineText value={f.investmentFocus ?? ""} onCommit={(investmentFocus) => update({ id: f._id, investmentFocus })} placeholder="—" /></td>
                <td><InlineText value={f.geography ?? ""} onCommit={(geography) => update({ id: f._id, geography })} placeholder="—" /></td>
                <td><InlineText value={f.fundSize ?? ""} onCommit={(fundSize) => update({ id: f._id, fundSize })} placeholder="—" /></td>
                <td><InlineDate value={f.lastContactDate} onCommit={(lastContactDate) => update({ id: f._id, lastContactDate })} /></td>
                <td>
                  <InlineSelect value={f.status} options={PE_STATUSES} allowCreate={false} onCommit={(status) => update({ id: f._id, status })} />
                </td>
                <td><InlineText value={f.notes ?? ""} onCommit={(notes) => update({ id: f._id, notes })} placeholder="—" /></td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <button className="btn-danger-text" onClick={() => remove({ id: f._id })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={9}><EmptyState icon={Landmark} message="No PE firms tracked yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <AddPeFirmModal open={addOpen} onClose={() => setAddOpen(false)} contacts={contacts ?? []} />
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
    </div>
  );
}

function AddPeFirmModal({ open, onClose, contacts }: { open: boolean; onClose: () => void; contacts: any[] }) {
  const create = useMutation(api.peFirms.create);
  const createContact = useMutation(api.contacts.create);
  const createCompany = useMutation(api.accounts.create);
  const companies = useQuery(api.accounts.list);
  const autoPin = useAutoPinOnCreate();

  const [firmName, setFirmName] = useState("");
  const [contactId, setContactId] = useState<string | null>(null);
  const [investmentFocus, setInvestmentFocus] = useState("");
  const [geography, setGeography] = useState("");
  const [fundSize, setFundSize] = useState("");
  const [lastContactDate, setLastContactDate] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState(PE_STATUSES[0]);
  const [notes, setNotes] = useState("");
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [quickContactName, setQuickContactName] = useState("");
  const [quickCompanyOpen, setQuickCompanyOpen] = useState(false);
  const [quickCompanyName, setQuickCompanyName] = useState("");

  const contactItems = contacts.map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  function close() {
    setFirmName(""); setContactId(null); setInvestmentFocus(""); setGeography(""); setFundSize("");
    setLastContactDate(undefined); setStatus(PE_STATUSES[0]); setNotes("");
    onClose();
  }

  return (
    <Modal open={open} onClose={close} title="Add PE firm">
      <div className="space-y-3">
        <div>
          <label className="field-label">Firm name</label>
          <input className="input" autoFocus value={firmName} onChange={(e) => setFirmName(e.target.value)} placeholder="e.g. Blackstone Real Estate" />
        </div>
        <div>
          <label className="field-label">Contact at firm</label>
          <EntityCombobox
            items={contactItems}
            value={contactId}
            onSelect={setContactId}
            onCreateNew={(query) => { setQuickContactName(query); setQuickContactOpen(true); }}
            placeholder="Search contacts..."
            createLabel="Contact"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Investment focus</label>
            <input className="input" value={investmentFocus} onChange={(e) => setInvestmentFocus(e.target.value)} placeholder="e.g. Industrial, Net Lease" />
          </div>
          <div>
            <label className="field-label">Geography</label>
            <input className="input" value={geography} onChange={(e) => setGeography(e.target.value)} placeholder="e.g. Southeast US" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Fund size</label>
            <input className="input" value={fundSize} onChange={(e) => setFundSize(e.target.value)} placeholder="e.g. $500M fund" />
          </div>
          <div>
            <label className="field-label">Last contact date</label>
            <input type="date" className="input" value={lastContactDate ?? ""} onChange={(e) => setLastContactDate(e.target.value || undefined)} />
          </div>
        </div>
        <div>
          <label className="field-label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            {PE_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={close}>Cancel</button>
          <button
            className="btn-primary"
            onClick={async () => {
              await create({
                firmName: firmName || undefined,
                contactId: (contactId as Id<"contacts">) || undefined,
                investmentFocus: investmentFocus || undefined,
                geography: geography || undefined,
                fundSize: fundSize || undefined,
                lastContactDate,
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
            setContactId(id);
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
