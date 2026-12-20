function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

const NXAPI_TOKEN_URL = "https://nxapi-auth.fancy.org.uk/api/oauth/token";
const NXAPI_SCOPE = "ca:gf ca:er ca:dr";
let lastOAuthCheckAt = 0;

function sameOriginPost(request, url) {
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return request.method === "POST" &&
    request.headers.get("Origin") === url.origin &&
    (!fetchSite || fetchSite === "same-origin");
}

async function checkNxapiOAuth(env) {
  if (typeof env.NXAPI_AUTH_CLIENT_ID !== "string" ||
      !/^[A-Za-z0-9_-]{10,200}$/.test(env.NXAPI_AUTH_CLIENT_ID)) {
    return json({ ok: false, error: "oauth_client_not_configured" }, 503);
  }

  // One diagnostic run tests each documented public scope independently.
  // Tokens are validated and discarded immediately; none are returned or stored.
  const now = Date.now();
  if (now - lastOAuthCheckAt < 10000) {
    return json({ ok: false, error: "temporarily_rate_limited" }, 429);
  }
  lastOAuthCheckAt = now;

  const scopes = ["ca:gf", "ca:er", "ca:dr"];
  const diagnostics = [];

  for (const scope of scopes) {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.NXAPI_AUTH_CLIENT_ID,
      scope
    });

    let response;
    try {
      response = await fetch(NXAPI_TOKEN_URL, {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "InkWidget3-Recreation/1.0 (+https://github.com/nyakya393-ship-it/inkwidget3-recreation)"
        },
        body,
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      diagnostics.push({ scope, ok: false, error: "oauth_provider_unreachable" });
      continue;
    }

    if (!response.ok) {
      let providerError = "unknown_error";
      let providerDescription = null;
      let providerDetail = null;
      try {
        const contentType = response.headers.get("Content-Type") || "";
        if (contentType.toLowerCase().includes("application/json")) {
          const details = await response.json();
          if (details && typeof details.error === "string" &&
              /^[A-Za-z0-9_.-]{1,64}$/.test(details.error)) {
            providerError = details.error;
          }
          if (details && typeof details.error_description === "string") {
            providerDescription = details.error_description.replace(/[\\r\\n\\t]/g, " ").slice(0, 240);
          }
          if (details && typeof details.error_detail === "string") {
            providerDetail = details.error_detail.replace(/[\\r\\n\\t]/g, " ").slice(0, 240);
          }
        }
      } catch {
        // Keep generic diagnostics when the provider response is not valid JSON.
      }
      diagnostics.push({
        scope,
        ok: false,
        error: "oauth_provider_rejected",
        providerStatus: response.status,
        providerError,
        providerDescription,
        providerDetail
      });
      continue;
    }

    let token;
    try {
      token = await response.json();
    } catch {
      diagnostics.push({ scope, ok: false, error: "oauth_invalid_response" });
      continue;
    }

    const validToken = token && typeof token.access_token === "string" &&
      token.token_type === "Bearer" &&
      Number.isFinite(Number(token.expires_in)) &&
      Number(token.expires_in) > 0;

    // Discard the short-lived access token immediately.
    if (token && typeof token === "object") token.access_token = "";
    token = null;

    diagnostics.push(validToken
      ? { scope, ok: true }
      : { scope, ok: false, error: "oauth_invalid_response" });
  }

  return json({
    ok: diagnostics.every(item => item.ok),
    diagnostic: diagnostics
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return json({ ok: false, error: "method_not_allowed" }, 405);
      }
      if (!env.DB) {
        return json({ ok: false, error: "database_binding_missing" }, 503);
      }
      try {
        const result = await env.DB.prepare("SELECT 1 AS ok").first();
        if (result?.ok !== 1) {
          return json({ ok: false, error: "database_check_failed" }, 503);
        }
        return json({ ok: true, database: "connected" });
      } catch {
        return json({ ok: false, error: "database_unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/auth/status") {
      if (request.method !== "GET") {
        return json({ ok: false, error: "method_not_allowed" }, 405);
      }
      const clientConfigured = typeof env.NXAPI_AUTH_CLIENT_ID === "string" &&
        /^[A-Za-z0-9_-]{10,200}$/.test(env.NXAPI_AUTH_CLIENT_ID);
      return json({
        ok: true,
        available: false,
        provider: "nxapi",
        oauthClientConfigured: clientConfigured,
        providerCheckAvailable: clientConfigured,
        reason: clientConfigured ? "nintendo_auth_not_implemented" : "provider_not_configured",
        requirements: [
          "successful nxapi-auth OAuth client check",
          "AGPL-3.0-or-later and dependency license review",
          "Cloudflare Workers-compatible Nintendo authentication implementation",
          "explicit user consent before any Nintendo credential is sent"
        ]
      });
    }

    // Diagnostic only: requests a short-lived nxapi-auth client token, then
    // discards it. No Nintendo Account or Coral credentials are accepted.
    if (url.pathname === "/api/auth/provider-check") {
      if (!sameOriginPost(request, url)) {
        return json({ ok: false, error: "same_origin_post_required" }, 403);
      }
      return checkNxapiOAuth(env);
    }

    // Fail closed: Nintendo credentials are not accepted or forwarded until
    // the complete authentication flow has been reviewed and implemented.
    if (url.pathname === "/api/auth/start") {
      return json({ ok: false, error: "authentication_not_available" }, 503);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "not_found" }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
