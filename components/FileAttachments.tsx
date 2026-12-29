"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRef, useState } from "react";

export default function FileAttachments({
  dealId,
  contactId,
  accountId,
}: {
  dealId?: Id<"deals">;
  contactId?: Id<"contacts">;
  accountId?: Id<"accounts">;
}) {
  const query = dealId ? api.files.listForDeal : contactId ? api.files.listForContact : api.files.listForAccount;
  const files = useQuery(
    query,
    dealId ? { dealId } : contactId ? { contactId } : accountId ? { accountId } : "skip"
  );
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const removeFile = useMutation(api.files.remove);
  const summarizeFile = useAction(api.fileSummary.summarizeFile);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploadUrl = await generateUploadUrl();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const { storageId } = await res.json();
      const fileId = await saveFile({ storageId, name: file.name, dealId, contactId, accountId });
      void summarizeFile({ fileId, storageId });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <div className="space-y-1 mb-2">
        {(files ?? []).length === 0 && <div className="text-sm" style={{ color: "var(--text-dimmer)" }}>No files attached yet.</div>}
        {(files ?? []).map((f) => (
          <div key={f._id} className="rounded px-3 py-1.5 text-sm border" style={{ background: "var(--panel-2)", borderColor: "var(--border)" }}>
            <div className="flex justify-between items-center">
              {f.url ? (
                <a href={f.url} target="_blank" rel="noopener noreferrer" className="hover:underline truncate" style={{ color: "var(--accent-ring)" }}>
                  {f.name}
                </a>
              ) : (
                <span className="truncate">{f.name}</span>
              )}
              <button onClick={() => removeFile({ id: f._id })} className="btn-danger-text text-xs ml-2 shrink-0">
                Remove
              </button>
            </div>
            {f.aiSummaryStatus === "pending" && (
              <div className="text-xs mt-0.5" style={{ color: "var(--text-dimmer)" }}>Reading document…</div>
            )}
            {f.aiSummary && (
              <div className="text-xs mt-0.5" style={{ color: f.aiSummaryStatus === "error" ? "var(--danger-text)" : "var(--text-dim)" }}>
                {f.aiSummary}
              </div>
            )}
          </div>
        ))}
      </div>
      <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png" onChange={handleFileChange} disabled={uploading} className="text-sm" />
      {uploading && <div className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>Uploading...</div>}
    </div>
  );
}
