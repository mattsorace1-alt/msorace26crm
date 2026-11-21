// MCP connector so claude.ai (web/mobile) can query — and, via the write
// tools, update — this CRM's live data: "who did I talk to last week",
// "buyers for a Chipotle in TX", log a call, create a follow-up task, etc.
// Auth is OAuth 2.0 + Dynamic Client Registration (Claude registers itself,
// no pre-shared client id needed) gated by the same CRM_ACCESS_PASSWORD as
// the web app's login screen. See
// https://claude.com/docs/connectors/building/authentication for the
// requirements this implements (401 discovery, PKCE S256, DCR, etc).
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { TOOLS, runTool } from "./mcpTools";
import { WRITE_TOOLS, runWriteTool } from "./mcpWriteTools";

const ALL_TOOLS = [...TOOLS, ...WRITE_TOOLS];
const WRITE_TOOL_NAMES = new Set(WRITE_TOOLS.map((t) => t.name));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function unauthorized(origin: string): Response {
  return new Response(JSON.stringify({ error: "invalid_token" }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
    },
  });
}

function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// Manual base64url (RFC 4648 §5, no padding) — avoids depending on btoa's
// availability in Convex's default (non-Node) runtime.
function base64UrlEncode(bytes: Uint8Array): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
    result += B64_CHARS[b0 >> 2];
    result += B64_CHARS[((b0 & 3) << 4) | (b1 !== undefined ? b1 >> 4 : 0)];
    result += b1 !== undefined ? B64_CHARS[((b1 & 15) << 2) | (b2 !== undefined ? b2 >> 6 : 0)] : "";
    result += b2 !== undefined ? B64_CHARS[b2 & 63] : "";
  }
  return result.replace(/\+/g, "-").replace(/\//g, "_");
}

async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return base64UrlEncode(new Uint8Array(digest));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function authorizeFormHtml(opts: {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  scope: string;
  error?: string;
}): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Net Lease · CRM</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#f4f5f4; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; }
  form { background:#fff; border-radius:12px; padding:2rem; width:100%; max-width:24rem; box-shadow:0 24px 60px rgba(15,33,53,0.12); }
  h1 { font-size:1.125rem; font-weight:600; margin:0 0 0.25rem; color:#0F2135; }
  p { font-size:0.875rem; margin:0 0 1.25rem; color:#5b6b7a; }
  input { width:100%; box-sizing:border-box; padding:0.6rem 0.75rem; border-radius:8px; border:1px solid #d7dce1; font-size:0.9rem; margin-bottom:0.75rem; }
  button { width:100%; padding:0.65rem; border:none; border-radius:8px; background:#0F2135; color:#fff; font-size:0.9rem; font-weight:600; cursor:pointer; }
  .error { color:#C0392B; font-size:0.85rem; margin:-0.25rem 0 0.75rem; }
</style></head>
<body>
  <form method="POST" action="/authorize">
    <h1>Net Lease · CRM</h1>
    <p>Claude wants access to your CRM data — it can look things up, and it can create and update records: contacts, accounts, properties, exchanges, BOVs, tasks, buyer needs, and logged calls/notes. Whether it asks you first is set per tool in Claude's own connector settings. Enter the password to allow it.</p>
    ${opts.error ? `<p class="error">${esc(opts.error)}</p>` : ""}
    <input type="password" name="password" placeholder="Password" autofocus />
    <input type="hidden" name="client_id" value="${esc(opts.clientId)}" />
    <input type="hidden" name="redirect_uri" value="${esc(opts.redirectUri)}" />
    <input type="hidden" name="code_challenge" value="${esc(opts.codeChallenge)}" />
    <input type="hidden" name="state" value="${esc(opts.state)}" />
    <input type="hidden" name="scope" value="${esc(opts.scope)}" />
    <button type="submit">Allow access</button>
  </form>
</body></html>`;
}

async function handleRpc(ctx: any, msg: any): Promise<any> {
  const { id, method, params } = msg ?? {};
  try {
    let result: any;
    switch (method) {
      case "initialize":
        result = {
          protocolVersion: params?.protocolVersion ?? "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "net-lease-crm", version: "1.0.0" },
        };
        break;
      case "ping":
        result = {};
        break;
      case "tools/list":
        result = {
          tools: ALL_TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input_schema })),
        };
        break;
      case "tools/call": {
        const toolName = params?.name;
        const toolArgs = params?.arguments ?? {};
        try {
          const toolResult = WRITE_TOOL_NAMES.has(toolName)
            ? await runWriteTool(ctx, toolName, toolArgs)
            : await runTool(ctx, toolName, toolArgs);
          result = { content: [{ type: "text", text: JSON.stringify(toolResult) }] };
        } catch (err: any) {
          result = { content: [{ type: "text", text: `Error: ${err?.message ?? "tool call failed"}` }], isError: true };
        }
        break;
      }
      default:
        if (id === undefined) return null; // unrecognized notification — ignore
        return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
    }
    if (id === undefined) return null; // notification — no response
    return { jsonrpc: "2.0", id, result };
  } catch (err: any) {
    if (id === undefined) return null;
    return { jsonrpc: "2.0", id, error: { code: -32603, message: err?.message ?? "Internal error" } };
  }
}

const http = httpRouter();

http.route({
  path: "/.well-known/oauth-protected-resource",
  method: "GET",
  handler: httpAction(async (_ctx, request) => {
    const origin = new URL(request.url).origin;
    return jsonResponse({
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
    });
  }),
});

http.route({
  path: "/.well-known/oauth-authorization-server",
  method: "GET",
  handler: httpAction(async (_ctx, request) => {
    const origin = new URL(request.url).origin;
    return jsonResponse({
      issuer: origin,
      authorization_endpoint: `${origin}/authorize`,
      token_endpoint: `${origin}/token`,
      registration_endpoint: `${origin}/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["mcp"],
    });
  }),
});

