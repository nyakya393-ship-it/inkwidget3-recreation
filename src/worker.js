import { handleAuthRequest } from "./auth.js";

const WORKER_VERSION = "sync-audit-2026-12-24";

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
    const authResponse = await handleAuthRequest(request, env, url);
    if (authResponse) return authResponse;

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
      if (!env.DB) return json({ ok: false, error: "database_binding_missing" }, 503);
      try {
        const result = await env.DB.prepare("SELECT 1 AS ok").first();
        if (result?.ok !== 1) return json({ ok: false, error: "database_check_failed" }, 503);
        return json({ ok: true, database: "connected", version: WORKER_VERSION });
      } catch {
        return json({ ok: false, error: "database_unavailable" }, 503);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  }
};
