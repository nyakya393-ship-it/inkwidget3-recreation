function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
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

    // This endpoint is intentionally local-only. It reports readiness and
    // never contacts Nintendo or a third-party authentication provider.
    if (url.pathname === "/api/auth/status") {
      if (request.method !== "GET") {
        return json({ ok: false, error: "method_not_allowed" }, 405);
      }
      return json({
        ok: true,
        available: false,
        provider: "nxapi",
        reason: "provider_not_configured",
        requirements: [
          "nxapi public authentication service usage conditions and registration",
          "OAuth client registration and client configuration",
          "AGPL-3.0-or-later and dependency license review",
          "Cloudflare Workers-compatible authentication implementation",
          "explicit user consent before any credential is sent"
        ]
      });
    }

    // Fail closed: no credentials are accepted or forwarded until the
    // provider has been reviewed and a complete auth implementation exists.
    if (url.pathname === "/api/auth/start") {
      return json({ ok: false, error: "authentication_not_available" }, 503);
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "not_found" }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
