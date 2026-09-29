// Write tools for the MCP connector (convex/http.ts) ONLY — deliberately not
// merged into mcpTools.ts, which also backs the in-app Ask feature. Ask
// stays read-only; write access from chat is a separate, explicit grant.
// Mirrors exactly what the in-app Quick Log flow does: log a call/email/
// note, update a buyer need, create a follow-up task.
import { api } from "./_generated/api";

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
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
