"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Link from "next/link";
import Modal from "@/components/Modal";
import ConfirmDialog from "@/components/ConfirmDialog";
import ResizableTh from "@/components/ResizableTh";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import { InlineText } from "@/components/InlineEdit";
import { useColumnWidths } from "@/lib/useColumnWidths";
import { US_STATES } from "@/lib/constants";
import { useRouter } from "next/navigation";
import { accountMatchesWorkspace } from "@/lib/workspaceMatch";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import MatchReasonTag from "@/components/MatchReasonTag";
import DuplicateBadge from "@/components/DuplicateBadge";
import { useDuplicateAccountIds } from "@/lib/useDuplicateIds";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import WorkspaceMultiSelect from "@/components/WorkspaceMultiSelect";
import BulkPinBar from "@/components/BulkPinBar";
import EmptyState from "@/components/EmptyState";
import { Building } from "lucide-react";

const COMPANIES_COL_DEFAULTS = [20, 208, 143, 182, 286, 117, 130, 156, 104, 150, 91, 1];

export default function CompaniesPage() {
  const router = useRouter();
  const { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef } = useColumnWidths("companies", COMPANIES_COL_DEFAULTS);
  const companies = useQuery(api.accounts.list);
  const deals = useQuery(api.deals.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const duplicateAccountIds = useDuplicateAccountIds();
  const createCompany = useMutation(api.accounts.create);
  const updateCompany = useMutation(api.accounts.update);
  const removeCompany = useMutation(api.accounts.remove);
  const autoPin = useAutoPinOnCreate();
  const setAccountCoords = useMutation(api.accounts.setCoords);

  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [dupConfirm, setDupConfirm] = useState(false);
  const [delCompany, setDelCompany] = useState<{ id: Id<"accounts">; name: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const wsReasonByAccount = new Map<string, string>();
  const filtered = (companies ?? []).filter((c) => {
    if (activeWorkspace) {
      const result = accountMatchesWorkspace(c, activeWorkspace, deals ?? []);
      if (!result.matched) return false;
      wsReasonByAccount.set(c._id, result.reasons[0]);
    }
    return [c.name, c.city, c.state].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase());
  });

  function resetForm() {
    setName(""); setPhone(""); setWebsite(""); setAddress(""); setCity(""); setState("");
    setLat(null); setLng(null); setSummary(""); setNotes("");
  }

  async function doCreate() {
    const id = await createCompany({
      name: name.trim(),
      phone: phone || undefined,
      website: website || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      summary: summary || undefined,
      notes: notes || undefined,
    });
    if (lat != null && lng != null) await setAccountCoords({ id, lat, lng });
    autoPin("account", id);
    setAddOpen(false);
    resetForm();
    router.push(`/companies/${id}`);
  }

  function handleSave() {
    if (!name.trim()) return;
    const dup = (companies ?? []).some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (dup) { setDupConfirm(true); return; }
    doCreate();
  }

  return (
    <div>
      <WorkspaceBanner workspace={activeWorkspace} note="the list below is narrowed to it." />
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Accounts</h1>
          <p className="page-subtitle">Brokerages, ownership groups, funds, and firms.</p>
        </div>
        <button onClick={() => { resetForm(); setAddOpen(true); }} className="btn-primary">
          + Add account
        </button>
      </div>

      <input
        className="input mb-4" style={{ maxWidth: "18rem" }}
        placeholder="Search accounts..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <BulkPinBar kind="account" selectedIds={Array.from(selected)} onDone={() => setSelected(new Set())} />
      <div className="crm-table-wrap scrollable" ref={wrapRef}>
        <table className="crm-table crm-table-fixed" style={tableWidthStyle}>
          <colgroup>
            {colWidths.map((w, i) => <col key={i} style={{ width: `${w}${widthUnit}` }} />)}
          </colgroup>
          <thead>
            <tr>
              <ResizableTh index={-1}>
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && filtered.every((c) => selected.has(c._id))}
                  onChange={() => {
                    if (filtered.every((c) => selected.has(c._id))) setSelected(new Set());
                    else setSelected(new Set(filtered.map((c) => c._id)));
                  }}
                />
              </ResizableTh>
              <ResizableTh index={1} onResizeStart={startResize}>Name</ResizableTh>
              <ResizableTh index={2} onResizeStart={startResize}>Type</ResizableTh>
              <ResizableTh index={3} onResizeStart={startResize}>Contacts</ResizableTh>
              <ResizableTh index={4} onResizeStart={startResize}>Account Summary</ResizableTh>
              <ResizableTh index={5} onResizeStart={startResize}>Last Contacted</ResizableTh>
              <ResizableTh index={6} onResizeStart={startResize}>Phone</ResizableTh>
              <ResizableTh index={7} onResizeStart={startResize}>Website</ResizableTh>
              <ResizableTh index={8} onResizeStart={startResize}>City</ResizableTh>
              <ResizableTh index={9} onResizeStart={startResize}>Workspaces</ResizableTh>
              <ResizableTh index={10} onResizeStart={startResize}>State</ResizableTh>
              <ResizableTh index={-1} className="row-actions"></ResizableTh>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c._id} className="group">
                <td>
                  <input type="checkbox" checked={selected.has(c._id)} onChange={() => toggleSelect(c._id)} />
                </td>
                <td className="font-medium">
                  <Link href={`/companies/${c._id}`} className="hover:underline" style={{ color: "var(--accent-ring)" }}>
                    {c.name}
                  </Link>
                  {duplicateAccountIds.has(c._id) && <DuplicateBadge />}
                  {activeWorkspace && <MatchReasonTag reason={wsReasonByAccount.get(c._id)} />}
                </td>
                <td className="text-slate-500">{c.type || "—"}</td>
                <td className="text-slate-500">{c.contactNames.length ? c.contactNames.join(", ") : "—"}</td>
                <td>
                  <InlineText value={c.summary ?? ""} onCommit={(summary) => updateCompany({ id: c._id, summary })} placeholder="—" />
                </td>
                <td className="text-slate-500">{c.lastContacted ? new Date(c.lastContacted).toLocaleDateString() : "—"}</td>
                <td><InlineText value={c.phone ?? ""} onCommit={(phone) => updateCompany({ id: c._id, phone })} placeholder="—" /></td>
                <td><InlineText value={c.website ?? ""} onCommit={(website) => updateCompany({ id: c._id, website })} placeholder="—" /></td>
                <td><InlineText value={c.city ?? ""} onCommit={(city) => updateCompany({ id: c._id, city })} placeholder="—" /></td>
                <td>
                  <WorkspaceMultiSelect kind="account" recordId={c._id} />
                </td>
                <td><InlineText value={c.state ?? ""} onCommit={(state) => updateCompany({ id: c._id, state })} placeholder="—" /></td>
                <td className="row-actions">
                  <div className="row-actions-float">
                    <Link href={`/companies/${c._id}`} className="btn-text">Edit</Link>
                    <button className="btn-danger-text" onClick={() => setDelCompany({ id: c._id, name: c.name })}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={12}><EmptyState icon={Building} message="No accounts yet." /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={addOpen} onClose={() => { setAddOpen(false); resetForm(); }} title="Add account" wide>
        <div className="space-y-3 form-fields">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Account name</label>
              <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Surmount Capital Partners" />
            </div>
            <div>
              <label className="field-label">Type <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(set from the Contact side)</span></label>
              <div className="inline-cell-empty text-sm">—</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Phone</label>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Website</label>
              <input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="e.g. surmount.com" />
            </div>
          </div>
          <div>
            <label className="field-label">Address</label>
            <AddressAutocomplete
              value={address}
              onChange={setAddress}
              onFill={(fill) => { setAddress(fill.address); setCity(fill.city); setState(fill.state); setLat(fill.lat); setLng(fill.lng); }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">City</label>
              <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="field-label">State</label>
              <select className="input" value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">— select —</option>
                {US_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Account Summary</label>
              <textarea className="input" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Notes</label>
              <textarea className="input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => { setAddOpen(false); resetForm(); }}>Cancel</button>
            <button className="btn-primary" onClick={handleSave}>Add account</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={dupConfirm}
        title="Account already exists"
        message={`An account named "${name.trim()}" already exists — create another anyway?`}
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={doCreate}
        onCancel={() => setDupConfirm(false)}
      />

      <ConfirmDialog
        open={delCompany !== null}
        title="Delete account"
        message={`Delete ${delCompany?.name}? Linked contacts will be unlinked, and every property/BOV/task referencing it will lose the reference.`}
        onConfirm={async () => { if (delCompany) await removeCompany({ id: delCompany.id }); setDelCompany(null); }}
        onCancel={() => setDelCompany(null)}
      />
    </div>
  );
}
