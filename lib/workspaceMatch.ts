// Pure matching rules for the active "business plan" workspace — kept
// framework-free so every page can call the same function against
// whatever subset of deals/contacts/accounts it already has loaded,
// without a new round-trip per page. A deal matches directly (tenant
// substring or state); a contact/account matches directly (its own state,
// or a pin) or indirectly through any deal of theirs that matches.

export type WorkspaceRule = {
  tenantMatch?: string;
  states?: string[];
  pinnedContactIds: string[];
  pinnedAccountIds: string[];
  pinnedDealIds: string[];
};

type DealLike = { _id: string; tenant?: string; state?: string; contactId?: string; accountId?: string };

export function dealMatchesWorkspace(deal: DealLike, ws: WorkspaceRule): boolean {
  if (ws.pinnedDealIds.includes(deal._id)) return true;
  const tenantRule = ws.tenantMatch?.trim().toLowerCase();
  if (tenantRule && (deal.tenant ?? "").toLowerCase().includes(tenantRule)) return true;
  if (ws.states?.length && deal.state && ws.states.includes(deal.state)) return true;
  return false;
}

export function contactMatchesWorkspace(
  contact: { _id: string; state?: string },
  ws: WorkspaceRule,
  deals: DealLike[]
): boolean {
  if (ws.pinnedContactIds.includes(contact._id)) return true;
  if (ws.states?.length && contact.state && ws.states.includes(contact.state)) return true;
  return deals.some((d) => d.contactId === contact._id && dealMatchesWorkspace(d, ws));
}

export function accountMatchesWorkspace(
  account: { _id: string; state?: string },
  ws: WorkspaceRule,
  deals: DealLike[]
): boolean {
  if (ws.pinnedAccountIds.includes(account._id)) return true;
  if (ws.states?.length && account.state && ws.states.includes(account.state)) return true;
  return deals.some((d) => d.accountId === account._id && dealMatchesWorkspace(d, ws));
}

export function taskMatchesWorkspace(
  task: { contactId?: string; dealId?: string; accountId?: string },
  ws: WorkspaceRule,
  deals: DealLike[],
  contacts: { _id: string; state?: string }[],
  accounts: { _id: string; state?: string }[]
): boolean {
  if (task.dealId) {
    const deal = deals.find((d) => d._id === task.dealId);
    if (deal && dealMatchesWorkspace(deal, ws)) return true;
  }
  if (task.contactId) {
    const contact = contacts.find((c) => c._id === task.contactId);
    if (contact && contactMatchesWorkspace(contact, ws, deals)) return true;
  }
  if (task.accountId) {
    const account = accounts.find((a) => a._id === task.accountId);
    if (account && accountMatchesWorkspace(account, ws, deals)) return true;
  }
  return false;
}
