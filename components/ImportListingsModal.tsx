"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import EntityCombobox from "@/components/EntityCombobox";
import { parseCSV, parseNumber, parseDate } from "@/lib/csvImport";

// Column-mapping based rather than assuming Crexi's exact export headers —
// Crexi has no public API for this (see the Dashboard/chat discussion), so
// a CSV export is the only path in, and its header names aren't documented
// anywhere this app can rely on. Letting the user map whatever headers
// their file actually has means this also works for any other source's
// export, not just Crexi, and doesn't silently break if Crexi renames a
// column later.
const IMPORT_FIELDS: {
  key: string;
  label: string;
  required?: boolean;
  kind?: "number" | "date";
  guess: string[];
}[] = [
  { key: "address", label: "Street Address", required: true, guess: ["address", "street"] },
  { key: "property", label: "Property Description", guess: ["property name", "description"] },
  { key: "tenant", label: "Tenant / Concept", guess: ["tenant", "concept", "brand"] },
  { key: "city", label: "City", guess: ["city"] },
  { key: "state", label: "State", guess: ["state"] },
  { key: "zip", label: "Zip", guess: ["zip", "postal"] },
  { key: "propertyType", label: "Property Type", guess: ["property type", "asset type"] },
  { key: "subtype", label: "Subtype", guess: ["subtype", "sub type", "sub-type"] },
  { key: "yearBuilt", label: "Year Built", kind: "number", guess: ["year built"] },
  { key: "lotSize", label: "Lot Size (ac)", kind: "number", guess: ["lot size", "acreage", "acres"] },
  { key: "buildingSize", label: "Building Size (sf)", kind: "number", guess: ["building size", "square feet", "sq ft", "gla"] },
  { key: "leaseType", label: "Lease Type", guess: ["lease type"] },
  { key: "leaseExpiration", label: "Lease Expiration", kind: "date", guess: ["lease expir"] },
  { key: "price", label: "Purchase Price", kind: "number", guess: ["price", "asking"] },
  { key: "noi", label: "NOI", kind: "number", guess: ["noi"] },
  { key: "listingExpiration", label: "Listing Expiration", kind: "date", guess: ["listing expir"] },
];

function guessMapping(headers: string[]): Record<string, number | null> {
  const lower = headers.map((h) => h.toLowerCase());
  const claimed = new Set<number>();
  const mapping: Record<string, number | null> = {};
  for (const field of IMPORT_FIELDS) {
    let found: number | null = null;
    for (const kw of field.guess) {
      const idx = lower.findIndex((h, i) => !claimed.has(i) && h.includes(kw));
      if (idx !== -1) { found = idx; break; }
    }
    mapping[field.key] = found;
    if (found !== null) claimed.add(found);
  }
  return mapping;
}

