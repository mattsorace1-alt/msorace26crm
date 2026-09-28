"use client";

import { useState } from "react";
import EntityCombobox from "./EntityCombobox";

export default function QuickContactForm({
  initialName, companies, onCancel, onCreate, onCreateAccount,
}: {
  initialName: string;
  companies: { id: string; name: string }[];
  onCancel: () => void;
  onCreate: (name: string, companyId: string) => void;
  onCreateAccount: (query: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [companyId, setCompanyId] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div>
        <label className="field-label">Name</label>
        <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="field-label">Account (required)</label>
        <EntityCombobox
          items={companies}
          value={companyId}
          onSelect={setCompanyId}
          onCreateNew={onCreateAccount}
          placeholder="Search accounts..."
          createLabel="Account"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button className="btn-secondary" onClick={onCancel}>Back</button>
        <button className="btn-primary" onClick={() => { if (name.trim() && companyId) onCreate(name.trim(), companyId); }}>
          Create
        </button>
      </div>
    </div>
  );
}
