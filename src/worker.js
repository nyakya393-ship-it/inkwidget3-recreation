import { handleAuthRequest } from "./auth.js";

const WORKER_VERSION = "v1.1.0-schedule-gesotown";
const DATA_CACHE_TTL = 3600;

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

    if (["/api/schedules", "/api/gear", "/api/locale"].includes(url.pathname)) {
      if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
      const paths = {
        "/api/schedules": "schedules.json",
        "/api/gear": "gear.json",
        "/api/locale": "locale/ja-JP.json"
      };
      const cache = caches.default;
      const cacheKey = new Request(new URL(url.pathname, url.origin).toString(), { method: "GET" });
      let cached = await cache.match(cacheKey);
      if (cached) return cached;
      try {
        const upstream = await fetch("https://splatoon3.ink/data/" + paths[url.pathname], {
          headers: { "Accept": "application/json", "User-Agent": "InkWidget3/1.1.0 (schedule and gear viewer)" },
          cf: { cacheTtl: DATA_CACHE_TTL, cacheEverything: true }
        });
        if (!upstream.ok) throw new Error("upstream_" + upstream.status);
        const body = await upstream.text();
        const response = new Response(body, { headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          "Access-Control-Allow-Origin": url.origin
        }});
        await cache.put(cacheKey, response.clone());
        return response;
      } catch {
        const stale = await cache.match(cacheKey);
        if (stale) return stale;
        return json({ ok: false, error: "schedule_source_unavailable" }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  }
};
