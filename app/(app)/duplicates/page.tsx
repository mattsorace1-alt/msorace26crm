"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import { Copy } from "lucide-react";

type Tab = "contacts" | "accounts";
type DupItem = { _id: string; name: string; companyName?: string; email?: string; phone?: string; website?: string };

export default function DuplicatesPage() {
  const [tab, setTab] = useState<Tab>("contacts");
  const contactGroups = useQuery(api.duplicates.contactDuplicates);
  const accountGroups = useQuery(api.duplicates.accountDuplicates);
  const dismissGroup = useMutation(api.duplicates.dismissDuplicateGroup);

  const groups = tab === "contacts" ? contactGroups : accountGroups;

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Duplicates</h1>
        <p className="page-subtitle">
          Records that share an email, phone, website, or name — found automatically, nothing sent anywhere. Review
          and fix each on its own record; dismissing just hides that exact group here.
        </p>
      </div>

      <div className="flex gap-1.5 mb-5">
        <button
          onClick={() => setTab("contacts")}
          className="pill"
          style={{
            background: tab === "contacts" ? "var(--accent)" : "var(--panel-2)",
            color: tab === "contacts" ? "#fff" : "var(--text-dim)",
            border: "1px solid var(--border)",
            cursor: "pointer",
            padding: "6px 14px",
          }}
        >
          Contacts {contactGroups ? `(${contactGroups.length})` : ""}
        </button>
        <button
          onClick={() => setTab("accounts")}
          className="pill"
          style={{
            background: tab === "accounts" ? "var(--accent)" : "var(--panel-2)",
            color: tab === "accounts" ? "#fff" : "var(--text-dim)",
            border: "1px solid var(--border)",
            cursor: "pointer",
            padding: "6px 14px",
          }}
        >
          Companies {accountGroups ? `(${accountGroups.length})` : ""}
        </button>
      </div>

      {groups === undefined ? (
        <p className="text-sm" style={{ color: "var(--text-dim)" }}>Checking for duplicates...</p>
      ) : groups.length === 0 ? (
        <EmptyState icon={Copy} message={`No likely duplicate ${tab === "contacts" ? "contacts" : "companies"} found.`} />
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <div key={g.key} className="panel p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex gap-1.5">
                  {g.reasons.map((r) => (
                    <span key={r} className="pill pill-amber">{r}</span>
                  ))}
                </div>
                <button
                  className="btn-text text-xs"
                  onClick={() => dismissGroup({ kind: tab === "contacts" ? "contact" : "account", key: g.key })}
                >
                  Not a duplicate — dismiss
                </button>
              </div>
              <div className="space-y-2">
                {(g.items as DupItem[]).map((item) => (
                  <Link
                    key={item._id}
                    href={tab === "contacts" ? `/contacts/${item._id}` : `/companies/${item._id}`}
                    className="flex items-center justify-between text-sm rounded-lg px-3 py-2 hover:underline"
                    style={{ background: "var(--panel-2)" }}
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="flex gap-3 text-xs" style={{ color: "var(--text-dim)" }}>
                      {tab === "contacts" ? (
                        <>
                          {item.companyName && <span>{item.companyName}</span>}
                          {item.email && <span>{item.email}</span>}
                          {item.phone && <span>{item.phone}</span>}
                        </>
                      ) : (
                        <>
                          {item.phone && <span>{item.phone}</span>}
                          {item.website && <span>{item.website}</span>}
                        </>
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
