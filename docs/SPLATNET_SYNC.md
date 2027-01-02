# SplatNet 3 data synchronization

## Request flow

The browser first calls POST /api/auth/sync with phase=start. The Worker retrieves the player profile, friends, the latest battle feed, each available battle-history category (regular, bankara, X, event/challenge, private), and Salmon Run history. Each source is recorded independently so a failure in one category does not discard successful sources.

The browser merges summaries by stable history ID and stores them in account-scoped IndexedDB. It then requests detail records in batches of at most ten.

## Battle history and details

A battle detail request retrieves the full match record, including player/team data. A separate Relay node pager query retrieves previousHistoryDetail and nextHistoryDetail. The pager uses its own node ID variable. Pager failure must never discard a successfully retrieved battle detail; it is retried independently on a later sync.

The browser follows only the older-history link, deduplicates IDs, and queues newly discovered records. It walks backward only until it reaches history already stored locally. A detail is considered complete only when the expected eight players, each player's weapon and core battle stats, match stage/rule, and Festival faction/team data are present. Partial details remain eligible for retry.

## Salmon Run history and details

Each CoopHistoryDetail query includes previousHistoryDetail and nextHistoryDetail. The browser follows both links, deduplicates IDs, and queues older/newer jobs in the same way as battle history.

The detail mapper preserves all four players, their supplied weapons and images, special weapons, uniforms, personal egg/rescue/defeat counts, all returned waves, water levels, quota/deliveries, special-wave data, boss results, and history links. Partial records remain eligible for retry.

## Batching, retry and persistence

- Detail requests are sequential and spaced to reduce SplatNet rate limiting.
- Transient HTTP failures, rate limits and request timeouts are retried with bounded backoff.
- Battle and Salmon Run detail queues run independently; a failure in one does not skip the other.
- Each sync processes up to 2,000 battle details and 2,000 Salmon Run details, in batches of at most ten. Remaining records continue on a later sync.
- Successful batches are saved immediately. Failed or incomplete records remain pending for a later sync.
- Existing records are merged by stable ID; empty values in a failed response do not erase previously saved detail fields.

## Operational limits

The app can follow every history link returned by SplatNet 3, but cannot retrieve records Nintendo no longer exposes or links that the service does not return. The number of available historical records is therefore bounded by SplatNet's own data and API behavior.

The Worker reuses the Web Service Token and Bullet Token from its isolate-local memory cache until their reported expiry (with a safety margin). Tokens are not sent to the browser, logged, or persisted in D1. If an isolate is recycled, the next user-initiated sync obtains a fresh pair. The Web Service Token is sent only as the `_gtoken` cookie on SplatNet GraphQL requests.

Unit tests do not send Nintendo credentials. A real account sync is still required to validate current Nintendo endpoints, outbound Cookie behavior in Workers, nxapi availability, and actual response schemas. No real Nintendo credentials have been sent as part of automated tests.

## Additional feature history

Salmon Run event history retrieves Big Run records exposed by the initial CoopRecord response. The connection includes `pageInfo.hasNextPage` and `endCursor`, but the generated variable type for `CoopRecordBigRunRecordContainerPaginationQuery` is `unknown`, and no reliable source confirms its cursor arguments. The sync therefore does not send guessed `cursor`/`first` variables; when more pages are reported, it preserves the available records and marks the result partial. The current CoopRecord team-contest fields are cumulative attendance and trophy counters; they are not expanded into individual contest participation records unless Nintendo exposes a verified per-event connection. Saved outfit sync also checks the initial query's `pageInfo` and marks the result partial if more pages exist. The currently verified MyOutfitsRefetchQuery type does not expose a cursor/pageInfo refetch contract, so no speculative pagination variables are sent.

X Ranking retrieval records the current season and all past seasons exposed by the SplatNet query. Each of the four rule rankings is retrieved through its own cursor query, in pages of up to 100 entries, with a bounded maximum of ten pages per rule and season. Records are stored as retrieval snapshots keyed by retrieval time, season, rule, and holder identity; later snapshots do not overwrite earlier ones. If a season or page request fails, available ranking records are retained and the feature is marked partial. The ranking source's rank value is preserved rather than recalculated after local filtering.

Challenge/Journey sync fetches each journey detail with at most two concurrent requests and falls back to the list item when an individual detail is unavailable. A missing detail response, detail request failure, or list connection reporting `hasNextPage` marks the sync partial; the available journey records are still retained. Event Match ranking sync similarly marks partial when a season's time-period group pagination fails, repeats a cursor, reaches its page cap while more pages remain, or an individual period detail cannot be retrieved. The partial result includes failure counters so the client can distinguish incomplete group history from missing period details. These flags report retrieval completeness; they do not imply that undocumented pagination contracts have been implemented.

## Worker deployment

The repository includes a GitHub Actions deployment workflow for the Cloudflare Worker. It deploys automatically when Worker source files change only when both repository Actions secrets are configured:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

If either secret is missing, the workflow intentionally skips deployment. Add both secrets in the repository's Settings → Secrets and variables → Actions, then run the **Deploy Cloudflare Worker** workflow manually. Do not put either value in source files, issues, or chat.

The Worker `/api/health` response includes a `version` field. The sync audit build reports `sync-audit-2026-12-24`, which can be used to confirm that the Worker code—not just the GitHub Pages frontend—has been deployed.

Saved outfits expose a `myOutfits` connection with `edges` and `pageInfo`, so the sync records `hasNextPage` and marks the result partial when the first response says more pages exist. The known `MyOutfitsRefetchQuery` is a pull-to-refresh operation, not a cursor-page operation: the public nxapi implementation calls it with an empty variables object, and its generated result type does not define pagination variables. Therefore do not send guessed `cursor`/`first` arguments to it. Keep the available outfits and partial flag until a verified pagination query or variable contract is available. Source reference: https://github.com/samuelthomas2774/nxapi/blob/main/src/api/splatnet3.ts (getMyOutfitsRefetch).

Event Match ranking pagination uses the persisted `EventMatchRankingSeasonRefetchQuery` with `cursor`, `first`, and `id`. Although one variable-type comment labels `id` as a time-period-group ID, the generated query result resolves the Relay `node` as `LeagueMatchRankingSeason` and returns that season's `leagueMatchRankingTimePeriodGroups` connection. The implementation therefore passes the season node ID (`season.id`); do not replace it with a group ID based only on the stale comment. This contract is schema-verified, but still requires a live SplatNet response test to confirm runtime behavior.
