import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const noteEntry = v.object({
  id: v.string(),
  date: v.string(),
  subject: v.optional(v.string()),
  text: v.string(),
  source: v.optional(v.string()),
});

const activityEntry = v.object({
  id: v.string(),
  date: v.string(),
  type: v.string(), // "Call" | "Email"
  subject: v.optional(v.string()),
  note: v.string(),
  source: v.optional(v.string()),
  // Outlook message id (or similar) for imported entries — lets an import
  // run be re-run safely without double-logging the same email.
  externalId: v.optional(v.string()),
});

const dealNoteEntry = v.object({
  id: v.string(),
  date: v.string(),
  text: v.string(),
});

export default defineSchema({
  contacts: defineTable({
    name: v.string(),
    tags: v.optional(v.array(v.string())), // Contact Group, multi-select
    type: v.optional(v.string()), // synced with linked account, see rule 8/accounts
    companyId: v.optional(v.id("accounts")), // required at creation (rule 7)
    company: v.optional(v.string()), // legacy cached label, prefer live lookup
    email: v.optional(v.string()),
    email2: v.optional(v.string()),
    phone: v.optional(v.string()), // mobile
    officePhone: v.optional(v.string()),
    website: v.optional(v.string()), // synced with linked account, see rule 8/accounts
    linkedin: v.optional(v.string()), // this person's own LinkedIn profile — NOT synced with the account (that's the company page)
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    notes: v.optional(v.string()), // Contact Summary
    notesLog: v.optional(v.array(noteEntry)),
    activityLog: v.optional(v.array(activityEntry)),
    // Which tenants this contact (as a developer) builds for — independent
    // of Account/Contact Type, so it's not locked to only "Developer" rows.
    developerTenants: v.optional(v.array(v.string())),
    // Synthesized read of who this contact is — pulled from Contact
    // Summary, notes/activity log, Buyer Need, and the linked account's
    // website. Auto-refreshed on meaningful edits (a new note, a Buyer
    // Need change) via convex/aiSummaries.ts, and still refreshable by
    // hand on request.
    aiSummary: v.optional(v.string()),
    aiSummaryPending: v.optional(v.boolean()),
    createdAt: v.string(),
  })
    .index("by_company", ["companyId"])
    .index("by_name", ["name"])
    .index("by_state", ["state"]),

  accounts: defineTable({
    name: v.string(),
    type: v.optional(v.string()), // read-only in UI, set from Contact side
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    linkedin: v.optional(v.string()), // the company's own LinkedIn page — NOT synced with its contacts' personal profiles
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    summary: v.optional(v.string()), // Account Summary
    notes: v.optional(v.string()), // legacy free text
    notesLog: v.optional(v.array(noteEntry)),
    // Synthesized read of this account — pulled from Account Summary,
    // notes log, its contacts' Buyer Needs, and its own website.
    // Auto-refreshed on meaningful edits via convex/aiSummaries.ts, and
    // still refreshable by hand on request.
    aiSummary: v.optional(v.string()),
    aiSummaryPending: v.optional(v.boolean()),
    createdAt: v.string(),
  })
    .index("by_name", ["name"])
    .index("by_state", ["state"]),

  deals: defineTable({
    property: v.optional(v.string()), // Property Description
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    yearBuilt: v.optional(v.number()),
    lotSize: v.optional(v.number()),
    buildingSize: v.optional(v.number()),
    tenant: v.optional(v.string()),
    franchisee: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    subtype: v.optional(v.string()),
    leaseType: v.optional(v.string()),
    leaseExpiration: v.optional(v.string()),
    dealType: v.optional(v.string()),
    stage: v.string(),
    side: v.optional(v.string()),
    targetClose: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")), // required (rule 6)
    accountId: v.optional(v.id("accounts")), // required (rule 6)
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    notesLog: v.optional(v.array(dealNoteEntry)),
    // Listing fields — only meaningful once isListing is true
    isListing: v.optional(v.boolean()),
    listingExpiration: v.optional(v.string()),
    listingExpirationTaskId: v.optional(v.id("tasks")),
    price: v.optional(v.number()), // Purchase Price
    noi: v.optional(v.number()),
    capRate: v.optional(v.number()), // derived: noi / price * 100
    leaseTermAtListing: v.optional(v.string()), // frozen snapshot
    targetCloseTaskId: v.optional(v.id("tasks")),
    // Set once a PSA is uploaded for this listing (convex/psaExtraction.ts)
    // — dueDiligenceExpiration/targetClose get auto-filled from it, but stay
    // plain editable fields either way (manual entry works with no PSA at
    // all, same as every other date field on a deal).
    dueDiligenceExpiration: v.optional(v.string()),
    dueDiligenceExpirationTaskId: v.optional(v.id("tasks")),
    psaFileId: v.optional(v.id("files")),
    psaExtractionStatus: v.optional(v.string()), // "pending" | "done" | "not_a_psa" | "error"
    psaExtractionError: v.optional(v.string()),
    psaExtractionNotes: v.optional(v.string()), // Claude's one-line "how I got this date"
    // Lease upload + extraction (convex/leaseExtraction.ts) — same pattern as
    // the PSA above, parallel fields so they don't interfere with each
    // other (a deal can have a PSA, a lease, both, or neither).
    leaseBaseRent: v.optional(v.number()),
    leaseEscalations: v.optional(v.string()),
    leaseRenewalOptions: v.optional(v.string()),
    leaseFileId: v.optional(v.id("files")),
    leaseExtractionStatus: v.optional(v.string()),
    leaseExtractionError: v.optional(v.string()),
    leaseExtractionNotes: v.optional(v.string()),
    // Synthesized read of this deal — pulled from Property Description,
    // notes log, and lease/PSA extraction — same pattern as the
    // contacts/accounts aiSummary, auto-refreshed on meaningful edits
    // (convex/aiSummaries.ts) rather than only on request.
    aiSummary: v.optional(v.string()),
    aiSummaryPending: v.optional(v.boolean()),
    createdAt: v.string(),
  })
    .index("by_stage", ["stage"])
    .index("by_tenant", ["tenant"])
    .index("by_state", ["state"])
    .index("by_contact", ["contactId"])
    .index("by_account", ["accountId"]),

  exchanges: defineTable({
    clientContactId: v.optional(v.id("contacts")),
    debtAmount: v.optional(v.number()),
    // A rough range for the replacement purchase while it's still being
    // sourced — distinct from relinquishedPrice/replacementPrice, which are
    // the actual sale/purchase prices once known.
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    relinquishedProperty: v.optional(v.string()),
    relinquishedPrice: v.optional(v.number()),
    relinquishedCloseDate: v.optional(v.string()),
    replacementProperty: v.optional(v.string()),
    replacementPrice: v.optional(v.number()),
    replacementCloseDate: v.optional(v.string()),
    deadline45: v.optional(v.string()),
    deadline180: v.optional(v.string()), // derived: deadline45 + 135 days
    status: v.string(),
    notes: v.optional(v.string()),
    deadline45TaskId: v.optional(v.id("tasks")),
    deadline180TaskId: v.optional(v.id("tasks")),
    createdAt: v.string(),
  }).index("by_contact", ["clientContactId"]),

  upcomingExchanges: defineTable({
    clientContactId: v.optional(v.id("contacts")),
    property: v.optional(v.string()),
    // Superseded by the low/high range below — kept so records written
    // before the range existed still read back fine.
    estValue: v.optional(v.number()),
    estValueMin: v.optional(v.number()),
    estValueMax: v.optional(v.number()),
    debtAmount: v.optional(v.number()),
    expectedTiming: v.optional(v.string()),
    status: v.string(),
    notes: v.optional(v.string()),
    expectedTimingTaskId: v.optional(v.id("tasks")),
    createdAt: v.string(),
  }).index("by_contact", ["clientContactId"]),

  buyerNeeds: defineTable({
    buyerContactId: v.optional(v.id("contacts")),
    buyerNeedText: v.optional(v.string()),
    geography: v.optional(v.array(v.string())),
    propertyTypes: v.optional(v.array(v.string())),
    subtypes: v.optional(v.array(v.string())),
    status: v.string(),
    notes: v.optional(v.string()),
    createdAt: v.string(),
  }).index("by_contact", ["buyerContactId"]),

  bovs: defineTable({
    dealId: v.id("deals"),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    datePresented: v.optional(v.string()),
    notes: v.optional(v.string()),
    followUpTaskId: v.optional(v.id("tasks")),
    createdAt: v.string(),
  })
    .index("by_deal", ["dealId"])
    .index("by_contact", ["contactId"])
    .index("by_account", ["accountId"]),

  listingActivity: defineTable({
    dealId: v.id("deals"),
    contactId: v.id("contacts"),
    interestLevel: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdAt: v.string(),
    // Bumped on every update (interestLevel/notes change) — lets the
    // stuck-interest nudge (convex/listingActivity.ts) measure "how long
    // has this sat at its CURRENT interest level" rather than just "how
    // long has this row existed," which would misfire for a row created
    // long ago but only just moved to Awaiting Feedback. Optional since
    // rows written before this field existed don't have it — those fall
    // back to createdAt (see listingActivity.ts).
    updatedAt: v.optional(v.string()),
  })
    .index("by_deal", ["dealId"])
    .index("by_contact", ["contactId"]),

  peFirms: defineTable({
    firmName: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")),
    investmentFocus: v.optional(v.string()),
    geography: v.optional(v.string()),
    fundSize: v.optional(v.string()),
    lastContactDate: v.optional(v.string()),
    status: v.string(),
    notes: v.optional(v.string()),
    createdAt: v.string(),
  }),

  tasks: defineTable({
    desc: v.string(),
    due: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    // End of a time-blocked task scheduled from the Calendar's click-to-add
    // flow — optional since a plain reminder task only ever has a start
    // (dueTime) with no duration.
    dueTimeEnd: v.optional(v.string()),
    priority: v.string(),
    done: v.boolean(),
    // Set when `done` flips true, cleared when it flips back — lets the
    // Done list show when a task was actually finished, not just that it
    // was. Optional since every task created before this field existed has
    // none.
    doneAt: v.optional(v.string()),
    contactId: v.optional(v.id("contacts")),
    dealId: v.optional(v.id("deals")),
    accountId: v.optional(v.id("accounts")),
    notes: v.optional(v.string()),
    // Set only on tasks auto-created by the proactive buyer-match cron
    // (convex/matching.ts) — "buyer-match" — so the daily scan can tell an
    // already-surfaced match apart from an unrelated task that happens to
    // reference the same deal/contact, and skip re-alerting on it.
    source: v.optional(v.string()),
    // Set when this task was flagged directly from a spot on the Dashboard
    // map (a building/site noticed while looking around, not yet a real
    // property record) — presence of lat/lng is what makes it render as its
    // own marker there, distinct from a deal/contact/exchange pin.
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    createdAt: v.string(),
  })
    .index("by_due", ["due"])
    .index("by_done", ["done"]),

  closings: defineTable({
    borrower: v.optional(v.string()),
    lender: v.optional(v.string()),
    type: v.string(),
    status: v.string(),
    amount: v.optional(v.number()),
    closeDate: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdAt: v.string(),
  }),

  // Manage Lists (rule 9) — one row per list name.
  lists: defineTable({
    name: v.string(), // "tags" | "tenants" | "propertyTypes" | "subtypes"
    extra: v.array(v.string()),
    deleted: v.array(v.string()),
  }).index("by_name", ["name"]),

  // Per-tenant Type/Subtype assignment, editable from Manage Lists ->
  // Tenants — lets a new tenant get its Type/Subtype bucket set the moment
  // it's added, without a code change. One row per tenant name (exact
  // casing as it appears in the tenants master list); a tenant with no row
  // here falls back to the built-in default in lib/tenantTypes.ts.
  tenantTypeAssignments: defineTable({
    tenant: v.string(),
    type: v.optional(v.string()),
    subtype: v.optional(v.string()),
  }).index("by_tenant", ["tenant"]),

  // A dismissed duplicate-detection group — "key" is that exact group's
  // member record ids, sorted and joined, so the group only stays hidden
  // as long as its membership doesn't change (a later record added to it
  // produces a different key and resurfaces as a new, unreviewed group).
  dismissedDuplicates: defineTable({
    kind: v.string(), // "contact" | "account"
    key: v.string(),
  }).index("by_kind_key", ["kind", "key"]),

  files: defineTable({
    storageId: v.id("_storage"),
    name: v.string(),
    dealId: v.optional(v.id("deals")),
    contactId: v.optional(v.id("contacts")),
    accountId: v.optional(v.id("accounts")),
    // Auto-generated right after upload (convex/fileSummary.ts) for any PDF
    // or image — a quick "what is this and what matters in it" read, same
    // idea as the PSA/Lease extraction but generic (BOVs, LOIs, title
    // reports, rent rolls, anything without its own dedicated extractor).
    aiSummary: v.optional(v.string()),
    aiSummaryStatus: v.optional(v.string()), // "pending" | "done" | "error"
  })
    .index("by_deal", ["dealId"])
    .index("by_contact", ["contactId"])
    .index("by_account", ["accountId"]),

  // Read-only MCP connector (convex/http.ts) — lets claude.ai query this CRM
  // directly via OAuth 2.0 + Dynamic Client Registration. Claude registers
  // itself as an mcpClient, the /authorize step reuses the same
  // CRM_ACCESS_PASSWORD as the web app's login gate, then short-lived
  // mcpAuthCodes exchange for mcpTokens.
  mcpClients: defineTable({
    clientId: v.string(),
    redirectUris: v.array(v.string()),
    clientName: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_clientId", ["clientId"]),

  mcpAuthCodes: defineTable({
    code: v.string(),
    clientId: v.string(),
    redirectUri: v.string(),
    codeChallenge: v.string(),
    expiresAt: v.number(),
  }).index("by_code", ["code"]),

  mcpTokens: defineTable({
    accessToken: v.string(),
    refreshToken: v.string(),
    clientId: v.string(),
    expiresAt: v.number(),
  })
    .index("by_accessToken", ["accessToken"])
    .index("by_refreshToken", ["refreshToken"]),

  // "Business plan" focus modes (e.g. "Fast Stop — LA/TX/NM", "7 Brew —
  // Oklahoma Franchisee"). A workspace is a saved filter rule — tenant name
  // + states — plus a manual pin list for records that don't fit the rule
  // (a referral partner, a buyer who isn't the deal's actual contact).
  // Matching itself is computed client-side (lib/workspaceMatch.ts) against
  // records' existing tenant/state fields — this table only stores the
  // rule and the pins, never a computed membership list.
  workspaces: defineTable({
    name: v.string(),
    color: v.string(), // hex accent used in the sidebar while active
    tenantMatch: v.optional(v.string()), // free-text phrase, see lib/workspaceMatch.ts
    states: v.optional(v.array(v.string())), // two-letter codes
    // A precise alternative to typing "high cap rate" into tenantMatch (which
    // is a fuzzy text search) — matches any deal whose own capRate is at or
    // above this percentage, regardless of tenant/state.
    minCapRate: v.optional(v.number()),
    pinnedContactIds: v.array(v.id("contacts")),
    pinnedAccountIds: v.array(v.id("accounts")),
    pinnedDealIds: v.array(v.id("deals")),
    // Optional (unlike the three above) since it was added after existing
    // workspace rows already existed in production — every read site falls
    // back to an empty array for rows written before this field existed.
    pinnedTaskIds: v.optional(v.array(v.id("tasks"))),
    // The one listing this workspace exists to work ("I created a workspace
    // for the listing" — the prospecting-campaign pattern this app is built
    // around). Optional and explicit rather than inferred from pinnedDealIds
    // — a workspace's pins are often the *contacts* that came out of calling
    // on the listing, not the listing's own deal record. Powers the "tie to
    // listing" suggestion offered when adding a contact while this
    // workspace is active (see ListingTiePicker).
    linkedDealId: v.optional(v.id("deals")),
    createdAt: v.string(),
  }),

  // Single-user app, no accounts — "what am I focused on right now" is one
  // row, read/written from any device hitting the same deployment (unlike
  // a localStorage flag, which only one browser would ever see).
  appState: defineTable({
    activeWorkspaceId: v.optional(v.id("workspaces")),
  }),
});
