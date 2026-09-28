"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import Link from "next/link";
import { withBack } from "@/components/BackLink";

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

type ActivityItem = { time: string; type: string; desc: string; href?: string };

export default function DailyActivityPage() {
  const [date, setDate] = useState(today());
  const { startISO, endISO } = localDayRange(date);
  const data = useQuery(api.dailyActivity.forDate, { startISO, endISO });

  const items: ActivityItem[] = !data ? [] : [
    ...data.newDeals.map((d) => ({ time: d.createdAt, type: "New Property", desc: d.label, href: withBack(`/properties?edit=${d.id}`, "/daily-activity") })),
    ...data.newContacts.map((c) => ({ time: c.createdAt, type: "New Contact", desc: c.name, href: withBack(`/contacts/${c.id}`, "/daily-activity") })),
    ...data.newAccounts.map((a) => ({ time: a.createdAt, type: "New Account", desc: a.name, href: withBack(`/companies/${a.id}`, "/daily-activity") })),
    ...data.newTasks.map((t) => ({ time: t.createdAt, type: "Task", desc: t.desc })),
    ...data.contactNotes.map((n) => ({
      time: n.date, type: n.source ? `Note (${n.source})` : "Note", desc: `${n.contactName}: ${n.text}`,
      href: withBack(`/contacts/${n.contactId}`, "/daily-activity"),
    })),
    ...data.contactActivity.map((a) => ({
      time: a.date, type: a.type, desc: `${a.contactName}: ${a.note}`,
      href: withBack(`/contacts/${a.contactId}`, "/daily-activity"),
    })),
    ...data.accountNotes.map((n) => ({
      time: n.date, type: "Account Note", desc: `${n.accountName}: ${n.text}`,
      href: withBack(`/companies/${n.accountId}`, "/daily-activity"),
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
            return it.href ? (
              <Link key={i} href={it.href} className="block hover:bg-slate-50">{content}</Link>
            ) : (
              <div key={i}>{content}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
