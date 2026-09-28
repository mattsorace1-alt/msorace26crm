"use client";

import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState, useRef, useEffect } from "react";

type Message = {
  role: "user" | "assistant" | "error";
  text: string;
};

const EXAMPLE_QUESTIONS = [
  "Am I working on any Chipotles right now? Give me the history.",
  "Find likely buyers for an industrial single-tenant deal in California.",
  "Who should I follow up with this week?",
  "Which contacts am I tagged \"Mom & Pop Owner\" with in Texas?",
];

export default function AskPage() {
  const askAboutData = useAction(api.ai.askAboutData);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleAsk(question?: string) {
    const q = (question ?? input).trim();
    if (!q || loading) return;
    setMessages((m) => [...m, { role: "user", text: q }]);
    setInput("");
    setLoading(true);
    try {
      const answer = await askAboutData({ question: q });
      setMessages((m) => [...m, { role: "assistant", text: answer }]);
    } catch (err: any) {
      setMessages((m) => [
        ...m,
        { role: "error", text: err?.message || "Something went wrong asking that." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 56px)" }}>
      <div className="mb-4">
        <h1 className="page-title">Ask</h1>
        <p className="page-subtitle">
          Ask questions about your live data — contacts, accounts, properties, tasks, everything currently in the database.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden panel rounded-lg p-5 mb-4" style={{ minHeight: 0 }}>
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm" style={{ color: "var(--text-dim)" }}>
              Try one of these, or type your own question below.
            </p>
            <div className="flex flex-col gap-2 items-start">
              {EXAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => handleAsk(q)}
                  className="btn-secondary text-left"
                  style={{ maxWidth: "560px" }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-4">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "self-end" : "self-start"} style={{ maxWidth: "80%" }}>
              <div
                className="rounded-lg px-4 py-2.5 text-sm whitespace-pre-wrap"
                style={{
                  background:
                    m.role === "user" ? "var(--accent)" : m.role === "error" ? "#FEE2E2" : "var(--panel-2)",
                  color: m.role === "user" ? "#fff" : m.role === "error" ? "#991B1B" : "var(--text)",
                  marginLeft: m.role === "user" ? "auto" : undefined,
                }}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="self-start">
              <div className="rounded-lg px-4 py-2.5 text-sm" style={{ background: "var(--panel-2)", color: "var(--text-dim)" }}>
                Thinking…
              </div>
            </div>
          )}
        </div>
        <div ref={bottomRef} />
      </div>

      <div className="flex gap-2">
        <input
          className="input flex-1"
          placeholder="Ask about your contacts, accounts, properties, tasks…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleAsk();
          }}
          disabled={loading}
        />
        <button className="btn-primary" onClick={() => handleAsk()} disabled={loading || !input.trim()}>
          Ask
        </button>
      </div>
    </div>
  );
}