http.route({
  path: "/register",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "invalid_client_metadata" }, 400);
    }
    const redirectUris: string[] = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
    if (redirectUris.length === 0) {
      return jsonResponse({ error: "invalid_client_metadata", error_description: "redirect_uris is required" }, 400);
    }
    const clientId = randomToken(16);
    await ctx.runMutation(internal.oauthStore.registerClient, {
      clientId,
      redirectUris,
      clientName: typeof body?.client_name === "string" ? body.client_name : undefined,
    });
    return jsonResponse(
      {
        client_id: clientId,
        redirect_uris: redirectUris,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        client_name: body?.client_name,
      },
      201
    );
  }),
});

http.route({
  path: "/authorize",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const q = new URL(request.url).searchParams;
    const responseType = q.get("response_type");
    const clientId = q.get("client_id") ?? "";
    const redirectUri = q.get("redirect_uri") ?? "";
    const codeChallenge = q.get("code_challenge") ?? "";
    const codeChallengeMethod = q.get("code_challenge_method") ?? "";
    const state = q.get("state") ?? "";
    const scope = q.get("scope") ?? "";

    const client = await ctx.runQuery(internal.oauthStore.getClientByClientId, { clientId });
    if (!client || !client.redirectUris.includes(redirectUri)) {
      return new Response("Unknown client or redirect_uri.", { status: 400 });
    }

    if (responseType !== "code" || codeChallengeMethod !== "S256" || !codeChallenge) {
      const redirect = new URL(redirectUri);
      redirect.searchParams.set("error", "invalid_request");
      if (state) redirect.searchParams.set("state", state);
      return Response.redirect(redirect.toString(), 302);
    }

    return new Response(authorizeFormHtml({ clientId, redirectUri, codeChallenge, state, scope }), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }),
});

