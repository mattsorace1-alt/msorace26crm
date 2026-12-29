"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import EntityCombobox from "@/components/EntityCombobox";
import Modal from "@/components/Modal";
import { InlineText, InlineMultiSelect } from "@/components/InlineEdit";
import { US_STATES } from "@/lib/constants";
import {
  dealMatchesWorkspace, contactMatchesWorkspace, accountMatchesWorkspace, taskMatchesWorkspace, WorkspaceRule,
} from "@/lib/workspaceMatch";
import { dealTitle } from "@/lib/dealDisplay";
import { DEFAULT_TENANT_TYPES } from "@/lib/tenantTypes";

// Treats blank, negative, or unparseable input as "no rule" rather than
// risking a stored NaN/negative cap rate that would silently match nothing
// (or everything, depending on comparison direction) without any visible
// error.
function parseCapRate(draft: string): number | undefined {
  const trimmed = draft.trim();
  if (trimmed === "") return undefined;
  const n = Number(trimmed);
  if (Number.isNaN(n) || n < 0) return undefined;
  return n;
}

// Picked for contrast against the sidebar's dark background (they become
// the active-workspace accent color there) and against each other, so two
// workspaces in the list are never easy to confuse.
const PRESET_COLORS = [
  "#2DD4A7", "#F59E0B", "#60A5FA", "#F472B6", "#A78BFA", "#FB7185", "#4ADE80", "#FBBF24",
  "#FB923C", "#22D3EE", "#818CF8", "#E879F9", "#A3E635", "#F87171", "#38BDF8", "#C084FC",
  "#34D399", "#FACC15", "#FDBA74", "#5EEAD4",
];

export default function WorkspacesPage() {
  const workspaces = useQuery(api.workspaces.list);
  const active = useQuery(api.workspaces.getActive);
  const deals = useQuery(api.deals.list);
  const createWorkspace = useMutation(api.workspaces.create);
  const setActive = useMutation(api.workspaces.setActive);
  const removeWorkspace = useMutation(api.workspaces.remove);

  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);
  const [newLinkedDealId, setNewLinkedDealId] = useState<string | null>(null);
  const [delId, setDelId] = useState<Id<"workspaces"> | null>(null);

  const listingItems = (deals ?? [])
    .filter((d) => d.isListing)
    .map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));

  async function handleCreate() {
    if (!newName.trim()) return;
    const id = await createWorkspace({
      name: newName.trim(),
      color: newColor,
      linkedDealId: (newLinkedDealId as Id<"deals"> | null) ?? undefined,
    });
    await setActive({ workspaceId: id });
    setNewName("");
    setNewColor(PRESET_COLORS[0]);
    setNewLinkedDealId(null);
    setNewOpen(false);
  }

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Workspaces</h1>
          <p className="page-subtitle">
            A focused mode for whatever you're digging into — a tenant rollout, a referral network, a specific
            buyer. Activate one from here or the sidebar and Properties, Contacts, Companies, Tasks, and the
            Dashboard map all narrow to match it.
          </p>
        </div>
        <button className="btn-primary whitespace-nowrap" onClick={() => setNewOpen(true)}>
          + New workspace
        </button>
      </div>

      {active && (
        <div className="panel p-3 mb-5 flex items-center justify-between" style={{ background: "var(--panel-2)" }}>
          <div className="flex items-center gap-2 text-sm">
            <span style={{ width: 10, height: 10, borderRadius: 999, background: active.color, display: "inline-block" }} />
            <span>
              <strong>{active.name}</strong> is active everywhere right now.
            </span>
          </div>
          <button className="btn-text text-xs" onClick={() => setActive({ workspaceId: undefined })}>
            Exit workspace
          </button>
        </div>
      )}

      <div className="space-y-3">
        {(workspaces ?? []).map((ws) => (
          <WorkspaceCard
            key={ws._id}
            ws={ws}
            isActive={active?._id === ws._id}
            onActivate={() => setActive({ workspaceId: active?._id === ws._id ? undefined : ws._id })}
            onDelete={() => setDelId(ws._id)}
          />
        ))}
        {workspaces?.length === 0 && (
          <p className="text-sm" style={{ color: "var(--text-dimmer)" }}>
            No workspaces yet — create one for whatever you're currently focused on.
          </p>
        )}
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New workspace">
        <div className="space-y-3">
          <div>
            <label className="field-label">Name</label>
            <input
              className="input" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)}
              placeholder='e.g. "Fast Stop — LA/TX/NM" or "7 Brew — OKC Franchisee"'
            />
          </div>
          <div>
            <label className="field-label">Color</label>
            <div className="flex gap-2 flex-wrap" style={{ maxWidth: 340 }}>
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  style={{
                    width: 28, height: 28, borderRadius: 999, background: c,
                    border: newColor === c ? "2px solid var(--text)" : "2px solid transparent",
                    outline: newColor === c ? "2px solid #fff" : "none",
                    cursor: "pointer",
                  }}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="field-label">
              Listing this workspace is for <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(optional)</span>
            </label>
            <EntityCombobox
              items={listingItems}
              value={newLinkedDealId}
              onSelect={setNewLinkedDealId}
              allowCreate={false}
              placeholder="Search your listings..."
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
              If you are calling on a listing, pick it here — adding a new contact while this workspace is
              active will suggest tying them to that listing&apos;s activity too.
            </p>
          </div>
          <p className="text-xs" style={{ color: "var(--text-dimmer)" }}>
            You can set a match phrase, states, and pin specific records after creating it.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setNewOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={handleCreate} disabled={!newName.trim()}>Create</button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={delId !== null}
        title="Delete workspace"
        message="Delete this workspace? Nothing it's pinned or matched gets deleted — only the workspace itself goes away."
        onConfirm={async () => { if (delId) await removeWorkspace({ id: delId }); setDelId(null); }}
        onCancel={() => setDelId(null)}
      />
    </div>
  );
}

