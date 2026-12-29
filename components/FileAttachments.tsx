"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRef, useState } from "react";

export default function FileAttachments({
  dealId,
  contactId,
}: {
  dealId?: Id<"deals">;
  contactId?: Id<"contacts">;
}) {
  const files = useQuery(
    dealId ? api.files.listForDeal : api.files.listForContact,
    dealId ? { dealId } : contactId ? { contactId } : "skip"
  );
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const saveFile = useMutation(api.files.saveFile);
  const removeFile = useMutation(api.files.remove);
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
      await saveFile({ storageId, name: file.name, dealId, contactId });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <div className="space-y-1 mb-2">
        {(files ?? []).length === 0 && <div className="text-sm text-slate-400">No files attached yet.</div>}
        {(files ?? []).map((f) => (
          <div key={f._id} className="flex justify-between items-center bg-slate-50 border border-slate-100 rounded px-3 py-1.5 text-sm">
            {f.url ? (
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline truncate">
                {f.name}
              </a>
            ) : (
              <span className="truncate">{f.name}</span>
            )}
            <button onClick={() => removeFile({ id: f._id })} className="text-red-500 text-xs ml-2 shrink-0">
              Remove
            </button>
          </div>
        ))}
      </div>
      <input ref={inputRef} type="file" onChange={handleFileChange} disabled={uploading} className="text-sm" />
      {uploading && <div className="text-xs text-slate-400 mt-1">Uploading...</div>}
    </div>
  );
}
