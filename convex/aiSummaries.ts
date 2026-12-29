"use node";

// Keeps each AI Summary (contacts, accounts, deals) current automatically —
// triggered by a scheduler call from the mutation that just changed the
// underlying signal (a new note, a Buyer Need edit, an Account Summary
// edit — see contacts.ts/accounts.ts/deals.ts/buyerNeeds.ts), rather than
// only ever being written by hand on request. The context-gathering
// queries and the final write-back mutations live next to each entity's
// own table (this file is "use node" and can only contain actions).
import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";

async function askClaude(prompt: string): Promise<string | undefined> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return undefined;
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
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) return undefined;
  const data = await res.json();
  const text: string = (data.content ?? []).map((b: { text?: string }) => b.text ?? "").join("").trim();
  return text || undefined;
}

export const refreshContactSummary = internalAction({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }) => {
    const info = await ctx.runQuery(internal.contacts.getAiSummaryContext, { id: contactId });
    if (!info) return;
    const prompt = `Write a factual, third-person summary (2-3 sentences) of this contact for a commercial real estate broker's CRM — who they are, what they're looking to buy or build (if known), and anything else worth remembering before reaching out. Respond with ONLY the summary text, no preamble.

Name: ${info.name}
Contact Group tags: ${(info.tags ?? []).join(", ") || "none"}
Contact Summary (manual notes): ${info.notes || "none"}
Account: ${info.accountName ?? "none"} (${info.accountWebsite || "no website"})
Tenants this developer builds for: ${(info.developerTenants ?? []).join(", ") || "none"}
Buyer Need: ${info.buyerNeedText || "none"}
Buyer Need geography: ${(info.buyerNeedGeography ?? []).join(", ") || "none"}
Buyer Need property types: ${(info.buyerNeedTypes ?? []).join(", ") || "none"}
Recent notes: ${info.notesLog.join(" | ") || "none"}`;
    const summary = await askClaude(prompt);
    await ctx.runMutation(internal.contacts.setAiSummary, { id: contactId, summary });
  },
});

export const refreshAccountSummary = internalAction({
  args: { accountId: v.id("accounts") },
  handler: async (ctx, { accountId }) => {
    const info = await ctx.runQuery(internal.accounts.getAiSummaryContext, { id: accountId });
    if (!info) return;
    const prompt = `Write a factual, third-person summary (2-3 sentences) of this company for a commercial real estate broker's CRM — what kind of company it is and what it's looking to buy or build (if known). Respond with ONLY the summary text, no preamble.

Name: ${info.name}
Account Summary (manual notes): ${info.summary || "none"}
Website: ${info.website || "none"}
Contacts at this account: ${info.contactNames.join(", ") || "none"}
Its contacts' Buyer Needs: ${info.buyerNeedTexts.join(" | ") || "none"}
Recent notes: ${info.notesLog.join(" | ") || "none"}`;
    const summary = await askClaude(prompt);
    await ctx.runMutation(internal.accounts.setAiSummary, { id: accountId, summary });
  },
});

export const refreshDealSummary = internalAction({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const info = await ctx.runQuery(internal.deals.getAiSummaryContext, { id: dealId });
    if (!info) return;
    const prompt = `Write a factual, third-person summary (2-3 sentences) of this commercial real estate deal/property for a broker's CRM — the property, its tenant/use, its stage, and any key dates or terms worth remembering. Respond with ONLY the summary text, no preamble.

Property: ${info.property || info.address || "unnamed"} — ${info.tenant || "no tenant"} (${info.propertyType || "?"}${info.subtype ? `, ${info.subtype}` : ""})
Location: ${[info.city, info.state].filter(Boolean).join(", ") || "unknown"}
Stage: ${info.stage}${info.isListing ? " (active listing)" : ""}
Price: ${info.price ?? "n/a"}  NOI: ${info.noi ?? "n/a"}  Cap Rate: ${info.capRate ?? "n/a"}
Lease Expiration: ${info.leaseExpiration || "n/a"}  Escalations: ${info.leaseEscalations || "n/a"}  Renewal Options: ${info.leaseRenewalOptions || "n/a"}
Due Diligence Expiration: ${info.dueDiligenceExpiration || "n/a"}  Target Close: ${info.targetClose || "n/a"}
Recent notes: ${info.notesLog.join(" | ") || "none"}`;
    const summary = await askClaude(prompt);
    await ctx.runMutation(internal.deals.setAiSummary, { id: dealId, summary });
  },
});
