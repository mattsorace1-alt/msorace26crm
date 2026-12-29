"use node";

// Reads an uploaded Lease PDF and pulls out Lease Expiration, Base Rent,
// the escalation schedule, and renewal options. Same shape as
// convex/psaExtraction.ts — see that file for the fuller explanation of
// why this runs as a Node-runtime action.
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

const PROMPT = `You are reading a commercial real estate Lease agreement PDF.

Find:
1. The Lease Expiration date — the end of the current lease term (YYYY-MM-DD).
2. The current annual Base Rent, as a plain number with no $ or commas. If rent is stated monthly, multiply by 12. If rent is tiered or has percentage rent, use the current/starting base rent.
3. The rent escalation schedule, in one short sentence (e.g. "3% annual increases" or "10% every 5 years" or "Flat, no escalations").
4. Renewal/extension options, in one short sentence (e.g. "Two 5-year options at fair market value" or "None").

Respond with ONLY a single JSON object, no markdown fences, no prose outside the JSON:
{"leaseExpiration": "YYYY-MM-DD" or null, "baseRent": number or null, "escalations": "string" or null, "renewalOptions": "string" or null, "notes": "one short sentence on anything uncertain or worth flagging, or why a field is null"}`;

export const extractFromLease = action({
  args: {
    dealId: v.id("deals"),
    fileId: v.id("files"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, { dealId, fileId, storageId }) => {
    await ctx.runMutation(internal.deals.setLeaseStatus, {
      dealId,
      status: "pending",
      fileId,
      error: undefined,
      notes: undefined,
    });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.deals.setLeaseStatus, {
        dealId,
        status: "error",
        error: "ANTHROPIC_API_KEY isn't set up yet in Convex.",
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

      await ctx.runMutation(internal.deals.applyLeaseExtraction, {
        dealId,
        leaseExpiration: parsed.leaseExpiration ?? undefined,
        leaseBaseRent: typeof parsed.baseRent === "number" ? parsed.baseRent : undefined,
        leaseEscalations: parsed.escalations ?? undefined,
        leaseRenewalOptions: parsed.renewalOptions ?? undefined,
        notes: typeof parsed.notes === "string" ? parsed.notes : undefined,
      });
    } catch (err) {
      await ctx.runMutation(internal.deals.setLeaseStatus, {
        dealId,
        status: "error",
        error: err instanceof Error ? err.message.slice(0, 300) : "Unknown error reading the lease.",
        notes: undefined,
      });
    }
  },
});
