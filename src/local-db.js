const BATCH_SIZE = 200;
const LEGACY_STORE = "records";
const STORE_DEFINITIONS = [
  ["battle_records", ["accountId", "id"], [["by_account", "accountId"], ["by_account_date", ["accountId", "date"]]]],
  ["salmon_records", ["accountId", "id"], [["by_account", "accountId"], ["by_account_date", ["accountId", "date"]]]],
  ["battle_details", ["accountId", "id"], [["by_account", "accountId"]]],
  ["salmon_details", ["accountId", "id"], [["by_account", "accountId"]]],
  ["import_staging", ["jobId", "kind", "id"], [["by_job", "jobId"]]],
  ["migration_state", "key", []]
];

const DATASETS = [
  { key: "battles", store: "battle_records", kind: "rows" },
  { key: "jobs", store: "salmon_records", kind: "rows" },
  { key: "battleDetails", store: "battle_details", kind: "details" },
  { key: "coopDetails", store: "salmon_details", kind: "details" }
];

export function chunkRows(rows, size = BATCH_SIZE) {
  const chunks = [];
  for (let index = 0; index < rows.length; index += size) chunks.push(rows.slice(index, index + size));
  return chunks;
}

export function diffRecords(previousRows, nextRows) {
  const previous = new Map((Array.isArray(previousRows) ? previousRows : []).filter(row => row?.id != null).map(row => [String(row.id), row]));
  const next = new Map((Array.isArray(nextRows) ? nextRows : []).filter(row => row?.id != null).map(row => [String(row.id), row]));
  const upsert = [];
  const deleteIds = [];
  for (const [id, row] of next) {
    const old = previous.get(id);
    if (!old || (!Object.is(old, row) && JSON.stringify(old) !== JSON.stringify(row))) upsert.push(row);
  }
  for (const id of previous.keys()) if (!next.has(id)) deleteIds.push(id);
  return { upsert, deleteIds };
}

export function diffDetails(previousDetails, nextDetails) {
  const previous = previousDetails && typeof previousDetails === "object" ? previousDetails : {};
  const next = nextDetails && typeof nextDetails === "object" ? nextDetails : {};
  const upsert = [];
  const deleteIds = [];
  for (const [id, value] of Object.entries(next)) {
    if (!Object.prototype.hasOwnProperty.call(previous, id) || (!Object.is(previous[id], value) && JSON.stringify(previous[id]) !== JSON.stringify(value))) upsert.push([id, value]);
  }
  for (const id of Object.keys(previous)) if (!Object.prototype.hasOwnProperty.call(next, id)) deleteIds.push(id);
  return { upsert, deleteIds };
}

export function upgradeLocalDatabase(db) {
  for (const [name, keyPath, indexes] of STORE_DEFINITIONS) {
    if (!db.objectStoreNames.contains(name)) {
      const store = db.createObjectStore(name, { keyPath });
      for (const [indexName, path] of indexes) store.createIndex(indexName, path, { unique: false });
    }
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexeddb_request_failed"));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("indexeddb_transaction_failed"));
    tx.onabort = () => reject(tx.error || new Error("indexeddb_transaction_aborted"));
  });
}

async function getValue(db, storeName, key) {
  const tx = db.transaction(storeName, "readonly");
  const result = await requestResult(tx.objectStore(storeName).get(key));
  await transactionDone(tx);
  return result?.value;
}

async function putState(db, state) {
  const tx = db.transaction("migration_state", "readwrite");
  tx.objectStore("migration_state").put(state);
  await transactionDone(tx);
}

async function getState(db, key) {
  const tx = db.transaction("migration_state", "readonly");
  const value = await requestResult(tx.objectStore("migration_state").get(key));
  await transactionDone(tx);
  return value;
}

async function getAccountRows(db, storeName, accountId) {
  const tx = db.transaction(storeName, "readonly");
  const rows = await requestResult(tx.objectStore(storeName).index("by_account").getAll(IDBKeyRange.only(accountId)));
  await transactionDone(tx);
  return rows || [];
}

