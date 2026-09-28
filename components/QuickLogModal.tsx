"use client";

import { useAction, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import Modal from "./Modal";
import { Sparkles } from "lucide-react";

type LogEntry = { kind: "Call" | "Email" | "Note"; subject?: string; text: string };
type BuyerNeedUpdate = { propertyTypes?: string[]; geography?: string[]; buyerNeedText?: string };
type FollowUpTask = { desc: string; due: string };
type Proposal = { logEntry?: LogEntry; buyerNeedUpdate?: BuyerNeedUpdate; followUpTask?: FollowUpTask };

export default function QuickLogModal({
  open, onClose, contactId,
}: { open: boolean; onClose: () => void; contactId: Id<"contacts"> }) {
  const parseQuickLog = useAction(api.ai.parseQuickLog);
  const addNote = useMutation(api.contacts.addNote);
  const addActivity = useMutation(api.contacts.addActivity);
  const upsertBuyerNeed = useMutation(api.buyerNeeds.upsertForContact);
  const createTask = useMutation(api.tasks.create);

  const [text, setText] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [includeLog, setIncludeLog] = useState(true);
  const [includeBuyerNeed, setIncludeBuyerNeed] = useState(true);
  const [includeTask, setIncludeTask] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");

  function reset() {
    setText("");
    setProposal(null);
    setIncludeLog(true);
    setIncludeBuyerNeed(true);
    setIncludeTask(true);
    setError("");
  }
  function close() {
    reset();
    onClose();
  }

  async function handleParse() {
    setParsing(true);
    setError("");
    try {
      const result: Proposal = await parseQuickLog({ contactId, text });
      setProposal(result);
      setIncludeLog(!!result.logEntry);
      setIncludeBuyerNeed(!!result.buyerNeedUpdate);
      setIncludeTask(!!result.followUpTask);
    } catch (err: any) {
      setError(err?.message ?? "Couldn't parse that — try again.");
    } finally {
      setParsing(false);
    }
  }

  async function handleApply() {
    if (!proposal) return;
    setApplying(true);
    try {
      if (includeLog && proposal.logEntry) {
        const { kind, subject, text: logText } = proposal.logEntry;
        if (kind === "Note") await addNote({ id: contactId, subject, text: logText });
        else await addActivity({ id: contactId, type: kind, subject, note: logText });
      }
      if (includeBuyerNeed && proposal.buyerNeedUpdate) {
        await upsertBuyerNeed({ contactId, ...proposal.buyerNeedUpdate });
      }
      if (includeTask && proposal.followUpTask) {
        await createTask({ desc: proposal.followUpTask.desc, due: proposal.followUpTask.due, priority: "Medium", contactId });
      }
      close();
    } finally {
      setApplying(false);
    }
  }

  return (
    <Modal open={open} onClose={close} title="Quick log (AI)" wide>
      <div className="space-y-3">
        {!proposal ? (
          <>
            <label className="field-label">Paste or type raw notes</label>
            <textarea
              className="input"
              rows={5}
              autoFocus
              placeholder='e.g. "Talked to Sarah today, she wants industrial in TX under $5M at 7% cap, follow up in 2 weeks"'
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {error && <p className="text-sm" style={{ color: "#C0392B" }}>{error}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={close}>Cancel</button>
              <button className="btn-primary flex items-center gap-1.5" onClick={handleParse} disabled={parsing || !text.trim()}>
                <Sparkles size={14} /> {parsing ? "Parsing…" : "Parse"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs" style={{ color: "var(--text-dimmer)" }}>Review before applying — edit anything, or uncheck what you don&apos;t want.</p>

            {proposal.logEntry && (
              <div className="panel p-3">
                <label className="flex items-center gap-2 text-sm font-medium mb-2">
                  <input type="checkbox" checked={includeLog} onChange={(e) => setIncludeLog(e.target.checked)} />
                  Log {proposal.logEntry.kind.toLowerCase()}
                </label>
                <input
                  className="input mb-2"
                  value={proposal.logEntry.subject ?? ""}
                  placeholder="Subject"
                  onChange={(e) => setProposal((p) => (p && p.logEntry ? { ...p, logEntry: { ...p.logEntry, subject: e.target.value } } : p))}
                />
                <textarea
                  className="input"
                  rows={3}
                  value={proposal.logEntry.text}
                  onChange={(e) => setProposal((p) => (p && p.logEntry ? { ...p, logEntry: { ...p.logEntry, text: e.target.value } } : p))}
                />
              </div>
            )}

            {proposal.buyerNeedUpdate && (
              <div className="panel p-3">
                <label className="flex items-center gap-2 text-sm font-medium mb-2">
                  <input type="checkbox" checked={includeBuyerNeed} onChange={(e) => setIncludeBuyerNeed(e.target.checked)} />
                  Update buyer need
                </label>
                <div className="text-sm mb-2">
                  <span className="text-xs" style={{ color: "var(--text-dim)" }}>Types: </span>
                  {(proposal.buyerNeedUpdate.propertyTypes ?? []).join(", ") || "—"}
                  <span className="text-xs ml-3" style={{ color: "var(--text-dim)" }}>Geography: </span>
                  {(proposal.buyerNeedUpdate.geography ?? []).join(", ") || "—"}
                </div>
                <textarea
                  className="input"
                  rows={2}
                  value={proposal.buyerNeedUpdate.buyerNeedText ?? ""}
                  onChange={(e) => setProposal((p) => (p && p.buyerNeedUpdate ? { ...p, buyerNeedUpdate: { ...p.buyerNeedUpdate, buyerNeedText: e.target.value } } : p))}
                />
              </div>
            )}

            {proposal.followUpTask && (
              <div className="panel p-3">
                <label className="flex items-center gap-2 text-sm font-medium mb-2">
                  <input type="checkbox" checked={includeTask} onChange={(e) => setIncludeTask(e.target.checked)} />
                  Create follow-up task
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    className="input"
                    value={proposal.followUpTask.desc}
                    onChange={(e) => setProposal((p) => (p && p.followUpTask ? { ...p, followUpTask: { ...p.followUpTask, desc: e.target.value } } : p))}
                  />
                  <input
                    type="date"
                    className="input"
                    value={proposal.followUpTask.due}
                    onChange={(e) => setProposal((p) => (p && p.followUpTask ? { ...p, followUpTask: { ...p.followUpTask, due: e.target.value } } : p))}
                  />
                </div>
              </div>
            )}

            {!proposal.logEntry && !proposal.buyerNeedUpdate && !proposal.followUpTask && (
              <p className="text-sm text-slate-400">Nothing actionable found in that text.</p>
            )}

            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setProposal(null)}>Back</button>
              <button className="btn-primary" onClick={handleApply} disabled={applying}>
                {applying ? "Applying…" : "Apply"}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
