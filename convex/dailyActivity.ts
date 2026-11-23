import { v } from "convex/values";
import { query } from "./_generated/server";
import { dealTitle } from "./helpers";

// Everything created or logged on a given date, across the whole app
// (BUILD_SPEC §3 Daily Activity). `createdAt`/log dates are stored as UTC
// ISO timestamps, so filtering by a plain "YYYY-MM-DD" string prefix would
// silently misfile anything logged near midnight for every US timezone
// (e.g. 9pm Eastern is already the next UTC day). The caller computes the
// local-midnight-to-local-midnight window client-side and passes it as
// explicit UTC ISO bounds instead.
export const forDate = query({
  args: { startISO: v.string(), endISO: v.string() },
  handler: async (ctx, { startISO, endISO }) => {
    const inRange = (iso: string) => iso >= startISO && iso < endISO;

    const [contacts, accounts, deals, tasks] = await Promise.all([
      ctx.db.query("contacts").collect(),
      ctx.db.query("accounts").collect(),
      ctx.db.query("deals").collect(),
      ctx.db.query("tasks").collect(),
    ]);

    const newContacts = contacts.filter((c) => inRange(c.createdAt)).map((c) => ({ id: c._id, name: c.name, createdAt: c.createdAt }));
    const newAccounts = accounts.filter((a) => inRange(a.createdAt)).map((a) => ({ id: a._id, name: a.name, createdAt: a.createdAt }));
    const newDeals = deals
      .filter((d) => inRange(d.createdAt))
      .map((d) => ({ id: d._id, label: `${dealTitle(d)} - ${d.address || ""}`, createdAt: d.createdAt }));
    const newTasks = tasks
      .filter((t) => inRange(t.createdAt))
      .map((t) => ({ id: t._id, desc: t.desc, createdAt: t.createdAt }));

    const contactNotes: Array<{ contactId: string; contactName: string; text: string; date: string; source?: string }> = [];
    const contactActivity: Array<{ contactId: string; contactName: string; type: string; note: string; date: string }> = [];
    for (const c of contacts) {
      for (const n of c.notesLog ?? []) {
        if (inRange(n.date)) contactNotes.push({ contactId: c._id, contactName: c.name, text: n.text, date: n.date, source: n.source });
      }
      for (const a of c.activityLog ?? []) {
        if (inRange(a.date)) contactActivity.push({ contactId: c._id, contactName: c.name, type: a.type, note: a.note, date: a.date });
      }
    }

    const accountNotes: Array<{ accountId: string; accountName: string; text: string; date: string }> = [];
    for (const a of accounts) {
      for (const n of a.notesLog ?? []) {
        if (inRange(n.date)) accountNotes.push({ accountId: a._id, accountName: a.name, text: n.text, date: n.date });
      }
    }

    return { newContacts, newAccounts, newDeals, newTasks, contactNotes, contactActivity, accountNotes };
  },
});