async function getAccountRowsPage(db, storeName, accountId, offset = 0, limit = 100, order = "newest") {
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const index = tx.objectStore(storeName).index("by_account_date");
  const range = IDBKeyRange.bound([accountId, ""], [accountId, "\uffff"]);
  const rows = [];
  let skipped = 0;
  await new Promise((resolve, reject) => {
    const request = index.openCursor(range, order === "oldest" ? "next" : "prev");
    request.onerror = () => reject(request.error || new Error("indexeddb_cursor_failed"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve();
      if (skipped < offset) { skipped++; cursor.continue(); return; }
      if (rows.length < limit) { rows.push(cursor.value); cursor.continue(); return; }
      resolve();
    };
  });
  await done;
  return rows;
}

async function getAccountDetailsForIds(db, storeName, accountId, ids) {
  if (!ids.length) return {};
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const store = tx.objectStore(storeName);
  const pairs = await Promise.all(ids.map(id => requestResult(store.get([accountId, String(id)]))));
  await done;
  return Object.fromEntries(pairs.filter(Boolean).map(row => [row.id, row.value]));
}

async function readAccountPage(db, accountId, dataset, offset, limit, order = "newest") {
  const storeName = dataset === "battle" ? "battle_records" : "salmon_records";
  const detailStore = dataset === "battle" ? "battle_details" : "salmon_details";
  const rows = await getAccountRowsPage(db, storeName, accountId, offset, limit, order);
  const details = await getAccountDetailsForIds(db, detailStore, accountId, rows.map(row => row.id));
  const total = await countAccountRows(db, storeName, accountId);
  return { rows: rows.map(row => row.value), details, hasMore: offset + rows.length < total, total };
}


async function countAccountRows(db, storeName, accountId) {
  const tx = db.transaction(storeName, "readonly");
  const count = await requestResult(tx.objectStore(storeName).index("by_account").count(IDBKeyRange.only(accountId)));
  await transactionDone(tx);
  return count;
}

async function putBatch(db, storeName, rows) {
  if (!rows.length) return;
  const tx = db.transaction(storeName, "readwrite");
  const store = tx.objectStore(storeName);
  for (const row of rows) store.put(row);
  await transactionDone(tx);
}

async function deleteAccountRows(db, storeName, accountId) {
  const tx = db.transaction(storeName, "readwrite");
  const request = tx.objectStore(storeName).index("by_account").openCursor(IDBKeyRange.only(accountId));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.delete();
    cursor.continue();
  };
  await transactionDone(tx);
}

async function deleteRecordIds(db, storeName, accountId, ids) {
  for (const group of chunkRows(ids)) {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    for (const id of group) store.delete([accountId, String(id)]);
    await transactionDone(tx);
  }
}

function rowEntries(value, kind) {
  if (kind === "rows") {
    return (Array.isArray(value) ? value : []).map((row, index) => ({
      id: String(row?.id ?? "__legacy_" + index),
      date: String(row?.date ?? ""),
      value: row
    }));
  }
  return Object.entries(value && typeof value === "object" && !Array.isArray(value) ? value : {}).map(([id, detail]) => ({
    id: String(id),
    value: detail
  }));
}

async function writeDataset(db, accountId, dataset, nextValue, previousValue, preserveUnloaded = false) {
  const entries = rowEntries(nextValue, dataset.kind);
  const storeName = dataset.store;
  if (previousValue !== undefined) {
    const diff = dataset.kind === "rows" ? diffRecords(previousValue, nextValue) : diffDetails(previousValue, nextValue);
    const upserts = dataset.kind === "rows"
      ? diff.upsert.map(row => ({ accountId, id: String(row.id), date: String(row.date ?? ""), value: row }))
      : diff.upsert.map(([id, value]) => ({ accountId, id: String(id), value }));
    if (!preserveUnloaded) await deleteRecordIds(db, storeName, accountId, diff.deleteIds);
    for (const group of chunkRows(upserts)) await putBatch(db, storeName, group);
    return;
  }
  if (!entries.length) {
    await deleteAccountRows(db, storeName, accountId);
    return;
  }
  const rows = entries.map(row => ({ ...row, accountId }));
  for (const group of chunkRows(rows)) await putBatch(db, storeName, group);
}

async function migrateDataset(db, accountId, dataset, state, stateKey) {
  const legacy = await getValue(db, LEGACY_STORE, accountId + ":" + dataset.key);
  const entries = rowEntries(legacy, dataset.kind);
  let offset = state?.dataset === dataset.key ? Math.max(0, Number(state.offset) || 0) : 0;
  for (let index = offset; index < entries.length; index += BATCH_SIZE) {
    const rows = entries.slice(index, index + BATCH_SIZE).map(row => ({ ...row, accountId }));
    await putBatch(db, dataset.store, rows);
    await putState(db, { key: stateKey, status: "running", dataset: dataset.key, offset: Math.min(index + BATCH_SIZE, entries.length), updatedAt: Date.now() });
  }
  return { ...state, key: stateKey, status: "running", dataset: dataset.key, offset: entries.length, updatedAt: Date.now() };
}

