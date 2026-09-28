// Shared between the in-app Ask feature (convex/ai.ts) and the read-only MCP
// server (convex/http.ts) — one tool surface, one dispatch table, so a query
// answered through claude.ai behaves identically to one answered in-app.
import { api } from "./_generated/api";
import {
  DEAL_STAGES, EXCHANGE_STATUSES, UPX_STATUSES, BN_STATUSES,
  PE_STATUSES, LISTING_INTEREST_LEVELS, GEOGRAPHY_REGIONS, BUYER_NEED_TYPES,
} from "../lib/constants";

export const TOOLS = [
  {
    name: "search_contacts",
    description:
      "Search contacts. Combine filters to narrow results. keyword matches name, Contact Summary, email, city, tags, AND the dated notes log + call/email activity log — when it matches inside a note or logged call/email, the specific matching entries come back in `matchingNotes`/`matchingActivity` with their dates, so you can cite exactly what was said and when without a follow-up lookup. Each result also includes `lastContacted` and `daysSinceContact` (derived from logged calls/emails).",
    input_schema: {
      type: "object",
      properties: {
        keyword: { type: "string", description: "Free-text search across name/notes/email/city/tags/notes-log/activity-log" },
        state: { type: "string", description: "Two-letter state code, e.g. TX" },
        tag: { type: "string", description: "Exact Contact Group tag, e.g. 'Mom & Pop Owner'" },
        companyId: { type: "string", description: "Only contacts at this account id" },
        hasNoCompany: { type: "boolean", description: "Only contacts with no linked account" },
        minDaysSinceContact: { type: "number", description: "Only contacts not logged a call/email in at least this many days (use for 'who's gone quiet' / follow-up questions). Contacts with no logged activity ever also pass this filter." },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_accounts",
    description: "Search accounts/companies. keyword matches name, notes, summary, city, and the dated notes log.",
    input_schema: {
      type: "object",
      properties: {
        keyword: { type: "string" },
        state: { type: "string", description: "Two-letter state code, e.g. TX" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_properties",
    description:
      "Search properties/deals. keyword matches property description, tenant, address, franchisee, and the dated notes log (matches surface in `matchingNotes`). Results include resolved `contactName`/`accountName`. Use `stage` for pipeline stage and `tenant` for an exact concept/brand match (e.g. 'Chipotle').",
    input_schema: {
      type: "object",
      properties: {
        keyword: { type: "string" },
        state: { type: "string", description: "Two-letter state code, e.g. TX" },
        stage: { type: "string", description: `Exact pipeline stage. One of: ${DEAL_STAGES.join(", ")}` },
        tenant: { type: "string", description: "Exact tenant/concept name, e.g. Chipotle" },
        propertyType: { type: "string" },
        isListing: { type: "boolean", description: "true = only properties formally marked as an active listing" },
        hasNoContact: { type: "boolean", description: "Only properties with no linked contact" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_tasks",
    description: "Search tasks/follow-ups. Results include resolved contactName/dealLabel.",
    input_schema: {
      type: "object",
      properties: {
        overdueOnly: { type: "boolean" },
        openOnly: { type: "boolean" },
        doneOnly: { type: "boolean" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_bovs",
    description:
      "Search BOVs/Proposals sent (broker opinions of value / offers presented on a property). This is the record of 'we sent a proposal/LOI-adjacent package on this deal.' Results include resolved tenant/propertyLabel/contactName/accountName and datePresented.",
    input_schema: {
      type: "object",
      properties: {
        dealId: { type: "string" },
        contactId: { type: "string" },
        tenant: { type: "string", description: "Filter by the linked property's tenant/concept name" },
        keyword: { type: "string", description: "Matches BOV notes" },
        sinceDate: { type: "string", description: "ISO date (YYYY-MM-DD) — only BOVs presented on/after this date" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_exchanges",
    description:
      "Search Active 1031 Exchanges (client is already in an exchange, has a relinquished property and is sourcing/under contract on a replacement). Results include resolved contactName.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: `Exact status. One of: ${EXCHANGE_STATUSES.join(", ")}` },
        clientContactId: { type: "string" },
        keyword: { type: "string", description: "Matches relinquished/replacement property text and notes" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_upcoming_exchanges",
    description:
      "Search Upcoming 1031 Exchanges (prospecting — client hasn't started a 1031 yet but might). Results include resolved contactName.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: `Exact status. One of: ${UPX_STATUSES.join(", ")}` },
        clientContactId: { type: "string" },
        keyword: { type: "string", description: "Matches the owned-property text and notes" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_buyer_needs",
    description:
      "THE tool for 'find me buyers for X' questions. Each row is what one contact is actively looking to buy: property types wanted, geography (US state codes and/or regions), free-text need description, and status. To match a specific deal, call this once per relevant propertyType/geography combination (or omit filters and scan keyword) — geography on a buyer need can be a state code (e.g. 'CA') or a region (e.g. 'West', 'Southwest'), so also try the region a state falls in if a plain state-code search comes up short. Results include resolved contactName/accountName.",
    input_schema: {
      type: "object",
      properties: {
        propertyType: { type: "string", description: `Exact type. One of: ${BUYER_NEED_TYPES.join(", ")}` },
        geography: { type: "string", description: `Exact US state code (e.g. CA) or region. Regions: ${GEOGRAPHY_REGIONS.join(", ")}` },
        status: { type: "string", description: `Exact status. One of: ${BN_STATUSES.join(", ")}` },
        keyword: { type: "string", description: "Matches the free-text buyer need description and notes — e.g. 'cap rate', 'single tenant', 'industrial'" },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_listing_activity",
    description:
      "Search buyer interest/activity logged against a specific listing (who's looked at it, their interest level). Results include resolved propertyLabel/contactName.",
    input_schema: {
      type: "object",
      properties: {
        dealId: { type: "string" },
        contactId: { type: "string" },
        interestLevel: { type: "string", description: `Exact level. One of: ${LISTING_INTEREST_LEVELS.join(", ")}` },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "search_pe_firms",
    description: "Search Private Equity Firm Prospecting contacts. Results include resolved contactName.",
    input_schema: {
      type: "object",
      properties: {
        status: { type: "string", description: `Exact status. One of: ${PE_STATUSES.join(", ")}` },
        limit: { type: "number", description: "Max results to return, default 25, max 100" },
      },
    },
  },
  {
    name: "get_record",
    description:
      "Fetch one full record by table name and id — use this to follow up on an id you got from a search result (e.g. resolve a contact's companyId to the actual account), or when you already know the id and need every field.",
    input_schema: {
      type: "object",
      properties: {
        table: {
          type: "string",
          enum: ["accounts", "contacts", "deals", "tasks", "exchanges", "upcomingExchanges", "buyerNeeds", "bovs", "listingActivity", "peFirms"],
        },
        id: { type: "string" },
      },
      required: ["table", "id"],
    },
  },
  {
    name: "count_records",
    description: "Get a count without pulling full records — use this for 'how many' questions instead of searching and counting results yourself.",
    input_schema: {
      type: "object",
      properties: {
        table: { type: "string", enum: ["accounts", "contacts", "deals", "tasks", "exchanges", "upcomingExchanges", "buyerNeeds", "bovs", "peFirms"] },
        state: { type: "string" },
        stage: { type: "string", description: "Only applies to the deals table" },
        status: { type: "string", description: "Applies to exchanges/upcomingExchanges/buyerNeeds/peFirms" },
      },
      required: ["table"],
    },
  },
] as const;

export async function runTool(ctx: any, name: string, input: any): Promise<any> {
  switch (name) {
    case "search_contacts":
      return ctx.runQuery(api.search.searchContacts, input);
    case "search_accounts":
      return ctx.runQuery(api.search.searchAccounts, input);
    case "search_properties":
      return ctx.runQuery(api.search.searchProperties, input);
    case "search_tasks":
      return ctx.runQuery(api.search.searchTasks, input);
    case "search_bovs":
      return ctx.runQuery(api.search.searchBovs, input);
    case "search_exchanges":
      return ctx.runQuery(api.search.searchExchanges, input);
    case "search_upcoming_exchanges":
      return ctx.runQuery(api.search.searchUpcomingExchanges, input);
    case "search_buyer_needs":
      return ctx.runQuery(api.search.searchBuyerNeeds, input);
    case "search_listing_activity":
      return ctx.runQuery(api.search.searchListingActivity, input);
    case "search_pe_firms":
      return ctx.runQuery(api.search.searchPeFirms, input);
    case "get_record":
      return ctx.runQuery(api.search.getRecord, input);
    case "count_records":
      return ctx.runQuery(api.search.countRecords, input);
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
