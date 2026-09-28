import { action } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";
import {
  DEAL_STAGES, DEAL_TYPES, ACCOUNT_CONTACT_TYPES, BUYER_NEED_TYPES, GEOGRAPHY_OPTIONS,
} from "../lib/constants";
import { TOOLS, runTool } from "./mcpTools";

// Answers a natural-language question about the CRM's live data using
// Claude's tool use: instead of pulling every record into the prompt (which
// breaks down once you have thousands of contacts/accounts/properties),
// Claude gets a set of search tools and decides what to look up, round by
// round, until it has enough to answer. Only the specific records it asks
// for ever enter its context.
//
// Requires ANTHROPIC_API_KEY set server-side:
//   npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here

const MODEL = "claude-sonnet-5";
const MAX_TOOL_ROUNDS = 10;

// Anthropic bills on a prepaid credit balance — no auto-charge unless you
// opt into auto-reload, so running out just means the next request gets
// rejected. Turn that into a clear, actionable message instead of a raw
// API error dump.
async function friendlyAnthropicError(status: number, response: Response): Promise<string> {
  let parsedMessage: string | undefined;
  try {
    const body = await response.json();
    parsedMessage = body?.error?.message;
  } catch {
    // Body wasn't JSON — fall through to status-based messages below.
  }

  if (status === 400 && parsedMessage && /credit balance/i.test(parsedMessage)) {
    return "You're out of Anthropic API credits, so Ask can't run right now. Add more at console.anthropic.com → Settings → Billing, then try again.";
  }
  if (status === 401) {
    return "The Anthropic API key on this deployment looks invalid or was revoked. Check it with: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here";
  }
  if (status === 429) {
    return "Hit Anthropic's rate limit (too many requests too quickly). Wait a few seconds and try again.";
  }
  if (status === 529 || status >= 500) {
    return "Anthropic's API is having trouble right now (not something on your end). Try again in a moment.";
  }
  return `Claude API error (${status}): ${parsedMessage ?? "unknown error"}`;
}