export async function ensureAccountMigrated(db, accountId) {
  if (!db || !accountId) throw new Error("account_required");
  const stateKey = String(accountId) + ":record-store-v4";
  let state = await getState(db, stateKey);
  if (state?.status === "complete") return state;
  const resumeIndex = state?.dataset ? Math.max(0, DATASETS.findIndex(dataset => dataset.key === state.dataset)) : 0;
  for (let index = resumeIndex; index < DATASETS.length; index++) {
    state = await migrateDataset(db, accountId, DATASETS[index], state, stateKey);
  }
  const counts = {};
  for (const dataset of DATASETS) {
    counts[dataset.key] = await countAccountRows(db, dataset.store, accountId);
  }
  const expected = {};
  for (const dataset of DATASETS) {
    const legacy = await getValue(db, LEGACY_STORE, accountId + ":" + dataset.key);
    const entries = rowEntries(legacy, dataset.kind);
    expected[dataset.key] = new Set(entries.map(row => row.id)).size;
    if (counts[dataset.key] < expected[dataset.key]) throw new Error("migration_validation_failed:" + dataset.key);
  }
  state = { key: stateKey, status: "complete", version: 4, counts, updatedAt: Date.now() };
  await putState(db, state);
  return state;
}

export async function readAccountData(db, accountId, options = {}) {
  await ensureAccountMigrated(db, accountId);
  const [profile, friends] = await Promise.all([
    getValue(db, LEGACY_STORE, accountId + ":profile"),
    getValue(db, LEGACY_STORE, accountId + ":friends")
  ]);
  if (Number.isFinite(options.limit) && options.limit > 0) {
    const [battlePage, salmonPage] = await Promise.all([
      readAccountPage(db, accountId, "battle", 0, options.limit, options.battleOrder || "newest"),
      readAccountPage(db, accountId, "salmon", 0, options.limit, options.salmonOrder || "newest")
    ]);
    return {
      profile: profile ?? null,
      friends: Array.isArray(friends) ? friends : [],
      battles: battlePage.rows,
      battleDetails: battlePage.details,
      jobs: salmonPage.rows,
      coopDetails: salmonPage.details,
      battleHasMore: battlePage.hasMore,
      salmonHasMore: salmonPage.hasMore,
      battleTotalCount: battlePage.total,
      salmonTotalCount: salmonPage.total
    };
  }
  const [battles, jobs, battleRows, salmonRows] = await Promise.all([
    getAccountRows(db, "battle_records", accountId),
    getAccountRows(db, "salmon_records", accountId),
    getAccountRows(db, "battle_details", accountId),
    getAccountRows(db, "salmon_details", accountId)
  ]);
  const byDate = (a, b) => String(b.date || "").localeCompare(String(a.date || ""));
  return {
    profile: profile ?? null,
    friends: Array.isArray(friends) ? friends : [],
    battles: battles.map(row => row.value).sort(byDate),
    jobs: jobs.map(row => row.value).sort(byDate),
    battleDetails: Object.fromEntries(battleRows.map(row => [row.id, row.value])),
    coopDetails: Object.fromEntries(salmonRows.map(row => [row.id, row.value]))
  };
}

export async function readAccountDataPage(db, accountId, kind, offset, limit = 100, options = {}) {
  await ensureAccountMigrated(db, accountId);
  return readAccountPage(db, accountId, kind, offset, limit, options.order || "newest");
}

export async function writeAccountData(db, accountId, nextData, previousData, options = {}) {
  await ensureAccountMigrated(db, accountId);
  const tx = db.transaction(LEGACY_STORE, "readwrite");
  const store = tx.objectStore(LEGACY_STORE);
  store.put({ key: accountId + ":profile", value: nextData.profile ?? null });
  store.put({ key: accountId + ":friends", value: Array.isArray(nextData.friends) ? nextData.friends : [] });
  await transactionDone(tx);
  for (const dataset of DATASETS) {
    await writeDataset(db, accountId, dataset, nextData[dataset.key], previousData ? previousData[dataset.key] : undefined, options.preserveUnloaded === true);
  }
}


export async function writeImportedBatch(db, accountId, batch) {
  if (!db || !accountId) throw new Error("account_required");
  const tx = db.transaction(["battle_records", "salmon_records", "battle_details", "salmon_details"], "readwrite");
  const putRecords = (storeName, rows) => {
    const store = tx.objectStore(storeName);
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row || row.id == null) continue;
      store.put({ accountId, id: String(row.id), date: String(row.date ?? ""), value: row });
    }
  };
  const putDetails = (storeName, details) => {
    const store = tx.objectStore(storeName);
    for (const [id, value] of Object.entries(details && typeof details === "object" ? details : {})) {
      store.put({ accountId, id: String(id), value });
    }
  };
  putRecords("battle_records", batch?.battles);
  putRecords("salmon_records", batch?.jobs);
  putDetails("battle_details", batch?.battleDetails);
  putDetails("salmon_details", batch?.coopDetails);
  await transactionDone(tx);
}