function WorkspaceCard({
  ws, isActive, onActivate, onDelete,
}: {
  ws: any;
  isActive: boolean;
  onActivate: () => void;
  onDelete: () => void;
}) {
  const update = useMutation(api.workspaces.update);
  const togglePin = useMutation(api.workspaces.togglePin);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const deals = useQuery(api.deals.list);
  const buyerNeeds = useQuery(api.buyerNeeds.list);
  const tasks = useQuery(api.tasks.list);
  // Live, Manage-Lists-editable Type/Subtype classification — lets a typed
  // phrase like "QSR" also catch tenants classified that way there, not
  // just the smaller hardcoded brand list in lib/tenantCategories.ts.
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap) ?? DEFAULT_TENANT_TYPES;
  const [expanded, setExpanded] = useState(false);

  // Local draft state for the two free-typed fields, so the preview count
  // below updates on every keystroke instead of only after a field commits
  // (blur) — the whole point is to let you tune the phrase/cap rate and see
  // the effect immediately.
  const [draftPhrase, setDraftPhrase] = useState(ws.tenantMatch ?? "");
  const [draftCapRate, setDraftCapRate] = useState(ws.minCapRate != null ? String(ws.minCapRate) : "");
  useEffect(() => { setDraftPhrase(ws.tenantMatch ?? ""); }, [ws.tenantMatch]);
  useEffect(() => { setDraftCapRate(ws.minCapRate != null ? String(ws.minCapRate) : ""); }, [ws.minCapRate]);

  const draftRule: WorkspaceRule = {
    ...ws,
    tenantMatch: draftPhrase,
    minCapRate: parseCapRate(draftCapRate),
  };
  const previewCounts = {
    properties: (deals ?? []).filter((d) => dealMatchesWorkspace(d, draftRule, tenantTypeMap).matched).length,
    contacts: (contacts ?? []).filter((c) => contactMatchesWorkspace(c, draftRule, deals ?? [], buyerNeeds ?? [], tenantTypeMap).matched).length,
    accounts: (companies ?? []).filter((a) => accountMatchesWorkspace(a, draftRule, deals ?? [], tenantTypeMap).matched).length,
    tasks: (tasks ?? []).filter((t) => taskMatchesWorkspace(t, draftRule, deals ?? [], contacts ?? [], companies ?? [], buyerNeeds ?? [], tenantTypeMap).matched).length,
  };

  const pinnedContacts = (contacts ?? []).filter((c) => (ws.pinnedContactIds as string[]).includes(c._id));
  const pinnedAccounts = (companies ?? []).filter((a) => (ws.pinnedAccountIds as string[]).includes(a._id));
  const pinnedDeals = (deals ?? []).filter((d) => (ws.pinnedDealIds as string[]).includes(d._id));

  const linkedDeal = (deals ?? []).find((d) => d._id === ws.linkedDealId);
  const listingOptions = (deals ?? []).filter((d) => d.isListing && d._id !== ws.linkedDealId);

  const contactItems = (contacts ?? [])
    .filter((c) => !(ws.pinnedContactIds as string[]).includes(c._id))
    .map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const accountItems = (companies ?? [])
    .filter((a) => !(ws.pinnedAccountIds as string[]).includes(a._id))
    .map((a) => ({ id: a._id, name: a.name }));
  const dealItems = (deals ?? [])
    .filter((d) => !(ws.pinnedDealIds as string[]).includes(d._id))
    .map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));

  return (
    <div className="panel p-4" style={{ borderLeft: `4px solid ${ws.color}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 flex items-center gap-4">
          <InlineText value={ws.name} onCommit={(name) => update({ id: ws._id, name })} className="font-semibold" />
          {linkedDeal && (
            <span className="text-xs truncate" style={{ color: "var(--text-dimmer)" }}>
              for {dealTitle(linkedDeal)} - {linkedDeal.address || ""}
            </span>
          )}
          {ws.tenantMatch && (
            <span className="text-xs truncate" style={{ color: "var(--text-dimmer)" }}>
              matches &ldquo;{ws.tenantMatch}&rdquo;
            </span>
          )}
          {ws.minCapRate != null && (
            <span className="text-xs whitespace-nowrap" style={{ color: "var(--text-dimmer)" }}>
              {ws.minCapRate}%+ cap rate
            </span>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            className={isActive ? "btn-primary text-xs" : "btn-secondary text-xs"}
            onClick={onActivate}
          >
            {isActive ? "Active ✓" : "Activate"}
          </button>
          <button className="btn-secondary text-xs" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Collapse" : "Details"}
          </button>
          <button className="btn-secondary text-xs" style={{ color: "var(--danger-text)" }} onClick={onDelete}>Delete</button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 space-y-4" style={{ borderTop: "1px solid var(--border-soft)" }}>
          <div>
            <label className="field-label">Match phrase</label>
            <input
              className="input w-full"
              value={draftPhrase}
              onChange={(e) => setDraftPhrase(e.target.value)}
              onBlur={() => { if (draftPhrase !== (ws.tenantMatch ?? "")) update({ id: ws._id, tenantMatch: draftPhrase }); }}
              placeholder='e.g. "high cap rate dollar general north dakota"'
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
              Type anything — state names, a tenant, a buyer's criteria. Each distinct idea in the phrase is
              matched independently (OR, not AND): a recognized state name pulls in anything located there,
              and the rest is searched across tenant names, buyer-need descriptions, and task/account notes.
            </p>
          </div>

          <div>
            <label className="field-label">Min cap rate %</label>
            <input
              className="input"
              style={{ width: 120 }}
              type="number"
              step="0.1"
              min="0"
              value={draftCapRate}
              onChange={(e) => setDraftCapRate(e.target.value)}
              onBlur={() => {
                const prev = ws.minCapRate != null ? String(ws.minCapRate) : "";
                if (draftCapRate !== prev) {
                  // null is the real wire value for "clear it" — see
                  // convex/workspaces.ts:update for why plain `undefined`
                  // doesn't work here.
                  update({ id: ws._id, minCapRate: parseCapRate(draftCapRate) ?? null });
                }
              }}
              placeholder="e.g. 7"
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
              A precise alternative to typing "high cap rate" above — matches any property at or above this
              cap rate, regardless of tenant or state. Leave blank to skip this rule.
            </p>
          </div>

          <div>
            <label className="field-label">Listing this workspace is for</label>
            {linkedDeal ? (
              <div className="flex items-center justify-between text-sm bg-white rounded-md px-2 py-1 border" style={{ borderColor: "var(--border)" }}>
                <span className="truncate">{dealTitle(linkedDeal)} - {linkedDeal.address || ""}</span>
                <button className="btn-danger-text text-xs shrink-0 ml-2" onClick={() => update({ id: ws._id, linkedDealId: null })}>Clear</button>
              </div>
            ) : (
              <select
                className="input"
                value=""
                onChange={(e) => { if (e.target.value) update({ id: ws._id, linkedDealId: e.target.value as Id<"deals"> }); }}
              >
                <option value="">— not tied to a listing —</option>
                {listingOptions.map((d) => <option key={d._id} value={d._id}>{dealTitle(d)} - {d.address || ""}</option>)}
              </select>
            )}
            <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
              Powers the &ldquo;tie to listing&rdquo; suggestion offered when adding a new contact while this
              workspace is active.
            </p>
          </div>

          <div className="text-xs rounded-md px-3 py-2" style={{ background: "var(--panel-2)", color: "var(--text-dim)" }}>
            Right now this rule would match{" "}
            <strong>{previewCounts.properties}</strong> {previewCounts.properties === 1 ? "property" : "properties"},{" "}
            <strong>{previewCounts.contacts}</strong> {previewCounts.contacts === 1 ? "contact" : "contacts"},{" "}
            <strong>{previewCounts.accounts}</strong> {previewCounts.accounts === 1 ? "account" : "accounts"}, and{" "}
            <strong>{previewCounts.tasks}</strong> {previewCounts.tasks === 1 ? "task" : "tasks"}
            {" "}(plus anything pinned below).
          </div>

          <div>
            <label className="field-label">Color</label>
            <div className="flex gap-2 flex-wrap" style={{ maxWidth: 340 }}>
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => update({ id: ws._id, color: c })}
                  style={{
                    width: 24, height: 24, borderRadius: 999, background: c,
                    border: ws.color === c ? "2px solid var(--text)" : "2px solid transparent",
                    outline: ws.color === c ? "2px solid #fff" : "none",
                    cursor: "pointer",
                  }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="field-label">States this workspace matches</label>
            <InlineMultiSelect
              values={ws.states ?? []}
              options={US_STATES}
              onCommit={(states) => update({ id: ws._id, states })}
              renderLabel="No states — matches by tenant and pins only"
            />
          </div>

          <div className="grid grid-cols-3 gap-4">
            <PinSection
              label="Pinned contacts"
              items={pinnedContacts.map((c) => ({ id: c._id, label: c.name }))}
              onRemove={(id) => togglePin({ id: ws._id, kind: "contact", recordId: id })}
              addItems={contactItems}
              onAdd={(id) => togglePin({ id: ws._id, kind: "contact", recordId: id })}
              addPlaceholder="Pin a contact..."
            />
            <PinSection
              label="Pinned accounts"
              items={pinnedAccounts.map((a) => ({ id: a._id, label: a.name }))}
              onRemove={(id) => togglePin({ id: ws._id, kind: "account", recordId: id })}
              addItems={accountItems}
              onAdd={(id) => togglePin({ id: ws._id, kind: "account", recordId: id })}
              addPlaceholder="Pin an account..."
            />
            <PinSection
              label="Pinned properties"
              items={pinnedDeals.map((d) => ({ id: d._id, label: `${dealTitle(d)} - ${d.address || ""}` }))}
              onRemove={(id) => togglePin({ id: ws._id, kind: "deal", recordId: id })}
              addItems={dealItems}
              onAdd={(id) => togglePin({ id: ws._id, kind: "deal", recordId: id })}
              addPlaceholder="Pin a property..."
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PinSection({
  label, items, onRemove, addItems, onAdd, addPlaceholder,
}: {
  label: string;
  items: { id: string; label: string }[];
  onRemove: (id: string) => void;
  addItems: { id: string; name: string; sub?: string }[];
  onAdd: (id: string) => void;
  addPlaceholder: string;
}) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <div className="space-y-1 mb-2">
        {items.map((i) => (
          <div key={i.id} className="flex items-center justify-between text-sm bg-white rounded-md px-2 py-1 border" style={{ borderColor: "var(--border)" }}>
            <span className="truncate">{i.label}</span>
            <button className="btn-danger-text text-xs shrink-0 ml-2" onClick={() => onRemove(i.id)}>Remove</button>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs" style={{ color: "var(--text-dimmer)" }}>None pinned.</p>}
      </div>
      {/* Keyed by the pinned count so picking one remounts the combobox —
          otherwise its internal text input keeps showing the just-picked
          name instead of clearing for the next pin. */}
      <EntityCombobox key={items.length} items={addItems} value={null} onSelect={onAdd} allowCreate={false} placeholder={addPlaceholder} />
    </div>
  );
}