export const askAboutData = action({
  args: {
    question: v.string(),
  },
  handler: async (ctx, args): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const systemPrompt = `You are a research assistant embedded in a commercial real estate broker's CRM (net lease / sale-leaseback deal flow). Today's date is ${today}.

You do NOT have the database in front of you — use the search/count/get_record tools to look up exactly what you need. The broker may have thousands of records, so:
- Start with a narrow, targeted search rather than a broad one; broaden only if it comes up empty.
- Check the "total" field on search results — if it's larger than the number of results returned, either narrow your filters or say in your answer that you're showing a partial list.
- Make multiple tool calls across different tables when the question needs it — most real questions here span 2-4 tables (e.g. a property → its contact → that contact's other properties/BOVs/notes).
- IDs like companyId, contactId, accountId, dealId refer to records in other tables — resolve them to names with get_record (or use the pre-resolved *Name/*Label fields already included in most search results) before mentioning them to the broker. Never show a raw id.
- For "how many" questions, prefer count_records over counting search results yourself.

Data model you're working with:
- contacts / accounts (companies) — every contact belongs to an account. Contact Type is one of: ${ACCOUNT_CONTACT_TYPES.join(", ")}.
- deals (Properties) — pipeline stage is one of: ${DEAL_STAGES.join(", ")}. There is no "Closed" or "Dead" stage in this system — "Under Contract - Non-Refundable" is the closest thing to a done deal; if asked about something "closed," say plainly that this CRM doesn't track a closed stage and offer the closest available signal (e.g. Under Contract - Non-Refundable, or a BOV/notes mentioning a close). Deal type is one of: ${DEAL_TYPES.join(", ")}.
- A property only has isListing:true once "Create Listing" has been run on it — most pipeline properties are not formally listings.
- bovs — a BOV/Proposal sent on a specific property; this is the closest thing to "we made an offer / sent them something" in this system.
- buyerNeeds — one row per contact describing what they're actively looking to buy (property types + geography + free text). This is the tool for buyer-matching questions.
- exchanges (active 1031s) vs upcomingExchanges (prospecting, hasn't started one yet) — separate tables, don't confuse them.
- Every contact/account/property has a dated notes log, and contacts additionally have a call/email activity log — these are searchable via the keyword param on search_contacts/search_accounts/search_properties and are usually where the real color ("what did we last talk about") lives, not the short summary field.

How to handle the kinds of questions you'll get:
1. "Am I working on any [tenant]s right now / what's the history with X" — search_properties by tenant, then for each hit pull search_bovs(dealId=...) and check matchingNotes for recent color, and look at the linked contact's notes/activity (search_contacts keyword or get_record) to narrate a timeline: who you spoke to, when, and what happened (BOV sent, LOI stage, etc). Order chronologically and be concrete about dates ("about a month ago" is fine if you have a date to derive it from).
2. "Find likely buyers for [property type] in [state/region]" — use search_buyer_needs with propertyType and geography (try both the state code and its region — e.g. a CA search should also try 'West'). Cross-check against the property's actual stats (cap rate, price) if the broker gave them, and note in your answer if a buyer's stated need doesn't fully match (e.g. no price ceiling on file). If buyer_needs comes up thin, also check search_contacts/search_accounts for relevant tags (e.g. 'Sale Leaseback Buyer', 'Value-Add Net Lease Buyer') as a fallback signal.
3. "Who should I follow up with" — combine search_tasks(overdueOnly:true) with search_contacts(minDaysSinceContact: 30 or 60) to surface both explicit follow-ups and contacts who've gone quiet. Prioritize: overdue tasks first, then stale contacts tied to active deals/exchanges (check via search_properties/search_exchanges on that contactId) over stale contacts with no open pipeline.

Once you have enough information, answer directly and conversationally — like a sharp associate briefing the broker, not a database dump. Cite specific dates/amounts when you have them. If a list is requested, format it as a clear list using plain dashes/numbers, not raw JSON. If something genuinely isn't in the data, say so plainly rather than guessing. Plain prose only: no markdown — no asterisks/bold, no headers, no backticks.`;

    const messages: any[] = [{ role: "user", content: args.question }];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 2000,
          system: systemPrompt,
          tools: TOOLS,
          messages,
        }),
      });

      if (!response.ok) {
        throw new Error(await friendlyAnthropicError(response.status, response));
      }

      const data = await response.json();
      const content: any[] = data.content ?? [];

      if (data.stop_reason !== "tool_use") {
        // Final answer — no more tools requested.
        return (
          content
            .filter((b) => b.type === "text")
            .map((b) => b.text)
            .join("\n")
            .trim() || "Claude didn't return a text response — try rephrasing the question."
        );
      }

      // Assistant's turn (including its tool_use blocks) goes back into the
      // conversation, then we run every requested tool and hand the results
      // back as a single user turn before asking again.
      messages.push({ role: "assistant", content });

      const toolUseBlocks = content.filter((b) => b.type === "tool_use");
      const toolResults = await Promise.all(
        toolUseBlocks.map(async (block) => {
          let result;
          try {
            result = await runTool(ctx, block.name, block.input ?? {});
          } catch (err: any) {
            result = { error: err?.message ?? "Tool call failed" };
          }
          return {
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(result),
          };
        })
      );
      messages.push({ role: "user", content: toolResults });
    }

    return "That question needed more lookups than I could fit in one pass — try narrowing it (a specific state, tag, or table) and asking again.";
  },
});

