/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accounts from "../accounts.js";
import type * as aiSummaries from "../aiSummaries.js";
import type * as bovs from "../bovs.js";
import type * as buyerNeeds from "../buyerNeeds.js";
import type * as contacts from "../contacts.js";
import type * as crons from "../crons.js";
import type * as dailyActivity from "../dailyActivity.js";
import type * as dashboard from "../dashboard.js";
import type * as deals from "../deals.js";
import type * as duplicates from "../duplicates.js";
import type * as exchanges from "../exchanges.js";
import type * as fileSummary from "../fileSummary.js";
import type * as files from "../files.js";
import type * as helpers from "../helpers.js";
import type * as http from "../http.js";
import type * as leaseExtraction from "../leaseExtraction.js";
import type * as listingActivity from "../listingActivity.js";
import type * as lists from "../lists.js";
import type * as matchReasoning from "../matchReasoning.js";
import type * as matching from "../matching.js";
import type * as mcpTools from "../mcpTools.js";
import type * as mcpWriteTools from "../mcpWriteTools.js";
import type * as oauthStore from "../oauthStore.js";
import type * as peFirms from "../peFirms.js";
import type * as psaExtraction from "../psaExtraction.js";
import type * as search from "../search.js";
import type * as tasks from "../tasks.js";
import type * as tenantTypeAssignments from "../tenantTypeAssignments.js";
import type * as upcomingExchanges from "../upcomingExchanges.js";
import type * as workspaces from "../workspaces.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accounts: typeof accounts;
  aiSummaries: typeof aiSummaries;
  bovs: typeof bovs;
  buyerNeeds: typeof buyerNeeds;
  contacts: typeof contacts;
  crons: typeof crons;
  dailyActivity: typeof dailyActivity;
  dashboard: typeof dashboard;
  deals: typeof deals;
  duplicates: typeof duplicates;
  exchanges: typeof exchanges;
  fileSummary: typeof fileSummary;
  files: typeof files;
  helpers: typeof helpers;
  http: typeof http;
  leaseExtraction: typeof leaseExtraction;
  listingActivity: typeof listingActivity;
  lists: typeof lists;
  matchReasoning: typeof matchReasoning;
  matching: typeof matching;
  mcpTools: typeof mcpTools;
  mcpWriteTools: typeof mcpWriteTools;
  oauthStore: typeof oauthStore;
  peFirms: typeof peFirms;
  psaExtraction: typeof psaExtraction;
  search: typeof search;
  tasks: typeof tasks;
  tenantTypeAssignments: typeof tenantTypeAssignments;
  upcomingExchanges: typeof upcomingExchanges;
  workspaces: typeof workspaces;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
