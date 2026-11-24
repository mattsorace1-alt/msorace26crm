// Write tools for the MCP connector (convex/http.ts) ONLY — deliberately not
// merged into mcpTools.ts, which also backs the in-app Ask feature. Ask
// stays read-only; write access from chat is a separate, explicit grant.
// Covers logging activity/buyer needs/tasks (mirrors the in-app Quick Log
// flow) plus creating every core record type — accounts, contacts,
// properties, exchanges, upcoming exchanges, BOVs, and PE firm prospects —
// so the broker can build out the CRM entirely by talking to Claude.
import { api } from "./_generated/api";
import {
  DEAL_STAGES, EXCHANGE_STATUSES, UPX_STATUSES, PE_STATUSES,
} from "../lib/constants";

export const WRITE_TOOLS = [
  {
    name: "log_contact_interaction",
    description:
      "Log a call, email, or note against a contact — the same thing the in-app Quick Log / activity buttons do. Use 'Note' for a general note not tied to a specific call/email, or 'Call'/'Email' for a logged interaction (e.g. 'left voicemail', 'discussed pricing').",
    input_schema: {
      type: "object",
      properties: {
        contactId: { type: "string", description: "The contact's id — from a prior search_contacts or get_record call" },
        type: { type: "string", enum: ["Call", "Email", "Note"] },
        subject: { type: "string", description: "Optional short subject line" },
        text: { type: "string", description: "What happened — the note/log body" },
      },
      required: ["contactId", "type", "text"],
    },
  },
  {
    name: "upsert_buyer_need",
    description:
      "Create or update a contact's buyer need (what they're actively looking to buy). Updates the existing buyer need for this contact if one already exists, otherwise creates one. Only pass the fields you want to change — omitted fields are left as-is on an existing buyer need.",
    input_schema: {
      type: "object",
      properties: {
        contactId: { type: "string" },
        buyerNeedText: { type: "string" },
        geography: { type: "array", items: { type: "string" } },
        propertyTypes: { type: "array", items: { type: "string" } },
        subtypes: { type: "array", items: { type: "string" } },
        status: { type: "string" },
      },
      required: ["contactId"],
    },
  },
  {
    name: "create_task",
    description: "Create a new follow-up task — e.g. 'follow up again next week', 'send comps to Jamie'.",
    input_schema: {
      type: "object",
      properties: {
        desc: { type: "string", description: "What the task is" },
        due: { type: "string", description: "ISO date, YYYY-MM-DD" },
        priority: { type: "string", enum: ["Low", "Medium", "High"] },
        contactId: { type: "string" },
        dealId: { type: "string" },
        accountId: { type: "string" },
        notes: { type: "string" },
      },
      required: ["desc"],
    },
  },
  {
    name: "update_task",
    description: "Edit an existing task — change its description, due date, priority, notes, linked contact/property/account, or mark it done/not done (set done:true/false). Use search_tasks first to find the taskId. Only pass the fields you want to change.",
    input_schema: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "The task's id — from a prior search_tasks call" },
        desc: { type: "string" },
        due: { type: "string", description: "ISO date, YYYY-MM-DD" },
        dueTime: { type: "string", description: "e.g. 14:30" },
        priority: { type: "string", enum: ["Low", "Medium", "High"] },
        contactId: { type: "string" },
        dealId: { type: "string" },
        accountId: { type: "string" },
        notes: { type: "string" },
        done: { type: "boolean" },
      },
      required: ["taskId"],
    },
  },
  {
    name: "create_account",
    description: "Create a new account (company). Do this before create_contact if the contact's company doesn't exist yet — check with search_accounts first to avoid duplicates.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        website: { type: "string" },
        address: { type: "string" },
        city: { type: "string" },
        state: { type: "string", description: "Two-letter state code" },
        summary: { type: "string" },
        notes: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "create_contact",
    description: "Create a new contact. Requires an account — use search_accounts to find an existing one or create_account first if it doesn't exist. Check search_contacts first to avoid creating a duplicate.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        companyId: { type: "string", description: "The linked account's id (required)" },
        tags: { type: "array", items: { type: "string" }, description: "Contact Group tags" },
        email: { type: "string" },
        email2: { type: "string" },
        phone: { type: "string" },
        officePhone: { type: "string" },
        website: { type: "string" },
        address: { type: "string" },
        city: { type: "string" },
        state: { type: "string", description: "Two-letter state code" },
        zip: { type: "string" },
        notes: { type: "string", description: "Contact summary" },
      },
      required: ["name", "companyId"],
    },
  },
  {
    name: "create_property",
    description: "Create a new property/deal. Requires an existing contact and account — use search_contacts/search_accounts (or create_contact/create_account) first.",
    input_schema: {
      type: "object",
      properties: {
        address: { type: "string" },
        property: { type: "string", description: "Property description" },
        city: { type: "string" },
        state: { type: "string", description: "Two-letter state code" },
        zip: { type: "string" },
        yearBuilt: { type: "number" },
        lotSize: { type: "number" },
        buildingSize: { type: "number" },
        tenant: { type: "string", description: "Tenant/concept name, e.g. Chipotle" },
        franchisee: { type: "string" },
        propertyType: { type: "string" },
        subtype: { type: "string" },
        leaseType: { type: "string" },
        leaseExpiration: { type: "string", description: "ISO date" },
        dealType: { type: "string" },
        stage: { type: "string", description: `Exact pipeline stage. One of: ${DEAL_STAGES.join(", ")}` },
        side: { type: "string" },
        targetClose: { type: "string", description: "ISO date" },
        contactId: { type: "string" },
        accountId: { type: "string" },
        notes: { type: "string" },
      },
      required: ["address", "stage", "contactId", "accountId"],
    },
  },
  {
    name: "create_exchange",
    description: "Create a new Active 1031 Exchange record (client already has a relinquished property and is sourcing/under contract on a replacement).",
    input_schema: {
      type: "object",
      properties: {
        clientContactId: { type: "string" },
        debtAmount: { type: "number" },
        estValueMin: { type: "number", description: "Low end of the estimated replacement value range, while still sourcing" },
        estValueMax: { type: "number", description: "High end of the estimated replacement value range" },
        relinquishedProperty: { type: "string" },
        relinquishedPrice: { type: "number" },
        relinquishedCloseDate: { type: "string", description: "ISO date" },
        replacementProperty: { type: "string" },
        replacementPrice: { type: "number" },
        replacementCloseDate: { type: "string", description: "ISO date" },
        deadline45: { type: "string", description: "ISO date — auto-derived from relinquishedCloseDate+45 days if omitted" },
        status: { type: "string", description: `Exact status. One of: ${EXCHANGE_STATUSES.join(", ")}` },
        notes: { type: "string" },
      },
      required: ["status"],
    },
  },
  {
    name: "create_upcoming_exchange",
    description: "Create a new Upcoming 1031 Exchange (prospecting — client hasn't started a 1031 yet but might).",
    input_schema: {
      type: "object",
      properties: {
        clientContactId: { type: "string" },
        property: { type: "string" },
        estValueMin: { type: "number", description: "Low end of the estimated exchange value range" },
        estValueMax: { type: "number", description: "High end of the estimated exchange value range" },
        debtAmount: { type: "number" },
        expectedTiming: { type: "string", description: "ISO date" },
        status: { type: "string", description: `Exact status. One of: ${UPX_STATUSES.join(", ")}` },
        notes: { type: "string" },
      },
      required: ["status"],
    },
  },
  {
    name: "create_bov",
    description: "Log a BOV/Proposal sent on a property.",
    input_schema: {
      type: "object",
      properties: {
        dealId: { type: "string" },
        datePresented: { type: "string", description: "ISO date" },
        notes: { type: "string" },
      },
      required: ["dealId"],
    },
  },
  {
    name: "create_pe_firm",
    description: "Create a new Private Equity Firm prospecting record.",
    input_schema: {
      type: "object",
      properties: {
        firmName: { type: "string" },
        contactId: { type: "string" },
        investmentFocus: { type: "string" },
        geography: { type: "string" },
        fundSize: { type: "string" },
        lastContactDate: { type: "string", description: "ISO date" },
        status: { type: "string", description: `Exact status. One of: ${PE_STATUSES.join(", ")}` },
        notes: { type: "string" },
      },
      required: ["status"],
    },
  },
] as const;