// Turns the deterministic Dashboard digest (dashboard.digest — no LLM
// involved in computing it) into a short, readable morning briefing. Opt-in
// (only runs when the broker clicks "Summarize"), so there's no per-page-load
// API cost — the underlying lists render instantly without this.
export const summarizeDigest = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const data = await ctx.runQuery(api.dashboard.digest, {});
    if (
      data.overdueCount === 0 &&
      data.dueThisWeek.length === 0 &&
      data.quietContacts.length === 0 &&
      data.atRiskListings.length === 0 &&
      data.atRiskExchanges.length === 0
    ) {
      return "Nothing urgent — no overdue tasks, no deadlines this week, no contacts gone quiet, and no listings or exchanges at risk.";
    }

    const today = new Date().toISOString().slice(0, 10);
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 400,
        system: `You are briefing a commercial net-lease broker on their day. Today is ${today}. Write a tight 3-5 sentence morning briefing from the JSON digest below — like a sharp assistant, not a report. Call out specifics (names, task descriptions, dates) rather than just counts. Group by what matters most: overdue/due-this-week items first, then at-risk 1031 exchanges (these can blow a client's tax deferral — treat them as urgent), then quiet contacts, then at-risk listings. If a category is empty, skip it silently — don't say "no items" for it. No headers, no bullet points, just prose.`,
        messages: [{ role: "user", content: JSON.stringify(data) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result = await response.json();
    const content: any[] = result.content ?? [];
    return (
      content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a summary — try again."
    );
  },
});

const QUICK_LOG_TOOL = {
  name: "propose_crm_actions",
  description: "Propose the CRM updates implied by the raw note text.",
  input_schema: {
    type: "object",
    properties: {
      logEntry: {
        type: "object",
        description:
          "The activity to log — almost always present, since the point is to record what happened. Omit only if the text contains literally no description of an interaction (e.g. it's purely a standalone reminder).",
        properties: {
          kind: { type: "string", enum: ["Call", "Email", "Note"], description: "Call/Email if the text describes talking to them; Note otherwise." },
          subject: { type: "string", description: "Short subject line, a few words." },
          text: { type: "string", description: "Clean, well-written summary of what happened, in the broker's voice (first person is fine). Fix grammar/typos from the raw input but don't invent facts not in it." },
        },
        required: ["kind", "text"],
      },
      buyerNeedUpdate: {
        type: "object",
        description:
          "Only include if the text describes what this contact is looking to buy (property type, geography, price/cap rate criteria, etc). This should represent the FULL end-state of their buyer need (merging anything already on file, shown below, with what's new in the text) — not just a delta, since it overwrites what's on file.",
        properties: {
          propertyTypes: { type: "array", items: { type: "string", enum: BUYER_NEED_TYPES } },
          geography: { type: "array", items: { type: "string", enum: GEOGRAPHY_OPTIONS }, description: "US state codes and/or regions." },
          buyerNeedText: { type: "string", description: "Free-text description of the need (price/cap rate targets, deal-specific criteria, etc)." },
        },
      },
      followUpTask: {
        type: "object",
        description: "Only include if the text implies a specific future follow-up (e.g. 'follow up in 2 weeks', 'call back next month'). Resolve relative dates against today's date, given below.",
        properties: {
          desc: { type: "string" },
          due: { type: "string", description: "YYYY-MM-DD" },
        },
        required: ["desc", "due"],
      },
    },
    required: ["logEntry"],
  },
};

// Parses a raw, unstructured note (pasted or typed) about a specific contact
// into proposed CRM writes. Nothing is written here — this only proposes;
// the client shows the broker an editable preview and applies via the same
// mutations the manual UI uses (contacts.addActivity/addNote,
// buyerNeeds.upsertForContact, tasks.create) once they confirm.
export const parseQuickLog = action({
  args: {
    contactId: v.id("contacts"),
    text: v.string(),
  },
  handler: async (ctx, args): Promise<any> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }
    if (!args.text.trim()) throw new Error("Nothing to parse — type or paste some notes first.");

    const contact = await ctx.runQuery(api.contacts.get, { id: args.contactId });
    if (!contact) throw new Error("Contact not found.");
    const buyerNeed = await ctx.runQuery(api.buyerNeeds.byContact, { contactId: args.contactId });

    const today = new Date().toISOString().slice(0, 10);
    const systemPrompt = `You parse a broker's raw notes about a specific CRM contact into structured proposed updates, via the propose_crm_actions tool. Today's date is ${today} — resolve any relative dates ("in 2 weeks", "next month") against it.

Contact: ${contact.name}${contact.companyName ? ` at ${contact.companyName}` : ""}.
Existing buyer need on file: ${buyerNeed ? JSON.stringify({ propertyTypes: buyerNeed.propertyTypes, geography: buyerNeed.geography, buyerNeedText: buyerNeed.buyerNeedText }) : "none"}.

Only propose what the text actually supports — don't invent a follow-up task or buyer need if the text doesn't describe one. Always call propose_crm_actions exactly once.`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1000,
        system: systemPrompt,
        tools: [QUICK_LOG_TOOL],
        tool_choice: { type: "tool", name: "propose_crm_actions" },
        messages: [{ role: "user", content: args.text }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const data = await response.json();
    const toolUse = (data.content ?? []).find((b: any) => b.type === "tool_use");
    if (!toolUse) throw new Error("Claude didn't return a structured proposal — try rephrasing.");
    return toolUse.input;
  },
});

