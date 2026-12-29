"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Modal from "@/components/Modal";
import type { ListName } from "@/lib/useMasterList";
import EmptyState from "@/components/EmptyState";
import { ListChecks } from "lucide-react";
import { InlineSelect } from "@/components/InlineEdit";

const TABS: Array<{ key: ListName; label: string }> = [
  { key: "tags", label: "Contact Groups" },
  { key: "tenants", label: "Tenants" },
  { key: "propertyTypes", label: "Property Types" },
  { key: "subtypes", label: "Subtypes" },
];

export default function ManageListsPage() {
  const [tab, setTab] = useState<ListName>("tags");
  const lists = useQuery(api.lists.getMasterLists);
  const addValue = useMutation(api.lists.addListValue);
  const deleteValue = useMutation(api.lists.deleteListValue);
  const renameValue = useMutation(api.lists.renameListValue);
  // Per-tenant Type/Subtype assignment (Tenants tab only) — lets a new
  // tenant get bucketed the moment it's added, without a code change. See
  // lib/tenantTypes.ts for how this map feeds Type/Subtype filtering
  // elsewhere in the app.
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap);
  const setTenantType = useMutation(api.tenantTypeAssignments.setTenantType);

  const [newValue, setNewValue] = useState("");
  const [addError, setAddError] = useState("");
  // After adding a brand-new tenant, offer to set its Type/Subtype right
  // away — optional, not required, so Skip leaves it unclassified exactly
  // like it would've been before this existed.
  const [newTenantPrompt, setNewTenantPrompt] = useState<string | null>(null);
  const [promptType, setPromptType] = useState("");
  const [promptSubtype, setPromptSubtype] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const impact = useQuery(api.lists.listValueImpact, pendingDelete ? { name: tab, value: pendingDelete } : "skip");
  const [editingValue, setEditingValue] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const editImpact = useQuery(api.lists.listValueImpact, editingValue ? { name: tab, value: editingValue } : "skip");

  const values = lists?.[tab] ?? [];
  // Surfaced as a banner on the Tenants tab so the gap isn't something you
  // have to remember to check for — mirrors the sidebar badge computed the
  // same way in components/Sidebar.tsx.
  const unclassifiedTenantCount =
    tab === "tenants" ? values.filter((v) => !tenantTypeMap?.[v.toLowerCase()]?.type).length : 0;
  // Narrows the list below live as you type in the Add box — lets you
  // see at a glance whether the value you're about to add is already
  // there, before you ever hit Add.
  const filteredValues = newValue.trim()
    ? values.filter((v) => v.toLowerCase().includes(newValue.trim().toLowerCase()))
    : values;

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Manage Lists</h1>
        <p className="page-subtitle">
          {tab === "tenants"
            ? "Editable master lists used across dropdowns — deleting clears the value off every record using it. Click a tenant's Type or Subtype to set what it should imply when Type/Subtype filters run elsewhere in the app."
            : "Editable master lists used across dropdowns — deleting clears the value off every record using it."}
        </p>
      </div>

      <div className="flex gap-1.5 mb-5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => { setTab(t.key); setNewValue(""); setAddError(""); }}
            className="pill"
            style={{
              background: tab === t.key ? "var(--accent)" : "var(--panel-2)",
              color: tab === t.key ? "#fff" : "var(--text-dim)",
              border: "1px solid var(--border)",
              cursor: "pointer",
              padding: "6px 14px",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "tenants" && unclassifiedTenantCount > 0 && (
        <div
          className="mb-5 text-sm px-3 py-2 rounded"
          style={{ background: "var(--panel-2)", border: "1px solid var(--border)", color: "var(--text-dim)" }}
        >
          {unclassifiedTenantCount} tenant{unclassifiedTenantCount === 1 ? "" : "s"} need{unclassifiedTenantCount === 1 ? "s" : ""} a Type/Subtype — click a blank Type or Subtype cell below to set one.
        </div>
      )}

      <div className="mb-5 max-w-md">
        <div className="flex gap-2">
          <input
            className="input"
            placeholder={`Add a new ${TABS.find((t) => t.key === tab)?.label.toLowerCase().replace(/s$/, "")}...`}
            value={newValue}
            onChange={(e) => { setNewValue(e.target.value); setAddError(""); }}
          />
          <button
            className="btn-primary"
            onClick={async () => {
              const trimmed = newValue.trim();
              if (!trimmed) return;
              if (values.some((v) => v.toLowerCase() === trimmed.toLowerCase())) {
                setAddError(`"${trimmed}" is already in this list.`);
                return;
              }
              setAddError("");
              await addValue({ name: tab, value: trimmed });
              setNewValue("");
              if (tab === "tenants") {
                setPromptType("");
                setPromptSubtype("");
                setNewTenantPrompt(trimmed);
              }
            }}
          >
            Add
          </button>
        </div>
        {addError && <p className="text-sm mt-1.5" style={{ color: "var(--danger-text)" }}>{addError}</p>}
      </div>

      <div className="crm-table-wrap">
        <table className="crm-table">
          <thead>
            {tab === "tenants" ? (
              <tr><th>Tenant</th><th style={{ width: 160 }}>Type</th><th style={{ width: 180 }}>Subtype</th><th></th></tr>
            ) : (
              <tr><th>Value</th><th></th></tr>
            )}
          </thead>
          <tbody>
            {filteredValues.map((v) => (
              <tr key={v} className="group">
                <td>{v}</td>
                {tab === "tenants" && (
                  <>
                    <td>
                      <InlineSelect
                        value={tenantTypeMap?.[v.toLowerCase()]?.type ?? ""}
                        options={lists?.propertyTypes ?? []}
                        createLabel="type"
                        placeholder="—"
                        onCommit={(type) =>
                          setTenantType({ tenant: v, type, subtype: tenantTypeMap?.[v.toLowerCase()]?.subtype ?? "" })
                        }
                      />
                    </td>
                    <td>
                      <InlineSelect
                        value={tenantTypeMap?.[v.toLowerCase()]?.subtype ?? ""}
                        options={lists?.subtypes ?? []}
                        createLabel="subtype"
                        placeholder="—"
                        onCommit={(subtype) =>
                          setTenantType({ tenant: v, type: tenantTypeMap?.[v.toLowerCase()]?.type ?? "", subtype })
                        }
                      />
                    </td>
                  </>
                )}
                <td className="text-right whitespace-nowrap">
                  <button
                    className="btn-text opacity-0 group-hover:opacity-100 transition-opacity mr-3"
                    onClick={() => { setEditingValue(v); setEditDraft(v); }}
                  >
                    Edit
                  </button>
                  <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => setPendingDelete(v)}>Delete</button>
                </td>
              </tr>
            ))}
            {filteredValues.length === 0 && (
              <tr><td colSpan={tab === "tenants" ? 4 : 2}><EmptyState icon={ListChecks} message={values.length === 0 ? "No values yet." : "No matching values."} /></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete list value"
        message={
          impact === undefined
            ? "Checking usage..."
            : impact > 0
            ? `"${pendingDelete}" is used on ${impact} record${impact === 1 ? "" : "s"} — deleting it will clear it from all of them. Continue?`
            : `Delete "${pendingDelete}"? It isn't used on any records.`
        }
        onConfirm={async () => {
          if (!pendingDelete) return;
          await deleteValue({ name: tab, value: pendingDelete });
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />

      <Modal open={editingValue !== null} onClose={() => setEditingValue(null)} title="Edit list value">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editingValue || !editDraft.trim() || editDraft.trim() === editingValue) return;
            await renameValue({ name: tab, oldValue: editingValue, newValue: editDraft.trim() });
            setEditingValue(null);
          }}
        >
          <div>
            <label className="field-label">Value</label>
            <input className="input" autoFocus value={editDraft} onChange={(e) => setEditDraft(e.target.value)} />
          </div>
          <p className="text-sm" style={{ color: "var(--text-dim)" }}>
            {editImpact === undefined
              ? "Checking usage..."
              : editImpact > 0
              ? `Used on ${editImpact} record${editImpact === 1 ? "" : "s"} — renaming updates all of them.`
              : "Not used on any records yet."}
            {editDraft.trim() && editDraft.trim() !== editingValue && values.includes(editDraft.trim()) && (
              <span style={{ color: "var(--danger-text)" }}> &quot;{editDraft.trim()}&quot; already exists — saving will merge the two.</span>
            )}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEditingValue(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={!editDraft.trim() || editDraft.trim() === editingValue}>
              Save
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={newTenantPrompt !== null} onClose={() => setNewTenantPrompt(null)} title={`Set Type & Subtype for "${newTenantPrompt}"`}>
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "var(--text-dim)" }}>
            Optional — this is what Type/Subtype filters elsewhere in the app will imply for this tenant when a record doesn&apos;t set its own. Skip it and set it later if you&apos;re not sure yet.
          </p>
          <div>
            <label className="field-label">Type</label>
            <InlineSelect value={promptType} options={lists?.propertyTypes ?? []} onCommit={setPromptType} createLabel="type" placeholder="—" />
          </div>
          <div>
            <label className="field-label">Subtype</label>
            <InlineSelect value={promptSubtype} options={lists?.subtypes ?? []} onCommit={setPromptSubtype} createLabel="subtype" placeholder="—" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setNewTenantPrompt(null)}>Skip for now</button>
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                if (!newTenantPrompt) return;
                await setTenantType({ tenant: newTenantPrompt, type: promptType, subtype: promptSubtype });
                setNewTenantPrompt(null);
              }}
            >
              Save
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
