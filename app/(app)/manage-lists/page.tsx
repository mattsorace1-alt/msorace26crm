"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import type { ListName } from "@/lib/useMasterList";
import EmptyState from "@/components/EmptyState";
import { ListChecks } from "lucide-react";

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

  const [newValue, setNewValue] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const impact = useQuery(api.lists.listValueImpact, pendingDelete ? { name: tab, value: pendingDelete } : "skip");

  const values = lists?.[tab] ?? [];

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Manage Lists</h1>
        <p className="page-subtitle">Editable master lists used across dropdowns — deleting clears the value off every record using it.</p>
      </div>

      <div className="flex gap-1.5 mb-5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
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

      <div className="flex gap-2 mb-5 max-w-md">
        <input className="input" placeholder={`Add a new ${TABS.find((t) => t.key === tab)?.label.toLowerCase().replace(/s$/, "")}...`} value={newValue} onChange={(e) => setNewValue(e.target.value)} />
        <button
          className="btn-primary"
          onClick={async () => {
            if (!newValue.trim()) return;
            await addValue({ name: tab, value: newValue.trim() });
            setNewValue("");
          }}
        >
          Add
        </button>
      </div>

      <div className="crm-table-wrap">
        <table className="crm-table">
          <thead>
            <tr><th>Value</th><th></th></tr>
          </thead>
          <tbody>
            {values.map((v) => (
              <tr key={v} className="group">
                <td>{v}</td>
                <td className="text-right">
                  <button className="btn-danger-text opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => setPendingDelete(v)}>Delete</button>
                </td>
              </tr>
            ))}
            {values.length === 0 && (
              <tr><td colSpan={2}><EmptyState icon={ListChecks} message="No values yet." /></td></tr>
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
    </div>
  );
}
