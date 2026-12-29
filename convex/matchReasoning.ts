"use node";

// On-demand "Analyze fit with AI" for a listing's Matching Buyer Needs panel
// (app/(app)/properties/page.tsx). The rule-based match (property type +
// geography, convex/buyerNeeds.ts isBuyerNeedMatch) can't see the free-text
// parts of a buyer's stated need — exclusions, cap rate floors, dealbreakers
// — so this takes the same rule-matched candidate pool and asks Claude to
// judge the real fit. Entirely ephemeral: computed on click, nothing
// persisted, so it costs nothing when nobody's looking at a listing.
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";

type FitResult = { contactId?: string; verdict: string; reason: string };
type AnalyzeFitResult = { error?: string; results: FitResult[] };

export const analyzeFit = action({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }): Promise<AnalyzeFitResult> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { error: "ANTHROPIC_API_KEY isn't set up yet in Convex.", results: [] };

    const context = await ctx.runQuery(internal.matching.getFitContext, { dealId });
    if (!context) return { error: "Deal not found.", results: [] };
    if (context.candidates.length === 0) return { error: undefined, results: [] };

    const prompt = `A commercial real estate broker has this property for sale:
${JSON.stringify(context.deal, null, 2)}

These buyer needs already passed a basic property-type + geography filter. For EACH one, judge the ACTUAL fit — read their full free-text description for anything the basic filter can't see (an exclusion, a cap rate floor, a size requirement, a dealbreaker). Return ONLY a JSON array, no markdown fences, exactly one object per candidate in the same order given:
[{"contactId": "<their contactId exactly as given>", "verdict": "Good" | "Maybe" | "Poor", "reason": "one short sentence"}]

Candidates:
${JSON.stringify(context.candidates, null, 2)}`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-5",
          max_tokens: 2048,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return { error: `Anthropic API error ${res.status}: ${body.slice(0, 300)}`, results: [] };
      }
      const data = await res.json();
      const text: string = (data.content ?? []).map((b: { text?: string }) => b.text ?? "").join("");
      const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
      const results = JSON.parse(cleaned) as FitResult[];
      return { error: undefined, results };
    } catch (err) {
      return { error: err instanceof Error ? err.message.slice(0, 300) : "Couldn't read the AI's response.", results: [] };
    }
  },
});
