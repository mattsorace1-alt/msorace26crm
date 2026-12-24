"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import AddressAutocomplete from "./AddressAutocomplete";
import ConfirmDialog from "./ConfirmDialog";
import { US_STATES } from "@/lib/constants";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";

// The same full "Add account" form used on the Companies page — used for
// nested "+ New Account" flows so they feel identical to visiting
// Companies and hitting Add, not a stripped-down shortcut.
export default function FullAccountForm({
  initialName = "",
  onBack,
  onCreate,
}: {
  initialName?: string;
  onBack: () => void;
  onCreate: (accountId: string) => void;
}) {
  const createCompany = useMutation(api.accounts.create);
  const setAccountCoords = useMutation(api.accounts.setCoords);
  const autoPin = useAutoPinOnCreate();

  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [dupConfirm, setDupConfirm] = useState(false);

  const isDuplicate = useQuery(api.accounts.checkDuplicateName, name.trim() ? { name: name.trim() } : "skip");

  async function doCreate() {
    const id = await createCompany({
      name: name.trim(),
      phone: phone || undefined,
      website: website || undefined,
      linkedin: linkedin || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      summary: summary || undefined,
      notes: notes || undefined,
    });
    if (lat != null && lng != null) await setAccountCoords({ id, lat, lng });
    autoPin("account", id);
    onCreate(id);
  }

  function handleSave() {
    if (!name.trim()) return;
    if (isDuplicate && !dupConfirm) { setDupConfirm(true); return; }
    setDupConfirm(false);
    doCreate();
  }

  return (
    <div className="space-y-2 form-fields">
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
        <label className="field-label">Company LinkedIn</label>
        <input className="input" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="e.g. linkedin.com/company/surmount-capital" />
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
          <textarea className="input" rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button className="btn-secondary" onClick={onBack}>Back</button>
        <button className="btn-primary" onClick={handleSave}>Add account</button>
      </div>

      <ConfirmDialog
        open={dupConfirm}
        title="Account already exists"
        message={`An account named "${name.trim()}" already exists — create another anyway?`}
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={doCreate}
        onCancel={() => setDupConfirm(false)}
      />
    </div>
  );
}