export async function stageImportRows(db, jobId, rows) {
  for (const group of chunkRows(rows)) {
    const tx = db.transaction("import_staging", "readwrite");
    const store = tx.objectStore("import_staging");
    for (const row of group) store.put({ jobId, kind: row.kind, id: String(row.id), summary: row.summary, detail: row.detail, createdAt: Date.now() });
    await transactionDone(tx);
  }
}

export async function readImportStage(db, jobId) {
  const tx = db.transaction("import_staging", "readonly");
  const rows = await requestResult(tx.objectStore("import_staging").index("by_job").getAll(IDBKeyRange.only(jobId)));
  await transactionDone(tx);
  return rows || [];
}

export async function clearImportStage(db, jobId) {
  const tx = db.transaction("import_staging", "readwrite");
  const request = tx.objectStore("import_staging").index("by_job").openCursor(IDBKeyRange.only(jobId));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    cursor.delete();
    cursor.continue();
  };
  await transactionDone(tx);
}


export async function writeAccountsAtomically(db, updates, accountList) {
  const storeNames = [LEGACY_STORE, ...DATASETS.map(dataset => dataset.store)];
  const tx = db.transaction(storeNames, "readwrite");
  const legacy = tx.objectStore(LEGACY_STORE);
  legacy.put({ key: "__accounts__", value: accountList });
  for (const update of updates) {
    legacy.put({ key: update.id + ":profile", value: update.data.profile ?? null });
    legacy.put({ key: update.id + ":friends", value: Array.isArray(update.data.friends) ? update.data.friends : [] });
    for (const dataset of DATASETS) {
      const previous = update.previous?.[dataset.key];
      const next = update.data[dataset.key];
      const store = tx.objectStore(dataset.store);
      const isEmpty = dataset.kind === "rows" ? !Array.isArray(next) || next.length === 0 : !next || typeof next !== "object" || Object.keys(next).length === 0;
      if (isEmpty) {
        const request = store.index("by_account").openCursor(IDBKeyRange.only(update.id));
        request.onsuccess = () => { const cursor = request.result; if (!cursor) return; cursor.delete(); cursor.continue(); };
        continue;
      }
      const diff = dataset.kind === "rows" ? diffRecords(previous, next) : diffDetails(previous, next);
      const values = dataset.kind === "rows"
        ? diff.upsert.map(row => ({ accountId: update.id, id: String(row.id), date: String(row.date ?? ""), value: row }))
        : diff.upsert.map(([id, value]) => ({ accountId: update.id, id: String(id), value }));
      for (const row of values) store.put(row);
    }
  }
  await transactionDone(tx);
}


export async function cleanupStaleImportStages(db, maxAgeMs = 24 * 60 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  const tx = db.transaction("import_staging", "readwrite");
  const request = tx.objectStore("import_staging").openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    if (!Number.isFinite(Number(cursor.value.createdAt)) || Number(cursor.value.createdAt) < cutoff) cursor.delete();
    cursor.continue();
  };
  await transactionDone(tx);
}

export async function readAllAccountRecords(db, accountId, kind, onProgress) {
  await ensureAccountMigrated(db, accountId);
  const storeName = kind === "battle" ? "battle_records" : "salmon_records";
  const total = await countAccountRows(db, storeName, accountId);
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const range = IDBKeyRange.only(accountId);
  const rows = [];
  let reported = 0;
  await new Promise((resolve, reject) => {
    const request = tx.objectStore(storeName).index("by_account").openCursor(range);
    request.onerror = () => reject(request.error || new Error("indexeddb_cursor_failed"));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) { if (typeof onProgress === "function") onProgress(rows.length, total); resolve(); return; }
      rows.push(cursor.value.value);
      if (typeof onProgress === "function" && (rows.length - reported >= 100 || rows.length === total)) {
        reported = rows.length;
        onProgress(rows.length, total);
      }
      cursor.continue();
    };
  });
  await done;
  return rows.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

export async function readAccountDetailsByIds(db, accountId, kind, ids) {
  await ensureAccountMigrated(db, accountId);
  const storeName = kind === "battle" ? "battle_details" : "salmon_details";
  return getAccountDetailsForIds(db, storeName, accountId, (Array.isArray(ids) ? ids : []).map(String));
}

export async function readAllAccountDetails(db, accountId, kind) {
  await ensureAccountMigrated(db, accountId);
  const storeName = kind === "battle" ? "battle_details" : "salmon_details";
  const tx = db.transaction(storeName, "readonly");
  const done = transactionDone(tx);
  const rows = await requestResult(tx.objectStore(storeName).index("by_account").getAll(IDBKeyRange.only(accountId)));
  await done;
  return Object.fromEntries((rows || []).map(row => [String(row.id), row.value]));
}
