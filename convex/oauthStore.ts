// DB access for the MCP OAuth flow (convex/http.ts). httpActions can't touch
// the database directly, so every read/write the OAuth endpoints need goes
// through one of these internal query/mutation functions.
import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const registerClient = internalMutation({
  args: {
    clientId: v.string(),
    redirectUris: v.array(v.string()),
    clientName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("mcpClients", { ...args, createdAt: Date.now() });
  },
});

export const getClientByClientId = internalQuery({
  args: { clientId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("mcpClients")
      .withIndex("by_clientId", (q) => q.eq("clientId", args.clientId))
      .unique();
  },
});

export const createAuthCode = internalMutation({
  args: {
    code: v.string(),
    clientId: v.string(),
    redirectUri: v.string(),
    codeChallenge: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("mcpAuthCodes", args);
  },
});

// One-time use: fetch and delete the code atomically so it can never be
// replayed, per the RFC 6749 authorization-code requirement.
export const consumeAuthCode = internalMutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("mcpAuthCodes")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
    if (!row) return null;
    await ctx.db.delete(row._id);
    return row;
  },
});

export const createTokenPair = internalMutation({
  args: {
    accessToken: v.string(),
    refreshToken: v.string(),
    clientId: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("mcpTokens", args);
  },
});

export const getTokenByAccessToken = internalQuery({
  args: { accessToken: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("mcpTokens")
      .withIndex("by_accessToken", (q) => q.eq("accessToken", args.accessToken))
      .unique();
  },
});

// Refresh tokens rotate on every use (required for public/DCR clients under
// OAuth 2.1) — this looks the old one up and, if it's still valid, deletes
// it and inserts the new pair in the same transaction.
export const rotateRefreshToken = internalMutation({
  args: {
    oldRefreshToken: v.string(),
    newAccessToken: v.string(),
    newRefreshToken: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("mcpTokens")
      .withIndex("by_refreshToken", (q) => q.eq("refreshToken", args.oldRefreshToken))
      .unique();
    if (!row) return null;
    await ctx.db.delete(row._id);
    await ctx.db.insert("mcpTokens", {
      accessToken: args.newAccessToken,
      refreshToken: args.newRefreshToken,
      clientId: row.clientId,
      expiresAt: args.expiresAt,
    });
    return row.clientId;
  },
});
