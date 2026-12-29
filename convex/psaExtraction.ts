"use node";

// Reads an uploaded Purchase & Sale Agreement PDF and pulls out the Due
// Diligence expiration date and the Closing date, so a broker never has to
// dig through a contract by hand to find them. Runs as a Convex action
// (Node runtime, needed for Buffer + outbound fetch) triggered right after
// the file finishes uploading — see UploadPsaSection in
// app/(app)/properties/page.tsx.
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

const PROMPT = `You are reading a commercial real estate Purchase & Sale Agreement (PSA) PDF.

Find two dates:
1. The Due Diligence (a.k.a. Inspection Period) expiration date — when the buyer's due diligence period ends.
2. The Closing date — when the sale is scheduled to close.

Contracts often state these as an offset from another date (e.g. "the Due Diligence Period shall expire forty-five (45) days after the Effective Date" or "Closing shall occur thirty (30) days after expiration of the Due Diligence Period"). Find the actual anchor date in the document (Effective Date / mutual execution date, or an already-resolved due diligence date) and compute the real calendar date. If an extension has clearly already been exercised in the document itself, use the extended date. If a date is given as a range or is genuinely ambiguous, pick the later/safer date and say so in "notes".

Respond with ONLY a single JSON object, no markdown fences, no prose outside the JSON:
{"isPsa": boolean, "dueDiligenceExpiration": "YYYY-MM-DD" or null, "closingDate": "YYYY-MM-DD" or null, "notes": "one short sentence on how you got these dates, or why one is null"}

Set "isPsa" to false (and leave both dates null) if this document is not actually a Purchase & Sale Agreement (e.g. it's an OM, a lease, a title report, or something else).`;

export const extractFromPsa = action({
  args: {
    dealId: v.id("deals"),
    fileId: v.id("files"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, { dealId, fileId, storageId }) => {
    await ctx.runMutation(internal.deals.setPsaStatus, {
      dealId,
      status: "pending",
      fileId,
      error: undefined,
      notes: undefined,
    });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.deals.setPsaStatus, {
        dealId,
        status: "error",
        error: "ANTHROPIC_API_KEY isn't set up yet in Convex — ask Matt to finish that step.",
        notes: undefined,
      });
      return;
    }

    try {
      const blob = await ctx.storage.get(storageId);
      if (!blob) throw new Error("Uploaded file not found in storage.");
      const bytes = Buffer.from(await blob.arrayBuffer());
      const base64 = bytes.toString("base64");

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-5",
          max_tokens: 1024,
          messages: [
            {
              role: "user",
              content: [
                { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } },
                { type: "text", text: PROMPT },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Anthropic API error ${res.status}: ${body.slice(0, 300)}`);
      }

      const data = await res.json();
      const text: string = (data.content ?? []).map((b: { text?: string }) => b.text ?? "").join("");
      const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
      const parsed = JSON.parse(cleaned);

      if (!parsed.isPsa) {
        await ctx.runMutation(internal.deals.setPsaStatus, {
          dealId,
          status: "not_a_psa",
          error: undefined,
          notes: typeof parsed.notes === "string" ? parsed.notes : undefined,
        });
        return;
      }

      await ctx.runMutation(internal.deals.applyPsaExtraction, {
        dealId,
        dueDiligenceExpiration: parsed.dueDiligenceExpiration ?? undefined,
        closingDate: parsed.closingDate ?? undefined,
        notes: typeof parsed.notes === "string" ? parsed.notes : undefined,
      });
    } catch (err) {
      await ctx.runMutation(internal.deals.setPsaStatus, {
        dealId,
        status: "error",
        error: err instanceof Error ? err.message.slice(0, 300) : "Unknown error reading the PSA.",
        notes: undefined,
      });
    }
  },
});