// Turns the deterministic trailing-7-day recap (dashboard.weeklyRecap — no
// LLM involved in computing it) into a short written retrospective. Opt-in
// only, same reasoning as summarizeDigest.
export const summarizeWeeklyRecap = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const data = await ctx.runQuery(api.dashboard.weeklyRecap, {});
    const totalActivity =
      data.newProperties.length + data.bovsSent.length + data.callsLogged + data.emailsLogged +
      data.newBuyerNeeds.length + data.newExchangesCount + data.newUpcomingCount;
    if (totalActivity === 0) {
      return "Quiet week — nothing new logged: no properties added, no BOVs sent, no calls/emails logged, and no new buyer needs or exchanges.";
    }

    const today = new Date().toISOString().slice(0, 10);
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 400,
        system: `You are writing a Friday-afternoon weekly retrospective for a commercial net-lease broker, covering the trailing 7 days ending ${today}. Write 3-5 tight sentences from the JSON recap below — like a sharp assistant summarizing the week, not a report. Call out specifics (property/tenant names, counts) rather than vague generalities. If a category is empty/zero, skip it silently. No headers, no bullet points, just prose.`,
        messages: [{ role: "user", content: JSON.stringify(data) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result = await response.json();
    const content: any[] = result.content ?? [];
    return (
      content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a summary — try again."
    );
  },
});

// One-paragraph "who is this and where do things stand" relationship
// summary for a single contact — pulls together everything already visible
// on their detail page (notes, activity log, buyer need, owned properties,
// BOVs, active/upcoming exchanges) into prose. Opt-in only (button on the
// contact page), never auto-run on page load.
export const summarizeContact = action({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const contact = await ctx.runQuery(api.contacts.get, { id: contactId });
    if (!contact) throw new Error("Contact not found.");

    const [buyerNeed, deals, bovs, exchanges, upcoming] = await Promise.all([
      ctx.runQuery(api.buyerNeeds.byContact, { contactId }),
      ctx.runQuery(api.deals.byContact, { contactId }),
      ctx.runQuery(api.bovs.byContact, { contactId }),
      ctx.runQuery(api.exchanges.byContact, { contactId }),
      ctx.runQuery(api.upcomingExchanges.byContact, { contactId }),
    ]);

    const hasAnything =
      (contact.notesLog?.length ?? 0) > 0 || (contact.activityLog?.length ?? 0) > 0 ||
      !!buyerNeed || deals.length > 0 || bovs.length > 0 || exchanges.length > 0 || upcoming.length > 0;
    if (!hasAnything) {
      return `Nothing logged yet for ${contact.name} — no notes, calls, deals, or buyer need on file.`;
    }

    const payload = {
      name: contact.name,
      type: contact.type,
      tags: contact.tags,
      contactSummary: contact.notes,
      notesLog: contact.notesLog,
      activityLog: contact.activityLog,
      buyerNeed: buyerNeed ? { propertyTypes: buyerNeed.propertyTypes, geography: buyerNeed.geography, buyerNeedText: buyerNeed.buyerNeedText, status: buyerNeed.status } : null,
      properties: deals.map((d: any) => ({ label: `${d.tenant || "Untitled"} - ${d.address ?? ""}`, stage: d.stage, isListing: d.isListing })),
      bovsSent: bovs.length,
      activeExchanges: exchanges.map((e: any) => ({ relinquished: e.relinquishedProperty, status: e.status })),
      upcomingExchanges: upcoming.map((u: any) => ({ property: u.property, status: u.status })),
    };

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 400,
        system: `You are briefing a commercial net-lease broker on one of their CRM contacts, from the JSON record below. Write a single tight paragraph (3-5 sentences): who this person is (type/relationship), what they're actively looking for or working on, and where things currently stand — citing specific dates, amounts, and deal/property names from the data when you have them. Written like a sharp associate's briefing, not a database dump. If something isn't in the data, don't guess at it.`,
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result2 = await response.json();
    const content2: any[] = result2.content ?? [];
    return (
      content2
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a summary — try again."
    );
  },
});

