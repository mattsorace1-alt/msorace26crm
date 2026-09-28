"use client";

import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import FilterMultiSelect from "@/components/FilterMultiSelect";
import { DEAL_STAGES, DEFAULT_TENANTS, DEFAULT_TAGS } from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { Sparkles } from "lucide-react";

const PropertyMap = dynamic(() => import("@/components/PropertyMap"), { ssr: false });
const GoogleDealsMap = dynamic(() => import("@/components/GoogleDealsMap"), { ssr: false });
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

const ACTIVE_EXCHANGE = "Active 1031 Exchange";
const UPCOMING_EXCHANGE = "Upcoming 1031 Exchange";
const STAGE_FILTER_OPTIONS = [...DEAL_STAGES, ACTIVE_EXCHANGE, UPCOMING_EXCHANGE];

type MapTab = "contacts" | "properties" | "tags";
const MAP_TABS: { key: MapTab; label: string }[] = [
  { key: "contacts", label: "Contacts" },
  { key: "properties", label: "Properties" },
  { key: "tags", label: "Contact Groups" },
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const deals = useQuery(api.deals.list);
  const contacts = useQuery(api.contacts.list);
  const companies = useQuery(api.accounts.list);
  const tasks = useQuery(api.tasks.list);
  const activeExchanges = useQuery(api.exchanges.list);
  const upcomingExchanges = useQuery(api.upcomingExchanges.list);

  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);
  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);

  const [mapTab, setMapTab] = useState<MapTab>("properties");
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [subtypeFilter, setSubtypeFilter] = useState<string[]>([]);
  const [tenantFilter, setTenantFilter] = useState<string[]>([]);
  const [propSearch, setPropSearch] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<string[]>([]);

  const openTasks = (tasks ?? []).filter((t) => !t.done);
  const activeDeals = (deals ?? []).filter((d) => !d.stage.startsWith("Under Contract"));

  const overdueOrDueToday = openTasks
    .filter((t) => t.due && t.due <= todayStr())
    .sort((a, b) => (a.due! < b.due! ? -1 : 1));

  useEffect(() => {
    if (!tasks || typeof window === "undefined" || !("Notification" in window)) return;
    const dueToday = openTasks.filter((t) => t.due === todayStr());
    if (!dueToday.length) return;

    function notify() {
      const key = `netLeaseCrm:notified:${todayStr()}`;
      const already: string[] = JSON.parse(localStorage.getItem(key) || "[]");
      const fresh = dueToday.filter((t) => !already.includes(t._id));
      if (!fresh.length) return;
      fresh.forEach((t) => new Notification("Task due today", { body: t.desc }));
      localStorage.setItem(key, JSON.stringify([...already, ...fresh.map((t) => t._id)]));
    }

    if (Notification.permission === "granted") {
      notify();
    } else if (Notification.permission !== "denied") {
      Notification.requestPermission().then((perm) => {
        if (perm === "granted") notify();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks]);

  // Stage filter also gates whether Active/Upcoming exchange pins show —
  // they're selectable values alongside the normal stages (rule).
  const showActiveExchanges = stageFilter.length === 0 || stageFilter.includes(ACTIVE_EXCHANGE);
  const showUpcomingExchanges = stageFilter.length === 0 || stageFilter.includes(UPCOMING_EXCHANGE);
  const stageOnlyFilter = stageFilter.filter((s) => s !== ACTIVE_EXCHANGE && s !== UPCOMING_EXCHANGE);
  const propSearchLower = propSearch.trim().toLowerCase();

  // Each map tab is its own layer — only one of properties/contacts plots
  // at a time, matching the tabbed source prototype.
  const filteredDeals = mapTab !== "properties" ? [] : (deals ?? []).filter((d) => {
    if (stageOnlyFilter.length && !stageOnlyFilter.includes(d.stage)) return false;
    if (typeFilter.length && !typeFilter.includes(d.propertyType ?? "")) return false;
    if (subtypeFilter.length && !subtypeFilter.includes(d.subtype ?? "")) return false;
    if (tenantFilter.length && !tenantFilter.includes(d.tenant ?? "")) return false;
    if (propSearchLower && ![d.property, d.tenant, d.address, d.city, d.state, d.zip].filter(Boolean).join(" ").toLowerCase().includes(propSearchLower)) return false;
    return true;
  });

  const exchangePoints = mapTab !== "properties" ? [] : [
    ...(showActiveExchanges ? (activeExchanges ?? []).map((e) => ({
      _id: e._id, lat: e.lat, lng: e.lng, label: e.contactName || e.relinquishedProperty || "Active Exchange", kind: "active" as const,
    })) : []),
    ...(showUpcomingExchanges ? (upcomingExchanges ?? []).map((e) => ({
      _id: e._id, lat: e.lat, lng: e.lng, label: e.contactName || e.property || "Upcoming Exchange", kind: "upcoming" as const,
    })) : []),
  ];

  const contactSearchLower = contactSearch.trim().toLowerCase();
  const filteredContacts = mapTab === "contacts"
    ? (contacts ?? []).filter((c) => !contactSearchLower || [c.name, c.companyName, c.city, c.state].filter(Boolean).join(" ").toLowerCase().includes(contactSearchLower))
    : mapTab === "tags"
    ? (contacts ?? []).filter((c) => groupFilter.length === 0 || (c.tags ?? []).some((t) => groupFilter.includes(t)))
    : [];
  const contactPoints = filteredContacts.map((c) => ({ _id: c._id, lat: c.lat, lng: c.lng, name: c.name }));

  const anyPropertyFilterActive = stageFilter.length + typeFilter.length + subtypeFilter.length + tenantFilter.length > 0 || propSearch.trim().length > 0;
  const mapLocatedCount = mapTab === "properties"
    ? filteredDeals.filter((d) => typeof d.lat === "number").length
    : filteredContacts.filter((c) => typeof c.lat === "number").length;
  const mapTotalCount = mapTab === "properties" ? (deals ?? []).length : filteredContacts.length;

  return (
    <div>
      <h1 className="page-title mb-1">Dashboard</h1>
      <p className="page-subtitle mb-6">
        Properties are geocoded automatically from city/state when you save them.
      </p>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <StatCard label="Active properties" value={activeDeals.length} href="/properties" />
        <StatCard label="Contacts" value={(contacts ?? []).length} href="/contacts" />
        <StatCard label="Companies" value={(companies ?? []).length} href="/companies" />
        <StatCard label="Open tasks" value={openTasks.length} href="/tasks" />
      </div>

      {overdueOrDueToday.length > 0 && (
        <div className="panel p-4 mb-6" style={{ background: "#F5E8D3", borderColor: "#E6CFA0" }}>
          <h2 className="font-semibold mb-2" style={{ color: "#7A4E12" }}>Due today & overdue ({overdueOrDueToday.length})</h2>
          <div className="space-y-1">
            {overdueOrDueToday.map((t) => (
              <Link key={t._id} href="/tasks" className="flex justify-between text-sm hover:underline">
                <span style={{ color: "#7A4E12" }}>{t.desc}</span>
                <span className={t.due! < todayStr() ? "font-medium" : ""} style={{ color: t.due! < todayStr() ? "#A3352E" : "#96601A" }}>
                  {t.due}{t.dueTime ? ` at ${t.dueTime}` : ""}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <MorningDigest />
      <WeeklyRecap />

      <div className="panel p-4 mb-8">
        <h2 className="font-semibold mb-3">Map</h2>

        <div className="flex gap-1 mb-4" style={{ borderBottom: "1px solid var(--border-soft)" }}>
          {MAP_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => { setMapTab(tab.key); setSelectedMapId(null); }}
              className="px-3 py-2 text-sm font-medium"
              style={{
                borderBottom: mapTab === tab.key ? "2px solid var(--accent)" : "2px solid transparent",
                color: mapTab === tab.key ? "var(--text)" : "var(--text-dim)",
                marginBottom: -1,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mapTab === "properties" && (
          <div className="flex items-center gap-2 flex-wrap mb-4">
            <FilterMultiSelect label="Stage" values={stageFilter} options={STAGE_FILTER_OPTIONS} onChange={setStageFilter} />
            <FilterMultiSelect label="Property Type" values={typeFilter} options={typeOptions} onChange={setTypeFilter} />
            <FilterMultiSelect label="Subtype" values={subtypeFilter} options={subtypeOptions} onChange={setSubtypeFilter} />
            <FilterMultiSelect label="Tenant" values={tenantFilter} options={tenantOptions} onChange={setTenantFilter} />
            <input
              className="input" style={{ width: "16rem" }}
              placeholder="Filter by property, tenant, address..."
              value={propSearch}
              onChange={(e) => setPropSearch(e.target.value)}
            />
            {anyPropertyFilterActive && (
              <button className="btn-text" onClick={() => { setStageFilter([]); setTypeFilter([]); setSubtypeFilter([]); setTenantFilter([]); setPropSearch(""); }}>
                Clear all
              </button>
            )}
          </div>
        )}

        {mapTab === "contacts" && (
          <div className="mb-4">
            <input
              className="input" style={{ width: "20rem" }}
              placeholder="Filter by name, account, location..."
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
            />
          </div>
        )}

        {mapTab === "tags" && (
          <div className="mb-4">
            {groupFilter.length > 0 && (
              <button className="btn-text text-xs mb-2" onClick={() => setGroupFilter([])}>Clear ({groupFilter.length})</button>
            )}
            <div className="flex flex-wrap gap-1.5">
              {tagOptions.map((tag) => {
                const active = groupFilter.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setGroupFilter((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))}
                    className={active ? "pill pill-blue" : "pill pill-slate"}
                    style={{ border: "none", cursor: "pointer", fontFamily: "inherit" }}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!deals ? (
          <div className="h-[420px] flex items-center justify-center" style={{ color: "var(--text-dimmer)" }}>Loading map...</div>
        ) : GOOGLE_MAPS_KEY ? (
          <GoogleDealsMap deals={filteredDeals} exchanges={exchangePoints} contacts={contactPoints} selectedId={selectedMapId} />
        ) : (
          <PropertyMap deals={filteredDeals} exchanges={exchangePoints} contacts={contactPoints} selectedId={selectedMapId} />
        )}
        <div className="flex items-center gap-4 mt-2 mb-4 flex-wrap text-xs" style={{ color: "var(--text-dimmer)" }}>
          {mapTab === "properties" ? (
            <>
              <span>{mapLocatedCount} of {mapTotalCount} properties located.</span>
              <LegendDot color="#7C3AED" label="Active 1031 Exchange" />
              <LegendDot color="#EA580C" label="Upcoming 1031 Exchange" />
            </>
          ) : (
            <span>{mapLocatedCount} of {mapTotalCount} contacts located.</span>
          )}
        </div>

        <div className="map-list-head">
          {mapTab === "properties"
            ? `${filteredDeals.length} ${filteredDeals.length === 1 ? "property" : "properties"}`
            : `${filteredContacts.length} ${filteredContacts.length === 1 ? "contact" : "contacts"}`}
        </div>
        <div className="map-list">
          {mapTab === "properties" && filteredDeals.map((d) => (
            <div
              key={d._id}
              className="map-list-item"
              style={selectedMapId === d._id ? { borderColor: "var(--accent)", background: "var(--panel-2)" } : undefined}
              onClick={() => setSelectedMapId(d._id)}
              title="Click to zoom the map to this property"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="n truncate">{d.tenant || "Untitled"} - {d.address || "No address"}</div>
                  <div className="l truncate">{[d.stage, d.property].filter(Boolean).join(" · ")}</div>
                </div>
                <Link
                  href={`/properties?edit=${d._id}`}
                  className="text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ color: "var(--accent)" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  View &rarr;
                </Link>
              </div>
            </div>
          ))}
          {mapTab === "properties" && filteredDeals.length === 0 && (
            <div className="map-list-empty">No properties match these filters.</div>
          )}
          {mapTab !== "properties" && filteredContacts.map((c) => (
            <div
              key={c._id}
              className="map-list-item"
              style={selectedMapId === c._id ? { borderColor: "var(--accent)", background: "var(--panel-2)" } : undefined}
              onClick={() => setSelectedMapId(c._id)}
              title="Click to zoom the map to this contact"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="n truncate">{c.name}</div>
                  <div className="l truncate">{[c.companyName, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</div>
                </div>
                <Link
                  href={`/contacts/${c._id}`}
                  className="text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ color: "var(--accent)" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  View &rarr;
                </Link>
              </div>
            </div>
          ))}
          {mapTab !== "properties" && filteredContacts.length === 0 && (
            <div className="map-list-empty">No contacts match these filters.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function MorningDigest() {
  const digest = useQuery(api.dashboard.digest);
  const summarize = useAction(api.ai.summarizeDigest);
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!digest) return null;
  const hasAnything = digest.dueThisWeek.length > 0 || digest.quietContacts.length > 0 || digest.atRiskListings.length > 0 || digest.atRiskExchanges.length > 0;
  if (!hasAnything) return null;

  async function handleSummarize() {
    setLoading(true);
    setError("");
    setSummary(null);
    try {
      setSummary(await summarize({}));
    } catch (err: any) {
      setError(err?.message ?? "Couldn't generate a summary.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel p-4 mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold">Morning digest</h2>
        <button className="btn-secondary text-xs flex items-center gap-1.5" onClick={handleSummarize} disabled={loading}>
          <Sparkles size={13} /> {loading ? "Summarizing…" : "Summarize"}
        </button>
      </div>

      {error && <p className="text-sm mb-3" style={{ color: "#C0392B" }}>{error}</p>}
      {summary && (
        <p className="text-sm mb-4 p-3 rounded-md" style={{ background: "var(--panel-2)", color: "var(--text)" }}>
          {summary}
        </p>
      )}

      <div className="grid grid-cols-4 gap-4">
        <DigestColumn title={`Due this week (${digest.dueThisWeek.length})`} empty="Nothing due in the next 7 days.">
          {digest.dueThisWeek.slice(0, 6).map((t) => (
            <Link key={t._id} href="/tasks" className="flex justify-between text-sm hover:underline">
              <span className="truncate">{t.desc}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>{t.due}</span>
            </Link>
          ))}
        </DigestColumn>

        <DigestColumn title={`Gone quiet 60+ days (${digest.quietContacts.length})`} empty="Everyone's been contacted recently.">
          {digest.quietContacts.slice(0, 6).map((c) => (
            <Link key={c._id} href={`/contacts/${c._id}`} className="flex justify-between text-sm hover:underline">
              <span className="truncate">{c.name}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>
                {c.daysSinceContact === null ? "never" : `${c.daysSinceContact}d`}
              </span>
            </Link>
          ))}
        </DigestColumn>

        <DigestColumn title={`Listings at risk (${digest.atRiskListings.length})`} empty="No listings expiring soon with zero buyer activity.">
          {digest.atRiskListings.slice(0, 6).map((d) => (
            <Link key={d._id} href={`/properties?edit=${d._id}`} className="flex justify-between text-sm hover:underline">
              <span className="truncate">{d.label}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>{d.listingExpiration}</span>
            </Link>
          ))}
        </DigestColumn>

        <DigestColumn title={`1031s at risk (${digest.atRiskExchanges.length})`} empty="No exchanges close to missing a deadline.">
          {digest.atRiskExchanges.slice(0, 6).map((e) => (
            <Link key={e._id} href="/exchanges" className="flex flex-col text-sm hover:underline" title={e.reason}>
              <span className="truncate">{e.contactName || "Exchange"}</span>
              <span className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{e.reason}</span>
            </Link>
          ))}
        </DigestColumn>
      </div>
    </div>
  );
}

function DigestColumn({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <div>
      <div className="text-xs font-semibold mb-2" style={{ color: "var(--text-dim)" }}>{title}</div>
      <div className="space-y-1.5">
        {hasChildren ? children : <p className="text-xs text-slate-400">{empty}</p>}
      </div>
    </div>
  );
}

function WeeklyRecap() {
  const recap = useQuery(api.dashboard.weeklyRecap);
  const summarize = useAction(api.ai.summarizeWeeklyRecap);
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!recap) return null;
  const total =
    recap.newProperties.length + recap.bovsSent.length + recap.callsLogged + recap.emailsLogged +
    recap.newBuyerNeeds.length + recap.newExchangesCount + recap.newUpcomingCount;

  async function handleSummarize() {
    setLoading(true);
    setError("");
    setSummary(null);
    try {
      setSummary(await summarize({}));
    } catch (err: any) {
      setError(err?.message ?? "Couldn't generate a summary.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel p-4 mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold">This week</h2>
        <button className="btn-secondary text-xs flex items-center gap-1.5" onClick={handleSummarize} disabled={loading}>
          <Sparkles size={13} /> {loading ? "Summarizing…" : "Summarize"}
        </button>
      </div>

      {error && <p className="text-sm mb-3" style={{ color: "#C0392B" }}>{error}</p>}
      {summary && (
        <p className="text-sm mb-4 p-3 rounded-md" style={{ background: "var(--panel-2)", color: "var(--text)" }}>
          {summary}
        </p>
      )}

      {total === 0 ? (
        <p className="text-sm text-slate-400">Nothing logged in the last 7 days.</p>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          <DigestColumn title={`New properties (${recap.newProperties.length})`} empty="None.">
            {recap.newProperties.slice(0, 6).map((d) => (
              <Link key={d._id} href={`/properties?edit=${d._id}`} className="block text-sm hover:underline truncate">
                {d.label}
              </Link>
            ))}
          </DigestColumn>

          <DigestColumn title={`BOVs sent (${recap.bovsSent.length})`} empty="None.">
            {recap.bovsSent.slice(0, 6).map((b) => (
              <Link key={b._id} href={`/properties?edit=${b.dealId}`} className="block text-sm hover:underline truncate">
                {b.label}
              </Link>
            ))}
          </DigestColumn>

          <DigestColumn title={`New buyer needs (${recap.newBuyerNeeds.length})`} empty="None.">
            {recap.newBuyerNeeds.slice(0, 6).map((b) => (
              <Link key={b._id} href="/buyer-needs" className="block text-sm hover:underline truncate">
                {b.contactName || "Buyer need"}
              </Link>
            ))}
          </DigestColumn>

          <DigestColumn title="Activity logged" empty="None.">
            <div className="text-sm">{recap.callsLogged} calls</div>
            <div className="text-sm">{recap.emailsLogged} emails</div>
            <div className="text-sm">{recap.newExchangesCount} new active exchanges</div>
            <div className="text-sm">{recap.newUpcomingCount} new upcoming exchanges</div>
          </DigestColumn>
        </div>
      )}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span style={{ width: 8, height: 8, borderRadius: 999, background: color, display: "inline-block" }} />
      {label}
    </span>
  );
}

function StatCard({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="stat-card block">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </Link>
  );
}
