import test from "node:test";
import assert from "node:assert/strict";
import { chunkRows, diffRecords, diffDetails } from "../src/local-db.js";

test("chunkRows splits large collections without losing order", () => {
  const rows = Array.from({ length: 451 }, (_, index) => index);
  const chunks = chunkRows(rows, 200);
  assert.deepEqual(chunks.map(chunk => chunk.length), [200, 200, 51]);
  assert.deepEqual(chunks.flat(), rows);
});

test("diffRecords writes only new or changed rows and removes deleted IDs", () => {
  const previous = [
    { id: "same", value: 1 },
    { id: "changed", value: 1 },
    { id: "deleted", value: 1 }
  ];
  const next = [
    { id: "same", value: 1 },
    { id: "changed", value: 2 },
    { id: "new", value: 3 }
  ];
  const diff = diffRecords(previous, next);
  assert.deepEqual(diff.upsert.map(row => row.id), ["changed", "new"]);
  assert.deepEqual(diff.deleteIds, ["deleted"]);
});

test("diffDetails preserves unchanged detail payloads and detects replacements", () => {
  const previous = { a: { value: 1 }, b: { value: 2 }, c: { value: 3 } };
  const next = { a: { value: 1 }, b: { value: 4 }, d: { value: 5 } };
  const diff = diffDetails(previous, next);
  assert.deepEqual(diff.upsert, [["b", { value: 4 }], ["d", { value: 5 }]]);
  assert.deepEqual(diff.deleteIds, ["c"]);
});