http.route({
  path: "/authorize",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const form = new URLSearchParams(await request.text());
    const clientId = form.get("client_id") ?? "";
    const redirectUri = form.get("redirect_uri") ?? "";
    const codeChallenge = form.get("code_challenge") ?? "";
    const state = form.get("state") ?? "";
    const scope = form.get("scope") ?? "";
    const password = form.get("password") ?? "";

    const client = await ctx.runQuery(internal.oauthStore.getClientByClientId, { clientId });
    if (!client || !client.redirectUris.includes(redirectUri)) {
      return new Response("Unknown client or redirect_uri.", { status: 400 });
    }

    const expected = process.env.CRM_ACCESS_PASSWORD;
    if (!expected || !safeEqual(password, expected)) {
      return new Response(
        authorizeFormHtml({ clientId, redirectUri, codeChallenge, state, scope, error: "Wrong password." }),
        { status: 401, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    const code = randomToken(32);
    await ctx.runMutation(internal.oauthStore.createAuthCode, {
      code,
      clientId,
      redirectUri,
      codeChallenge,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    const redirect = new URL(redirectUri);
    redirect.searchParams.set("code", code);
    if (state) redirect.searchParams.set("state", state);
    return Response.redirect(redirect.toString(), 302);
  }),
});

http.route({
  path: "/token",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const form = new URLSearchParams(await request.text());
    const grantType = form.get("grant_type");

    if (grantType === "authorization_code") {
      const code = form.get("code") ?? "";
      const redirectUri = form.get("redirect_uri") ?? "";
      const clientId = form.get("client_id") ?? "";
      const codeVerifier = form.get("code_verifier") ?? "";

      const row = await ctx.runMutation(internal.oauthStore.consumeAuthCode, { code });
      if (!row || row.expiresAt < Date.now() || row.clientId !== clientId || row.redirectUri !== redirectUri) {
        return jsonResponse({ error: "invalid_grant" }, 400);
      }
      const computed = await sha256Base64Url(codeVerifier);
      if (computed !== row.codeChallenge) {
        return jsonResponse({ error: "invalid_grant", error_description: "PKCE verification failed" }, 400);
      }

      const accessToken = randomToken(32);
      const refreshToken = randomToken(32);
      const expiresAt = Date.now() + 3600 * 1000;
      await ctx.runMutation(internal.oauthStore.createTokenPair, { accessToken, refreshToken, clientId, expiresAt });
      return jsonResponse({ access_token: accessToken, token_type: "Bearer", expires_in: 3600, refresh_token: refreshToken });
    }

    if (grantType === "refresh_token") {
      const oldRefreshToken = form.get("refresh_token") ?? "";
      const newAccessToken = randomToken(32);
      const newRefreshToken = randomToken(32);
      const expiresAt = Date.now() + 3600 * 1000;
      const clientId = await ctx.runMutation(internal.oauthStore.rotateRefreshToken, {
        oldRefreshToken,
        newAccessToken,
        newRefreshToken,
        expiresAt,
      });
      if (!clientId) return jsonResponse({ error: "invalid_grant" }, 400);
      return jsonResponse({ access_token: newAccessToken, token_type: "Bearer", expires_in: 3600, refresh_token: newRefreshToken });
    }

    return jsonResponse({ error: "unsupported_grant_type" }, 400);
  }),
});

http.route({
  path: "/mcp",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const origin = new URL(request.url).origin;
    const authHeader = request.headers.get("Authorization") ?? "";
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) return unauthorized(origin);

    const token = await ctx.runQuery(internal.oauthStore.getTokenByAccessToken, { accessToken: match[1] });
    if (!token || token.expiresAt < Date.now()) return unauthorized(origin);

    let body: any;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }

    const messages = Array.isArray(body) ? body : [body];
    const responses: any[] = [];
    for (const msg of messages) {
      const res = await handleRpc(ctx, msg);
      if (res !== null) responses.push(res);
    }
    if (responses.length === 0) return new Response(null, { status: 202 });
    return jsonResponse(Array.isArray(body) ? responses : responses[0]);
  }),
});

export default http;
