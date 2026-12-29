"use node";

// Generic "what is this document" reader — runs right after any PDF or
// image is uploaded via FileAttachments (deals, contacts, or accounts) and
// writes a short summary back onto the file record. Covers everything that
// doesn't have its own dedicated extractor (BOVs, LOIs, title reports, rent
// rolls, photos, anything else) — PSAs and Leases get their own more
// structured extraction instead (convex/psaExtraction.ts,
// convex/leaseExtraction.ts).
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

const PROMPT = `Read this document and write a short, useful summary (2-4 sentences) for a commercial real estate broker glancing at it in a CRM: what kind of document it is, and the key facts a broker would want at a glance (e.g. for a BOV/LOI: price, cap rate, key terms; for a title report: exceptions or issues; for a rent roll: tenant count and total rent; for anything else: whatever matters most). Respond with ONLY the summary text — no preamble, no markdown, no quotes around it.`;

export const summarizeFile = action({
  args: {
    fileId: v.id("files"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, { fileId, storageId }) => {
    await ctx.runMutation(internal.files.setAiSummary, { fileId, status: "pending", summary: undefined });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.files.setAiSummary, {
        fileId,
        status: "error",
        summary: "ANTHROPIC_API_KEY isn't set up yet in Convex.",
      });
      return;
    }

    try {
      const blob = await ctx.storage.get(storageId);
      if (!blob) throw new Error("Uploaded file not found in storage.");
      const mediaType = blob.type || "application/pdf";
      const bytes = Buffer.from(await blob.arrayBuffer());
      const base64 = bytes.toString("base64");
      const isImage = mediaType.startsWith("image/");
      const block = isImage
        ? { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } }
        : { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } };

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-5",
          max_tokens: 400,
          messages: [{ role: "user", content: [block, { type: "text", text: PROMPT }] }],
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Anthropic API error ${res.status}: ${body.slice(0, 300)}`);
      }

      const data = await res.json();
      const text: string = (data.content ?? []).map((b: { text?: string }) => b.text ?? "").join("").trim();
      await ctx.runMutation(internal.files.setAiSummary, { fileId, status: "done", summary: text || undefined });
    } catch (err) {
      await ctx.runMutation(internal.files.setAiSummary, {
        fileId,
        status: "error",
        summary: err instanceof Error ? err.message.slice(0, 300) : "Unknown error summarizing this file.",
      });
    }
  },
});