export async function runWriteTool(ctx: any, name: string, input: any): Promise<any> {
  switch (name) {
    case "log_contact_interaction": {
      const { contactId, type, subject, text } = input;
      if (type === "Note") {
        await ctx.runMutation(api.contacts.addNote, { id: contactId, subject, text });
      } else {
        await ctx.runMutation(api.contacts.addActivity, { id: contactId, type, subject, note: text });
      }
      return { ok: true };
    }
    case "upsert_buyer_need": {
      const { contactId, ...rest } = input;
      const id = await ctx.runMutation(api.buyerNeeds.upsertForContact, { contactId, ...rest });
      return { ok: true, buyerNeedId: id };
    }
    case "create_task": {
      const { desc, due, priority, contactId, dealId, accountId, notes } = input;
      const id = await ctx.runMutation(api.tasks.create, {
        desc,
        due,
        priority: priority ?? "Medium",
        contactId,
        dealId,
        accountId,
        notes,
      });
      return { ok: true, taskId: id };
    }
    case "update_task": {
      const { taskId, ...rest } = input;
      await ctx.runMutation(api.tasks.update, { id: taskId, ...rest });
      return { ok: true };
    }
    case "create_account": {
      const id = await ctx.runMutation(api.accounts.create, input);
      return { ok: true, accountId: id };
    }
    case "create_contact": {
      const id = await ctx.runMutation(api.contacts.create, input);
      return { ok: true, contactId: id };
    }
    case "create_property": {
      const id = await ctx.runMutation(api.deals.create, input);
      return { ok: true, dealId: id };
    }
    case "create_exchange": {
      const id = await ctx.runMutation(api.exchanges.create, input);
      return { ok: true, exchangeId: id };
    }
    case "create_upcoming_exchange": {
      const id = await ctx.runMutation(api.upcomingExchanges.create, input);
      return { ok: true, upcomingExchangeId: id };
    }
    case "create_bov": {
      const id = await ctx.runMutation(api.bovs.create, input);
      return { ok: true, bovId: id };
    }
    case "create_pe_firm": {
      const id = await ctx.runMutation(api.peFirms.create, input);
      return { ok: true, peFirmId: id };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