export default function ImportListingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const contacts = useQuery(api.contacts.list);
  const bulkImport = useMutation(api.deals.bulkImport);
  const router = useRouter();

  const [contactId, setContactId] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [dataRows, setDataRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [fileError, setFileError] = useState("");
  const [result, setResult] = useState<{ created: number; skipped: string[] } | null>(null);
  const [importing, setImporting] = useState(false);

  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const selectedContact = (contacts ?? []).find((c) => c._id === contactId);
  const accountId = selectedContact?.companyId;

  function reset() {
    setContactId(null); setHeaders([]); setDataRows([]); setMapping({});
    setFileError(""); setResult(null); setImporting(false);
  }
  function close() { reset(); onClose(); }

  function handleFile(file: File) {
    setFileError("");
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCSV(String(reader.result ?? ""));
      if (rows.length < 2) { setFileError("That file has no data rows."); return; }
      const [headerRow, ...rest] = rows;
      setHeaders(headerRow);
      setDataRows(rest);
      setMapping(guessMapping(headerRow));
    };
    reader.onerror = () => setFileError("Couldn't read that file.");
    reader.readAsText(file);
  }

  function buildRow(raw: string[]) {
    const get = (key: string) => {
      const idx = mapping[key];
      return idx == null ? undefined : raw[idx]?.trim() || undefined;
    };
    return {
      address: get("address") ?? "",
      property: get("property"),
      tenant: get("tenant"),
      city: get("city"),
      state: get("state"),
      zip: get("zip"),
      propertyType: get("propertyType"),
      subtype: get("subtype"),
      yearBuilt: parseNumber(get("yearBuilt")),
      lotSize: parseNumber(get("lotSize")),
      buildingSize: parseNumber(get("buildingSize")),
      leaseType: get("leaseType"),
      leaseExpiration: parseDate(get("leaseExpiration")),
      price: parseNumber(get("price")),
      noi: parseNumber(get("noi")),
      listingExpiration: parseDate(get("listingExpiration")),
    };
  }

  const previewRows = dataRows.map(buildRow).filter((r) => r.address);
  const addressMapped = mapping.address != null;

  async function handleImport() {
    if (!contactId || !accountId) return;
    setImporting(true);
    const res = await bulkImport({
      contactId: contactId as Id<"contacts">,
      accountId: accountId as Id<"accounts">,
      rows: previewRows,
    });
    setResult(res);
    setImporting(false);
  }

  return (
    <Modal open={open} onClose={close} title="Import listings from CSV" xl>
      <div className="space-y-4 form-fields">
        {result ? (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "var(--text)" }}>
              Imported <strong>{result.created}</strong> {result.created === 1 ? "listing" : "listings"}.
              {result.skipped.length > 0 && (
                <> Skipped {result.skipped.length} duplicate address{result.skipped.length === 1 ? "" : "es"} already in the CRM.</>
              )}
            </p>
            {result.skipped.length > 0 && (
              <div className="text-xs max-h-32 overflow-y-auto" style={{ color: "var(--text-dim)" }}>
                {result.skipped.map((a, i) => <div key={i}>{a}</div>)}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={close}>Close</button>
              <button className="btn-primary" onClick={() => { close(); router.push("/properties"); }}>
                View properties
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm" style={{ color: "var(--text-dim)" }}>
              Export your active listings from Crexi (or any source) as a CSV, upload it here, map its columns
              to CRM fields, and review before importing. Every imported property requires a Contact and
              Account — pick one below to apply to the whole batch. Rows whose address already exists in the
              CRM are skipped automatically.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Contact (required, applied to every row)</label>
                <EntityCombobox
                  items={contactItems}
                  value={contactId}
                  onSelect={setContactId}
                  placeholder="Search contacts..."
                  createLabel="Contact"
                  allowCreate={false}
                />
              </div>
              <div>
                <label className="field-label">Account (auto-filled from contact)</label>
                <div className="inline-cell-empty text-sm" style={{ padding: "9px 12px", background: "var(--panel-2)", borderRadius: 8 }}>
                  {selectedContact ? (selectedContact.companyName || "That contact has no account") : "Pick a contact first"}
                </div>
              </div>
            </div>

            <div>
              <label className="field-label">CSV file</label>
              <input
                type="file"
                accept=".csv,text/csv"
                className="input"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
              />
              {fileError && <p className="text-sm mt-1.5" style={{ color: "var(--danger-text)" }}>{fileError}</p>}
            </div>

            {headers.length > 0 && (
              <>
                <div>
                  <label className="field-label">Map columns</label>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    {IMPORT_FIELDS.map((field) => (
                      <div key={field.key} className="flex items-center gap-2">
                        <span className="text-sm flex-1" style={{ color: "var(--text)" }}>
                          {field.label}{field.required && " *"}
                        </span>
                        <select
                          className="input !w-auto flex-1"
                          value={mapping[field.key] ?? ""}
                          onChange={(e) =>
                            setMapping((m) => ({ ...m, [field.key]: e.target.value === "" ? null : Number(e.target.value) }))
                          }
                        >
                          <option value="">— skip —</option>
                          {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                  {!addressMapped && (
                    <p className="text-sm mt-1.5" style={{ color: "var(--danger-text)" }}>Street Address must be mapped to import.</p>
                  )}
                </div>

                <div>
                  <label className="field-label">
                    Preview ({previewRows.length} of {dataRows.length} row{dataRows.length === 1 ? "" : "s"} have an address)
                  </label>
                  <div className="crm-table-wrap scrollable" style={{ maxHeight: 260 }}>
                    <table className="crm-table">
                      <thead>
                        <tr>
                          <th>Address</th><th>Tenant</th><th>City</th><th>State</th><th>Price</th><th>NOI</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewRows.slice(0, 50).map((r, i) => (
                          <tr key={i}>
                            <td>{r.address}</td>
                            <td>{r.tenant ?? "—"}</td>
                            <td>{r.city ?? "—"}</td>
                            <td>{r.state ?? "—"}</td>
                            <td>{r.price ?? "—"}</td>
                            <td>{r.noi ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {previewRows.length > 50 && (
                    <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
                      Showing the first 50 of {previewRows.length} rows — all of them will be imported.
                    </p>
                  )}
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button className="btn-secondary" onClick={close}>Cancel</button>
              <button
                className="btn-primary"
                disabled={!contactId || !accountId || !addressMapped || previewRows.length === 0 || importing}
                onClick={handleImport}
              >
                {importing ? "Importing..." : `Import ${previewRows.length || ""} listing${previewRows.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
