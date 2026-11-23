"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import AddressAutocomplete from "./AddressAutocomplete";
import EntityCombobox from "./EntityCombobox";
import ConfirmDialog from "./ConfirmDialog";
import { InlineMultiSelect } from "./InlineEdit";
import { ACCOUNT_CONTACT_TYPES, DEFAULT_TAGS, US_STATES } from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";

// The same full "Add contact" form used on the Contacts page — used for
// nested "+ New Contact" flows so they feel identical to visiting
// Contacts and hitting Add, not a stripped-down shortcut (just name +
// account). "+ New Account" from inside here bubbles up to the caller,
// which is expected to show FullAccountForm in its own nested modal —
// same convention QuickContactForm already used.
export default function FullContactForm({
  initialName = "",
  companies,
  pendingAccountId,
  onBack,
  onCreateAccount,
  onCreate,
}: {
  initialName?: string;
  companies: any[];
  // Set (and changed, e.g. by bumping a counter-suffixed id) by the caller
  // after a nested "+ New Account" flow finishes, so the newly created
  // account gets selected here automatically instead of leaving the field
  // empty with no way to reach back into this form's own state.
  pendingAccountId?: string | null;
  onBack: () => void;
  onCreateAccount: (query: string) => void;
  onCreate: (contactId: string) => void;
}) {
  const createContact = useMutation(api.contacts.create);
  const setType = useMutation(api.contacts.setType);
  const setContactCoords = useMutation(api.contacts.setCoords);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const autoPin = useAutoPinOnCreate();

  const [name, setName] = useState(initialName);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [typeDraft, setTypeDraft] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [email2, setEmail2] = useState("");
  const [phone, setPhone] = useState("");
  const [officePhone, setOfficePhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [dupConfirm, setDupConfirm] = useState(false);

  const isDuplicate = useQuery(
    api.contacts.checkDuplicateName,
    name.trim() || email.trim() ? { name: name.trim() || undefined, email: email.trim() || undefined } : "skip"
  );
  const selectedAccount = companies.find((c) => c._id === companyId);
  const companyItems = companies.map((c) => ({ id: c._id, name: c.name }));

  function selectCompany(id: string) {
    setCompanyId(id);
    const acct = companies.find((c) => c._id === id);
    if (acct?.type) setTypeDraft(acct.type);
  }

  useEffect(() => {
    if (pendingAccountId) selectCompany(pendingAccountId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAccountId, companies]);

  function sameAsAccount() {
    if (!selectedAccount) return;
    setAddress(selectedAccount.address ?? "");
    setCity(selectedAccount.city ?? "");
    setState(selectedAccount.state ?? "");
  }

  async function doCreate() {
    const id = await createContact({
      name: name.trim(),
      companyId: companyId as Id<"accounts">,
      tags,
      email: email || undefined,
      email2: email2 || undefined,
      phone: phone || undefined,
      officePhone: officePhone || undefined,
      address: address || undefined,
      city: city || undefined,
      state: state || undefined,
      zip: zip || undefined,
      notes: notes || undefined,
    });
    if (typeDraft) await setType({ id, type: typeDraft });
    if (lat != null && lng != null) await setContactCoords({ id, lat, lng });
    autoPin("contact", id);
    onCreate(id);
  }

  async function handleSave() {
    if (!name.trim()) { setError("Name is required."); return; }
    if (!companyId) { setError("Pick an account for this contact first."); return; }
    setError("");
    if (isDuplicate && !dupConfirm) { setDupConfirm(true); return; }
    setDupConfirm(false);
    await doCreate();
  }

  return (
    <div className="space-y-2 form-fields">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label">Name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div>
          <label className="field-label">Account (required)</label>
          <EntityCombobox
            items={companyItems}
            value={companyId}
            onSelect={selectCompany}
            onCreateNew={onCreateAccount}
            placeholder="Search accounts..."
            createLabel="Account"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label">Type <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(shared with account)</span></label>
          <select className="input" value={typeDraft} onChange={(e) => setTypeDraft(e.target.value)}>
            <option value="">— none —</option>
            {ACCOUNT_CONTACT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label">Contact Group <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(select any)</span></label>
          <InlineMultiSelect values={tags} options={tagOptions} onCommit={setTags} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label">Email</label>
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="field-label">Email 2</label>
          <input className="input" value={email2} onChange={(e) => setEmail2(e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label">Mobile Phone</label>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="field-label">Office Phone</label>
          <input className="input" value={officePhone} onChange={(e) => setOfficePhone(e.target.value)} />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label className="field-label">Address</label>
          <button
            type="button"
            className="btn-text text-xs whitespace-nowrap"
            disabled={!selectedAccount}
            style={!selectedAccount ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
            onClick={sameAsAccount}
          >
            Same as account
          </button>
        </div>
        <AddressAutocomplete
          value={address}
          onChange={setAddress}
          onFill={(fill) => { setAddress(fill.address); setCity(fill.city); setState(fill.state); setZip(fill.zip); setLat(fill.lat); setLng(fill.lng); }}
        />
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: "2fr 1fr" }}>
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
      <div>
        <label className="field-label">Contact Summary</label>
        <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {error && <p className="text-sm" style={{ color: "#C0392B" }}>{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button className="btn-secondary" onClick={onBack}>Back</button>
        <button className="btn-primary" onClick={handleSave}>Add contact</button>
      </div>

      <ConfirmDialog
        open={dupConfirm}
        title="Contact already exists"
        message="A contact with this name or email already exists — create another anyway?"
        confirmLabel="Create anyway"
        danger={false}
        onConfirm={doCreate}
        onCancel={() => setDupConfirm(false)}
      />
    </div>
  );
}
