# SplatNet 3 data synchronization

## Request flow

The browser first calls POST /api/auth/sync with phase=start. The Worker returns latest battle and Salmon Run summaries only. It then calls the same endpoint with phase=details, kind=battle or coop, and batches of at most ten records.

Each Worker invocation refreshes the short-lived Web Service Token in memory and obtains a current Bullet Token. The Web Service Token is used only in the outbound GraphQL Cookie header and is never written to D1 or returned to the browser.

## Local persistence

The browser merges summaries and detail records by stable history ID and saves after each successful batch. Existing records are retained; failed details remain pending and are retried on a later sync. Game history remains in the account-scoped IndexedDB store.

## Operational notes

- Unit tests do not send Nintendo credentials.
- No D1 migration is required for client-orchestrated batches.
- A real account sync is still required to validate current Nintendo endpoints, outbound Cookie behavior in Workers, nxapi availability, and actual response schemas.
- This repository does not configure a paid Workers plan or automatic billing.