// Opt-in AI-drafted BOV / offering memorandum write-up for a property —
// same pattern as summarizeContact: gather the record's real data, one
// Claude call, plain prose back, nothing persisted (regenerate on demand).
export const draftBovWriteup = action({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const deal = await ctx.runQuery(api.deals.get, { id: dealId });
    if (!deal) throw new Error("Property not found.");

    const payload = {
      tenant: deal.tenant,
      franchisee: deal.franchisee,
      propertyDescription: deal.property,
      address: deal.address,
      city: deal.city,
      state: deal.state,
      zip: deal.zip,
      yearBuilt: deal.yearBuilt,
      lotSizeAcres: deal.lotSize,
      buildingSizeSqft: deal.buildingSize,
      propertyType: deal.propertyType,
      subtype: deal.subtype,
      leaseType: deal.leaseType,
      leaseExpiration: deal.leaseExpiration,
      leaseTermRemaining: deal.leaseTermAtListing,
      askingPrice: deal.price,
      noi: deal.noi,
      capRate: deal.capRate,
    };

    const hasAnything = Object.values(payload).some((v) => v !== undefined && v !== null && v !== "");
    if (!hasAnything) {
      return "Not enough saved on this property yet to draft a write-up — fill in a few fields (tenant, lease type, price/NOI) and try again.";
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        system: `You are a commercial net-lease broker drafting the investment write-up for a BOV (broker opinion of value) or offering memorandum, from the JSON property record below. Write 2-3 short paragraphs a buyer would read: (1) property/tenant overview — what it is, where, size; (2) lease summary — lease type, term remaining, expiration; (3) investment highlights — pricing, NOI, cap rate, and why the deal is attractive (credit tenant, lease structure, location, etc.), only using what's actually in the data. Professional, confident marketing tone — not a bullet list, not a data dump. Plain prose only: no markdown, no headers, no bold/asterisks. If a field is missing, skip it silently rather than noting its absence.`,
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result = await response.json();
    const content: any[] = result.content ?? [];
    return (
      content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a write-up — try again."
    );
  },
});

// Opt-in AI-drafted outreach email pitching a specific listing to a specific
// matched buyer — same pattern as draftBovWriteup/summarizeContact: gather
// the two records, one Claude call, nothing persisted.
export const draftOutreachMessage = action({
  args: { dealId: v.id("deals"), contactId: v.id("contacts") },
  handler: async (ctx, { dealId, contactId }): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const [deal, contact, buyerNeed] = await Promise.all([
      ctx.runQuery(api.deals.get, { id: dealId }),
      ctx.runQuery(api.contacts.get, { id: contactId }),
      ctx.runQuery(api.buyerNeeds.byContact, { contactId }),
    ]);
    if (!deal) throw new Error("Property not found.");
    if (!contact) throw new Error("Contact not found.");

    const payload = {
      buyer: { name: contact.name, type: contact.type },
      buyerNeed: buyerNeed
        ? { propertyTypes: buyerNeed.propertyTypes, geography: buyerNeed.geography, buyerNeedText: buyerNeed.buyerNeedText }
        : null,
      listing: {
        tenant: deal.tenant,
        address: deal.address,
        city: deal.city,
        state: deal.state,
        propertyType: deal.propertyType,
        subtype: deal.subtype,
        leaseType: deal.leaseType,
        leaseTermRemaining: deal.leaseTermAtListing,
        askingPrice: deal.price,
        noi: deal.noi,
        capRate: deal.capRate,
      },
    };

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 400,
        system: `You are a commercial net-lease broker drafting a short outreach email to a specific buyer contact about a specific listing that matches their stated buyer need, from the JSON below. Write a subject line, then a brief email body (3-4 sentences): reference what you know they're looking for (if given), pitch why this specific listing fits, and close with a light call to action (send the OM, hop on a call). Warm and direct, like a broker who knows this buyer — not a mass blast. Plain prose only: no markdown, no bullet points. Format exactly as:\nSubject: <subject line>\n\n<email body>`,
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result2 = await response.json();
    const content2: any[] = result2.content ?? [];
    return (
      content2
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a draft — try again."
    );
  },
});

