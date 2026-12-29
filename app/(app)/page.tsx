"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState, useRef } from "react";
import Modal from "@/components/Modal";
import EditTaskModal from "@/components/EditTaskModal";
import FilterMultiSelect from "@/components/FilterMultiSelect";
import { DEAL_STAGES, DEFAULT_TENANTS, DEFAULT_TAGS } from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";
import { dealTitle } from "@/lib/dealDisplay";
import WorkspaceBanner from "@/components/WorkspaceBanner";
import ContactDetailView from "@/components/ContactDetailView";
import CompanyDetailView from "@/components/CompanyDetailView";
import { EditPropertyPanel } from "@/app/(app)/properties/page";
import { useAutoPinOnCreate } from "@/lib/useAutoPinOnCreate";
import { nominatimReverse, formatReverseAddress } from "@/lib/nominatim";
import { fmtTime } from "@/lib/time";

const PropertyMap = dynamic(() => import("@/components/PropertyMap"), { ssr: false });
const GoogleDealsMap = dynamic(() => import("@/components/GoogleDealsMap"), { ssr: false });
const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

const ACTIVE_EXCHANGE = "Active 1031 Exchange";
const UPCOMING_EXCHANGE = "Upcoming 1031 Exchange";
const STAGE_FILTER_OPTIONS = [...DEAL_STAGES, ACTIVE_EXCHANGE, UPCOMING_EXCHANGE];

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
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const createTask = useMutation(api.tasks.create);
  const updateTask = useMutation(api.tasks.update);
  const toggleTaskDone = useMutation(api.tasks.toggleDone);
  const autoPin = useAutoPinOnCreate();

  const typeOptions = useMasterList("propertyTypes", []);
  const subtypeOptions = useMasterList("subtypes", []);
  const tenantOptions = useMasterList("tenants", DEFAULT_TENANTS);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);

  // Properties and contacts are independent layers, not exclusive tabs — you
  // can turn either or both on, and the contact-group filter narrows
  // whichever contacts are showing regardless of what properties are doing.
  const [showProperties, setShowProperties] = useState(true);
  const [showContacts, setShowContacts] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [subtypeFilter, setSubtypeFilter] = useState<string[]>([]);
  const [tenantFilter, setTenantFilter] = useState<string[]>([]);
  const [propSearch, setPropSearch] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  // Persisted in sessionStorage, same as the Contacts page's own tag
  // filter — clicking a contact pin/link off the dashboard is a full
  // route unmount, so plain component state would reset on the way back.
  // Read in an effect, not the useState initializer — the initializer also
  // runs during SSR (no sessionStorage there), which caused a
  // server/client hydration mismatch whenever a filter was selected.
  const [groupFilter, setGroupFilter] = useState<string[]>([]);
  const skipNextGroupFilterWrite = useRef(true);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("dashboardGroupFilter");
      if (raw) setGroupFilter(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    if (skipNextGroupFilterWrite.current) {
      skipNextGroupFilterWrite.current = false;
      return;
    }
    try {
      sessionStorage.setItem("dashboardGroupFilter", JSON.stringify(groupFilter));
    } catch {}
  }, [groupFilter]);
  const [showAllDue, setShowAllDue] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<Id<"tasks"> | null>(null);
  // Embedded, not a route navigation (see ContactDetailView/
  // CompanyDetailView/EditPropertyPanel) — these links used to jump to
  // /contacts/[id], /companies/[id], or /properties?edit=X, each a real
  // page change, so the dimmed background behind them showed that
  // unrelated list instead of the Dashboard you were on.
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [openAccountId, setOpenAccountId] = useState<Id<"accounts"> | null>(null);
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);

  // When a workspace is active, every stat/list/map layer below narrows to
  // strictly what's pinned to it — on top of whatever filters the user also
  // has selected — rather than a fuzzy text/tenant/state match that could
  // surface something unrelated the broker never actually added to it.
  const wsReasonByTask = new Map<string, string>();
  const wsDeals = activeWorkspace ? (deals ?? []).filter((d) => (activeWorkspace.pinnedDealIds ?? []).includes(d._id)) : (deals ?? []);
  const wsContacts = activeWorkspace
    ? (contacts ?? []).filter((c) => (activeWorkspace.pinnedContactIds ?? []).includes(c._id))
    : (contacts ?? []);
  const wsCompanies = activeWorkspace
    ? (companies ?? []).filter((a) => (activeWorkspace.pinnedAccountIds ?? []).includes(a._id))
    : (companies ?? []);
  const wsTasks = activeWorkspace
    ? (tasks ?? []).filter((t) => {
        const pinned = (activeWorkspace.pinnedTaskIds ?? []).includes(t._id);
        if (pinned) wsReasonByTask.set(t._id, "Pinned");
        return pinned;
      })
    : (tasks ?? []);

  const openTasks = wsTasks.filter((t) => !t.done);
  const activeDeals = wsDeals.filter((d) => !d.stage.startsWith("Under Contract"));

  const overdueOrDueToday = openTasks
    .filter((t) => t.due && t.due <= todayStr())
    .sort((a, b) => (a.due! < b.due! ? -1 : 1));

  function linkedFor(t: { contactId?: Id<"contacts">; accountId?: Id<"accounts"> }) {
    const contact = t.contactId ? (contacts ?? []).find((c) => c._id === t.contactId) : undefined;
    if (contact) return { name: contact.name, sub: contact.companyName, kind: "contact" as const, id: contact._id };
    const account = t.accountId ? (companies ?? []).find((a) => a._id === t.accountId) : undefined;
    if (account) return { name: account.name, sub: undefined, kind: "account" as const, id: account._id };
    return null;
  }

  // A site flagged off the map only has lat/lng at the moment it's
  // created — this looks up the actual street address (free, via
  // OpenStreetMap) so the task is immediately readable as a real place
  // instead of raw coordinates. Whatever note the user typed, if any,
  // goes in the task's notes rather than overwriting the address.
  async function createFlaggedTask(p: { lat: number; lng: number; desc: string }) {
    const geo = await nominatimReverse(p.lat, p.lng);
    const address = geo.ok ? formatReverseAddress(geo.result) : "Flagged location (address lookup failed)";
    const id = await createTask({ desc: address, notes: p.desc || undefined, priority: "Medium", lat: p.lat, lng: p.lng });
    autoPin("task", id);
  }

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

  // Properties and contacts are independent layers — either, both, or
  // neither can be on at once, and each plots (or doesn't) regardless of
  // the other's state.
  const filteredDeals = !showProperties ? [] : wsDeals.filter((d) => {
    if (stageOnlyFilter.length && !stageOnlyFilter.includes(d.stage)) return false;
    if (typeFilter.length && !typeFilter.includes(d.propertyType ?? "")) return false;
    if (subtypeFilter.length && !subtypeFilter.includes(d.subtype ?? "")) return false;
    if (tenantFilter.length && !tenantFilter.includes(d.tenant ?? "")) return false;
    if (propSearchLower && ![d.property, d.tenant, d.address, d.city, d.state, d.zip].filter(Boolean).join(" ").toLowerCase().includes(propSearchLower)) return false;
    return true;
  });

  const exchangePoints = !showProperties ? [] : [
    ...(showActiveExchanges ? (activeExchanges ?? []).map((e) => ({
      _id: e._id, lat: e.lat, lng: e.lng, label: e.contactName || e.relinquishedProperty || "Active Exchange", kind: "active" as const,
    })) : []),
    ...(showUpcomingExchanges ? (upcomingExchanges ?? []).map((e) => ({
      _id: e._id, lat: e.lat, lng: e.lng, label: e.contactName || e.property || "Upcoming Exchange", kind: "upcoming" as const,
    })) : []),
  ];

  // Contact-group filter always applies alongside the search box whenever
  // the contacts layer is on — not a separate mode.
  const contactSearchLower = contactSearch.trim().toLowerCase();
  const filteredContacts = !showContacts ? [] : wsContacts.filter((c) => {
    if (contactSearchLower && ![c.name, c.companyName, c.city, c.state].filter(Boolean).join(" ").toLowerCase().includes(contactSearchLower)) return false;
    if (groupFilter.length > 0 && !(c.tags ?? []).some((t) => groupFilter.includes(t))) return false;
    return true;
  });
  const contactPoints = filteredContacts.map((c) => ({ _id: c._id, lat: c.lat, lng: c.lng, name: c.name }));

  // Sites flagged straight from the map — not real property records yet,
  // just a "come back to this" marker. Hidden once marked done (converted
  // or dismissed) rather than deleted, so they still show up in Tasks' Done
  // history.
  const flagPoints = (wsTasks ?? [])
    .filter((t) => !t.done && typeof t.lat === "number" && typeof t.lng === "number")
    .map((t) => ({ _id: t._id, lat: t.lat as number, lng: t.lng as number, desc: t.desc }));

  const anyPropertyFilterActive = stageFilter.length + typeFilter.length + subtypeFilter.length + tenantFilter.length > 0 || propSearch.trim().length > 0;
  const propertyLocatedCount = filteredDeals.filter((d) => typeof d.lat === "number").length;
  const contactLocatedCount = filteredContacts.filter((c) => typeof c.lat === "number").length;

  // For EditTaskModal, opened directly from a Due today & overdue row
  // instead of navigating away to edit a task.
  const dealItems = (deals ?? []).map((d) => ({ id: d._id, name: `${dealTitle(d)} - ${d.address || ""}` }));
  const contactItems = (contacts ?? []).map((c) => ({ id: c._id, name: c.name, sub: c.companyName }));
  const companyItems = (companies ?? []).map((c) => ({ id: c._id, name: c.name }));

  const DUE_PREVIEW_COUNT = 10;
  // Shared by the panel's truncated preview and the "See all" modal so the
  // two never drift out of sync with each other.
  function dueRow(t: (typeof overdueOrDueToday)[number]) {
    const isPastDue = t.due! < todayStr();
    const linked = linkedFor(t);
    return (
      <div
        key={t._id}
        className="flex items-center justify-between text-sm gap-3 rounded-lg px-4 py-3"
        style={{ background: "#FFFFFF", border: "1px solid #E6CFA0" }}
      >
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-baseline gap-2 min-w-0">
            <button type="button" onClick={() => setEditingTaskId(t._id)} className="hover:underline truncate text-left" style={{ color: "var(--chip-amber-text)" }}>{t.desc}</button>
            {linked && (
              <button
                type="button"
                onClick={() => (linked.kind === "contact" ? setOpenContactId(linked.id) : setOpenAccountId(linked.id))}
                className="hover:underline shrink-0 text-xs pl-2"
                style={{ color: "var(--chip-amber-text)", borderLeft: "1px solid var(--border)" }}
              >
                {linked.name}
              </button>
            )}
          </span>
          {activeWorkspace && wsReasonByTask.get(t._id) && (
            <div className="text-xs truncate" style={{ color: "var(--chip-amber-text)" }}>{wsReasonByTask.get(t._id)}</div>
          )}
        </div>
        <div className="shrink-0 flex items-center gap-1">
          <input
            type="date"
            value={t.due ?? ""}
            onChange={(e) => updateTask({ id: t._id, due: e.target.value || undefined })}
            className={`text-xs px-2 py-0.5 rounded border-0 bg-transparent ${isPastDue ? "font-semibold" : ""}`}
            style={isPastDue ? { color: "var(--chip-red-text)", background: "var(--chip-red-bg)" } : { color: "var(--chip-amber-text)" }}
          />
          {t.dueTime && <span className="text-xs" style={{ color: "var(--chip-amber-text)" }}>at {fmtTime(t.dueTime)}</span>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title mb-1">Dashboard</h1>
      <p className="page-subtitle mb-6">
        Properties are geocoded automatically from city/state when you save them.
      </p>

      <WorkspaceBanner workspace={activeWorkspace} note="stats, map, and tasks below are narrowed to it." />

      <div className="grid grid-cols-4 gap-4 mb-6">
        <StatCard label="Active properties" value={activeDeals.length} href="/properties" />
        <StatCard label="Contacts" value={wsContacts.length} href="/contacts" />
        <StatCard label="Companies" value={wsCompanies.length} href="/companies" />
        <StatCard label="Open tasks" value={openTasks.length} href="/tasks" />
      </div>

      <WeeklyRecap />

      {overdueOrDueToday.length > 0 && (
        <div className="panel p-4 mb-6" style={{ background: "var(--chip-amber-bg)", borderColor: "var(--chip-amber-text)" }}>
          <h2 className="font-semibold mb-3" style={{ color: "var(--chip-amber-text)" }}>Due today & overdue ({overdueOrDueToday.length})</h2>
          <div className="space-y-2">
            {overdueOrDueToday.slice(0, DUE_PREVIEW_COUNT).map(dueRow)}
          </div>
          {overdueOrDueToday.length > DUE_PREVIEW_COUNT && (
            <button
              type="button"
              className="text-sm font-semibold mt-3 hover:underline"
              style={{ color: "var(--chip-amber-text)" }}
              onClick={() => setShowAllDue(true)}
            >
              See all {overdueOrDueToday.length} &rarr;
            </button>
          )}
        </div>
      )}

      <Modal open={showAllDue} onClose={() => setShowAllDue(false)} title={`Due today & overdue (${overdueOrDueToday.length})`} wide>
        <div className="space-y-2" style={{ maxHeight: "70vh", overflowY: "auto" }}>
          {overdueOrDueToday.map(dueRow)}
        </div>
      </Modal>

      <EditTaskModal
        task={(tasks ?? []).find((t) => t._id === editingTaskId) ?? null}
        onClose={() => setEditingTaskId(null)}
        dealItems={dealItems}
        contactItems={contactItems}
        companyItems={companyItems}
      />

      <MorningDigest />

      <div className="panel p-4 mb-8">
        <h2 className="font-semibold mb-3">Map</h2>

        {/* Independent toggles, not tabs — either, both, or neither layer
            can be on, so you can see properties and contacts together. */}
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setShowProperties((v) => !v)}
            className={showProperties ? "pill pill-blue" : "pill pill-slate"}
            style={{ border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "13px", padding: "6px 14px" }}
          >
            {showProperties ? "✓ " : ""}Properties
          </button>
          <button
            type="button"
            onClick={() => setShowContacts((v) => !v)}
            className={showContacts ? "pill pill-blue" : "pill pill-slate"}
            style={{ border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: "13px", padding: "6px 14px" }}
          >
            {showContacts ? "✓ " : ""}Contacts
          </button>
        </div>

        {showProperties && (
          <div className="flex items-center gap-2 flex-wrap mb-3">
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

        {showContacts && (
          <div className="mb-4">
            <input
              className="input mb-2" style={{ width: "20rem" }}
              placeholder="Filter by name, account, location..."
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
            />
            <div className="flex items-center gap-2 flex-wrap">
              {groupFilter.length > 0 && (
                <button className="btn-text text-xs" onClick={() => setGroupFilter([])}>Clear groups ({groupFilter.length})</button>
              )}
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
          <GoogleDealsMap
            deals={filteredDeals}
            exchanges={exchangePoints}
            contacts={contactPoints}
            selectedId={selectedMapId}
            onCreateFlag={(p) => createFlaggedTask(p)}
            onRemoveFlag={(id) => toggleTaskDone({ id: id as Id<"tasks"> })}
          />
        ) : (
          <PropertyMap
            deals={filteredDeals}
            exchanges={exchangePoints}
            contacts={contactPoints}
            selectedId={selectedMapId}
            onCreateFlag={(p) => createFlaggedTask(p)}
          />
        )}
        <p className="text-xs mt-2" style={{ color: "var(--text-dimmer)" }}>
          Click anywhere on the map to flag a spot you want to database later — its address is looked up automatically and it&apos;s added to Tasks{activeWorkspace ? ` and ${activeWorkspace.name}` : ""}.
        </p>
        <div className="flex items-center gap-4 mt-2 mb-4 flex-wrap text-xs" style={{ color: "var(--text-dimmer)" }}>
          {showProperties && (
            <>
              <span>{propertyLocatedCount} of {wsDeals.length} properties located.</span>
              <LegendDot color="#7C3AED" label="Active 1031 Exchange" />
              <LegendDot color="#EA580C" label="Upcoming 1031 Exchange" />
            </>
          )}
          {showContacts && <span>{contactLocatedCount} of {filteredContacts.length} contacts located.</span>}
          {!showProperties && !showContacts && <span>Turn on Properties or Contacts above to plot something.</span>}
          {flagPoints.length > 0 && <span>🚩 {flagPoints.length} flagged for later.</span>}
        </div>

        {showProperties && (
          <>
            <div className="map-list-head">
              {filteredDeals.length} {filteredDeals.length === 1 ? "property" : "properties"}
            </div>
            <div className="map-list mb-4">
              {filteredDeals.map((d) => (
                <div
                  key={d._id}
                  className="map-list-item"
                  style={selectedMapId === d._id ? { borderColor: "var(--accent-ring)", background: "var(--panel-2)" } : undefined}
                  onClick={() => setSelectedMapId(d._id)}
                  title="Click to zoom the map to this property"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="n truncate">{dealTitle(d)} - {d.address || "No address"}</div>
                      <div className="l truncate">{[d.stage, d.property].filter(Boolean).join(" · ")}</div>
                    </div>
                    <button
                      type="button"
                      className="text-xs font-semibold whitespace-nowrap shrink-0"
                      style={{ color: "var(--accent-ring)" }}
                      onClick={(e) => { e.stopPropagation(); setOpenDealId(d._id); }}
                    >
                      View &rarr;
                    </button>
                  </div>
                </div>
              ))}
              {filteredDeals.length === 0 && (
                <div className="map-list-empty">No properties match these filters.</div>
              )}
            </div>
          </>
        )}

        {showContacts && (
          <>
            <div className="map-list-head">
              {filteredContacts.length} {filteredContacts.length === 1 ? "contact" : "contacts"}
            </div>
            <div className="map-list">
              {filteredContacts.map((c) => (
                <div
                  key={c._id}
                  className="map-list-item"
                  style={selectedMapId === c._id ? { borderColor: "var(--accent-ring)", background: "var(--panel-2)" } : undefined}
                  onClick={() => setSelectedMapId(c._id)}
                  title="Click to zoom the map to this contact"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="n truncate">{c.name}</div>
                      <div className="l truncate">{[c.companyName, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</div>
                    </div>
                    <button
                      type="button"
                      className="text-xs font-semibold whitespace-nowrap shrink-0"
                      style={{ color: "var(--accent-ring)" }}
                      onClick={(e) => { e.stopPropagation(); setOpenContactId(c._id); }}
                    >
                      View &rarr;
                    </button>
                  </div>
                </div>
              ))}
              {filteredContacts.length === 0 && (
                <div className="map-list-empty">No contacts match these filters.</div>
              )}
            </div>
          </>
        )}
      </div>
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {openAccountId && <CompanyDetailView id={openAccountId} onClose={() => setOpenAccountId(null)} />}
      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
    </div>
  );
}

function MorningDigest() {
  const digest = useQuery(api.dashboard.digest);
  // Embedded, not a route navigation — see the matching comment on
  // DashboardPage's own state.
  const [openContactId, setOpenContactId] = useState<Id<"contacts"> | null>(null);
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);

  if (!digest) return null;
  const hasAnything = digest.dueThisWeek.length > 0 || digest.quietContacts.length > 0 || digest.quietListingContacts.length > 0 || digest.atRiskListings.length > 0 || digest.atRiskExchanges.length > 0;
  if (!hasAnything) return null;

  return (
    <div className="panel p-4 mb-6">
      <h2 className="font-semibold mb-3">Morning digest</h2>

      <div className="grid grid-cols-5 gap-4">
        <DigestColumn title={`Due this week (${digest.dueThisWeek.length})`} empty="Nothing due in the next 7 days.">
          {digest.dueThisWeek.slice(0, 6).map((t) => (
            <Link key={t._id} href="/tasks" className="flex justify-between text-sm hover:underline">
              <span className="truncate">{t.desc}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>{t.due}</span>
            </Link>
          ))}
        </DigestColumn>

        <DigestColumn title={`Quiet on active listings (${digest.quietListingContacts.length})`} empty="No listing contact has gone quiet 60+ days.">
          {digest.quietListingContacts.slice(0, 6).map((c) => (
            <button key={`${c._id}-${c.dealId}`} type="button" onClick={() => setOpenContactId(c._id as Id<"contacts">)} className="block w-full text-left text-sm hover:underline" title={c.dealLabel}>
              <div className="flex justify-between">
                <span className="truncate">{c.name}</span>
                <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>{c.daysSinceContact}d</span>
              </div>
              <div className="text-xs truncate" style={{ color: "var(--text-dimmer)" }}>{c.dealLabel}</div>
            </button>
          ))}
        </DigestColumn>

        <DigestColumn title={`Gone quiet 60+ days (${digest.quietContacts.length})`} empty="No one you've logged a call/email with has gone quiet.">
          {digest.quietContacts.slice(0, 6).map((c) => (
            <button key={c._id} type="button" onClick={() => setOpenContactId(c._id)} className="flex justify-between w-full text-left text-sm hover:underline">
              <span className="truncate">{c.name}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>
                {c.daysSinceContact}d
              </span>
            </button>
          ))}
        </DigestColumn>

        <DigestColumn title={`Listings at risk (${digest.atRiskListings.length})`} empty="No listings expiring soon with zero buyer activity.">
          {digest.atRiskListings.slice(0, 6).map((d) => (
            <button key={d._id} type="button" onClick={() => setOpenDealId(d._id as Id<"deals">)} className="flex justify-between w-full text-left text-sm hover:underline">
              <span className="truncate">{d.label}</span>
              <span className="text-xs shrink-0 ml-2" style={{ color: "var(--text-dim)" }}>{d.listingExpiration}</span>
            </button>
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
      {openContactId && <ContactDetailView id={openContactId} onClose={() => setOpenContactId(null)} />}
      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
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
  // Embedded, not a route navigation — see the matching comment on
  // DashboardPage's own state.
  const [openDealId, setOpenDealId] = useState<Id<"deals"> | null>(null);

  if (!recap) return null;
  const total =
    recap.newProperties.length + recap.bovsSent.length + recap.callsLogged + recap.emailsLogged +
    recap.newBuyerNeeds.length + recap.newExchangesCount + recap.newUpcomingCount;

  return (
    <div className="panel p-4 mb-6">
      <h2 className="font-semibold mb-3">This week</h2>

      {total === 0 ? (
        <p className="text-sm text-slate-400">Nothing logged in the last 7 days.</p>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          <DigestColumn title={`New properties (${recap.newProperties.length})`} empty="None.">
            {recap.newProperties.slice(0, 6).map((d) => (
              <button key={d._id} type="button" onClick={() => setOpenDealId(d._id)} className="block w-full text-left text-sm hover:underline truncate">
                {d.label}
              </button>
            ))}
          </DigestColumn>

          <DigestColumn title={`BOVs sent (${recap.bovsSent.length})`} empty="None.">
            {recap.bovsSent.slice(0, 6).map((b) => (
              <button key={b._id} type="button" onClick={() => setOpenDealId(b.dealId)} className="block w-full text-left text-sm hover:underline truncate">
                {b.label}
              </button>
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
      {openDealId && <EditPropertyPanel id={openDealId} onClose={() => setOpenDealId(null)} />}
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
