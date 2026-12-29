"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError("Wrong password.");
        setLoading(false);
        return;
      }
      router.replace(params.get("next") || "/");
      router.refresh();
    } catch {
      setError("Something went wrong — try again.");
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: "var(--bg, #f4f5f4)" }}
    >
      <form
        onSubmit={handleSubmit}
        className="rounded-xl p-8 w-full"
        style={{ maxWidth: "24rem", background: "var(--panel, #fff)", boxShadow: "0 24px 60px rgba(15,33,53,0.12)" }}
      >
        <h1 className="text-lg font-semibold mb-1" style={{ color: "var(--text)" }}>
          Net Lease · CRM
        </h1>
        <p className="text-sm mb-5" style={{ color: "var(--text-dim)" }}>Enter the password to continue.</p>
        <input
          type="password"
          autoFocus
          className="input mb-3"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="text-sm mb-3" style={{ color: "var(--danger-text)" }}>{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={loading || !password}>
          {loading ? "Checking…" : "Enter"}
        </button>
      </form>
    </div>
  );
}
