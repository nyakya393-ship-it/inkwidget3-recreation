# SplatNet 3 data synchronization

## Request flow

The browser first calls POST /api/auth/sync with phase=start. The Worker returns latest battle and Salmon Run summaries only. It then calls the same endpoint with phase=details, kind=battle or coop, and batches of at most ten records.

The Worker reuses the Web Service Token and Bullet Token from its isolate-local memory cache until their reported expiry (with a safety margin). Tokens are not sent to the browser, logged, or persisted in D1. If an isolate is recycled, the next user-initiated sync obtains a fresh pair. The Web Service Token is sent only as the `_gtoken` cookie on SplatNet GraphQL requests.

## Local persistence

The browser merges summaries and detail records by stable history ID and saves after each successful batch. Existing records are retained; failed details remain pending and are retried on a later sync. Game history remains in the account-scoped IndexedDB store.

## Operational notes

- Unit tests do not send Nintendo credentials.
- No D1 migration is required for client-orchestrated batches.
- A real account sync is still required to validate current Nintendo endpoints, outbound Cookie behavior in Workers, nxapi availability, and actual response schemas. No real Nintendo credentials have been sent as part of automated tests.
- This repository does not configure a paid Workers plan or automatic billing.