// Opt-in AI-drafted follow-up email to a contact, grounded in whatever's
// actually on file for them (notes, call log, buyer need, live deals) —
// same gather-then-one-call pattern as summarizeContact, nothing persisted.
export const draftFollowUpEmail = action({
  args: { contactId: v.id("contacts") },
  handler: async (ctx, { contactId }): Promise<string> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY isn't set for this Convex deployment. Run: npx convex env set ANTHROPIC_API_KEY sk-ant-your-key-here"
      );
    }

    const contact = await ctx.runQuery(api.contacts.get, { id: contactId });
    if (!contact) throw new Error("Contact not found.");

    const [buyerNeed, deals, bovs, exchanges, upcoming] = await Promise.all([
      ctx.runQuery(api.buyerNeeds.byContact, { contactId }),
      ctx.runQuery(api.deals.byContact, { contactId }),
      ctx.runQuery(api.bovs.byContact, { contactId }),
      ctx.runQuery(api.exchanges.byContact, { contactId }),
      ctx.runQuery(api.upcomingExchanges.byContact, { contactId }),
    ]);

    const hasAnything =
      (contact.notesLog?.length ?? 0) > 0 || (contact.activityLog?.length ?? 0) > 0 ||
      !!buyerNeed || deals.length > 0 || bovs.length > 0 || exchanges.length > 0 || upcoming.length > 0;
    if (!hasAnything) {
      return `Nothing logged yet for ${contact.name} to draft a follow-up from — add a note or call log entry and try again.`;
    }

    const payload = {
      name: contact.name,
      type: contact.type,
      contactSummary: contact.notes,
      notesLog: contact.notesLog,
      activityLog: contact.activityLog,
      buyerNeed: buyerNeed ? { propertyTypes: buyerNeed.propertyTypes, geography: buyerNeed.geography, buyerNeedText: buyerNeed.buyerNeedText, status: buyerNeed.status } : null,
      properties: deals.map((d: any) => ({ label: `${d.tenant || "Untitled"} - ${d.address ?? ""}`, stage: d.stage, isListing: d.isListing })),
      bovsSent: bovs.length,
      activeExchanges: exchanges.map((e: any) => ({ relinquished: e.relinquishedProperty, status: e.status })),
      upcomingExchanges: upcoming.map((u: any) => ({ property: u.property, status: u.status })),
    };

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 600,
        system: `You are a commercial net-lease broker drafting a follow-up email to a CRM contact, from the JSON record below. Ground it in whatever is actually there: the most recent note or call, their buyer need if they have one, a live deal or exchange if relevant. Write a subject line, then a brief warm, professional email body (3-5 sentences) that references the specific recent context and closes with one clear, light call to action (a call, an update, a question about their current need). Plain prose only: no markdown, no bullet points. Never invent facts not present in the data. Format exactly as:\nSubject: <subject line>\n\n<email body>`,
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      }),
    });

    if (!response.ok) {
      throw new Error(await friendlyAnthropicError(response.status, response));
    }

    const result3 = await response.json();
    const content3: any[] = result3.content ?? [];
    return (
      content3
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim() || "Claude didn't return a draft — try again."
    );
  },
});
