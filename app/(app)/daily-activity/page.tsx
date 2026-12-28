"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import ContactDetailView from "@/components/ContactDetailView";
import CompanyDetailView from "@/components/CompanyDetailView";
import { EditPropertyPanel } from "@/app/(app)/properties/page";

function today() {
  return new Date().toISOString().slice(0, 10);
}

// The date input gives a local calendar date ("YYYY-MM-DD"); convert that
// to local-midnight-to-next-local-midnight, expressed as UTC ISO bounds,
// so records logged near midnight land on the day the user actually
// experienced them rather than whatever UTC's calendar happened to show.
function localDayRange(dateStr: string) {
  // The native date input fires onChange on every keystroke (and on
  // clearing the field), so `dateStr` can be empty or a partial value
  // mid-edit — fall back to today rather than crashing on an invalid Date.
  let start = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) start = new Date(`${today()}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { startISO: start.toISOString(), endISO: end.toISOString() };
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

type ActivityItem = {
  time: string;
  type: string;
  desc: string;
  kind?: "deal" | "contact" | "account";
  id?: string;
};

export default function DailyActivityPage() {
  const [date, setDate] = useState(today());
  const { startISO, endISO } = localDayRange(date);
  const data = useQuery(api.dailyActivity.forDate, { startISO, endISO });

  // Embedded, not route navigations (see EditPropertyPanel/ContactDetailView/
  // CompanyDetailView) — these used to jump to other pages, real page changes,
  // so the dimmed background behind them showed the wrong list instead of
  // Daily Activity.
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [openAccountId, setOpenAccountId] = useState<Id<"accounts"> | null>(null);

  const items: ActivityItem[] = !data ? [] : [
    ...data.newDeals.map((d) => ({ time: d.createdAt, type: "New Property", desc: d.label, kind: "deal" as const, id: d.id })),
    ...data.newContacts.map((c) => ({ time: c.createdAt, type: "New Contact", desc: c.name, kind: "contact" as const, id: c.id })),
    ...data.newAccounts.map((a) => ({ time: a.createdAt, type: "New Account", desc: a.name, kind: "account" as const, id: a.id })),
    ...data.newTasks.map((t) => ({ time: t.createdAt, type: "Task", desc: t.desc })),
    ...data.contactNotes.map((n) => ({
      time: n.date, type: n.source ? `Note (${n.source})` : "Note", desc: `${n.contactName}: ${n.text}`,
      kind: "contact" as const, id: n.contactId,
    })),
    ...data.contactActivity.map((a) => ({
      time: a.date, type: a.type, desc: `${a.contactName}: ${a.note}`,
      kind: "contact" as const, id: a.contactId,
    })),
    ...data.accountNotes.map((n) => ({
      time: n.date, type: "Account Note", desc: `${n.accountName}: ${n.text}`,
      kind: "account" as const, id: n.accountId,
    })),
  ].sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="page-title">Daily Activity</h1>
          <p className="page-subtitle">Every note, call, email, task, property, contact, and account touched on a given day.</p>
        </div>
        <input type="date" className="input" style={{ maxWidth: "12rem" }} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      {!data ? null : items.length === 0 ? (
        <p className="text-sm text-slate-400">Nothing logged on this date.</p>
      ) : (
        <div className="crm-table-wrap">
          {items.map((it, i) => {
            const body = (
              <div className="flex items-baseline gap-2 mb-0.5">
                <span className="pill pill-slate">{it.type}</span>
                <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>{fmtDateTime(it.time)}</span>
              </div>
            );
            const content = (
              <div className="p-3" style={{ borderBottom: i === items.length - 1 ? "none" : "1px solid var(--border-soft)" }}>
                {body}
                <div className="text-sm">{it.desc}</div>
              </div>
            );
            return it.kind && it.id ? (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (it.kind === "deal") setOpenDealId(it.id as Id<"deals">);
                  else if (it.kind === "contact") setOpenContactId(it.id as Id<"contacts">);
                  else if (it.kind === "account") setOpenAccountId(it.id as Id<"accounts">);
                }}
                className="block w-full text-left hover:bg-slate-50"
              >
                {content}
              </button>
            ) : (
              <div key={i}>{content}</div>
            );
          })}
        </div>
      )}

      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {openAccountId && <CompanyDetailView id={openAccountId} onClose={() => setOpenAccountId(null)} />}
    </div>
  );
}
