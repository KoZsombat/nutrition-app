import assert from "node:assert/strict";
import { test } from "node:test";
import { historyCutoff } from "../src/lib/history.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const at = (iso: string) => ({ date: new Date(iso) });

test("historyCutoff keeps the current consecutive run of saved days", () => {
  const entries = [
    at("2026-12-20T12:00:00Z"),
    at("2026-12-19T12:00:00Z"),
    at("2026-12-17T12:00:00Z"),
    at("2026-12-10T12:00:00Z"),
  ];
  const cutoff = historyCutoff(entries, new Date("2026-12-20T18:00:00Z"));
  assert.ok(cutoff);
  assert.equal(cutoff.toISOString(), "2026-12-19T00:00:00.000Z");
});

test("historyCutoff keeps a run starting yesterday", () => {
  const entries = [at("2026-12-19T12:00:00Z"), at("2026-12-18T12:00:00Z")];
  const cutoff = historyCutoff(entries, new Date("2026-12-20T01:00:00Z"));
  assert.ok(cutoff);
  assert.equal(cutoff.toISOString(), "2026-12-18T00:00:00.000Z");
});

test("historyCutoff returns null when no recent run exists", () => {
  assert.equal(
    historyCutoff([at("2026-12-18T12:00:00Z")], new Date("2026-12-20T12:00:00Z")),
    null,
  );
  assert.equal(historyCutoff([], new Date("2026-12-20T12:00:00Z")), null);
});

test("historyCutoff stays on day boundaries", () => {
  const entries = [at("2026-12-20T23:59:00Z"), at("2026-12-19T00:01:00Z")];
  const cutoff = historyCutoff(entries, new Date("2026-12-20T23:59:30Z"));
  assert.ok(cutoff);
  const index = Math.floor(cutoff.getTime() / DAY_MS);
  assert.equal(index * DAY_MS, cutoff.getTime());
});
