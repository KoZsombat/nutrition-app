import "./setup-env.js";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { test } from "node:test";
import { Router, type Express, type RequestHandler } from "express";
import { Column, is, SQL, sql, StringChunk, Param } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { createApp, type AppOptions } from "../src/app.js";
import { recipe } from "../src/db/schemas/nutrition-schema.js";

// Split-build red tests for Task 1. Modules that do not exist yet are loaded
// dynamically so each test fails on its own missing seam.
// Each test builds its own app: the API rate limiter allows 30 requests per 5s per app.

type Row = Record<string, unknown> & { id: number; userId: string; isPublic: boolean; updatedAt: Date };
type RecipeJson = Record<string, unknown> & { id: number };

const A = "user-a";
const B = "user-b";
const C = "user-c";

const fakeRequireAuth: RequestHandler = (req, res, next) => {
  const id = req.headers["x-test-user"];
  if (typeof id !== "string" || !id) return res.sendStatus(401);
  res.locals.auth = { user: { id } } as unknown as Express.Locals["auth"];
  return next();
};

// ---- Fake DB: an in-memory store driven by the real drizzle condition objects.
// `where` clauses are compiled from drizzle SQL chunks into a JS predicate, so
// visibility/ownership filters in the implementation are really exercised.
// Column defaults (is_public false, empty arrays, timestamps) emulate Postgres.

const columnKeys = new Map<unknown, string>(
  Object.entries(recipe)
    .filter(([, column]) => is(column, Column))
    .map(([key, column]) => [column, key]),
);

function compileChunk(chunk: unknown, params: unknown[]): string {
  if (Array.isArray(chunk)) return chunk.map((c) => compileChunk(c, params)).join("");
  if (is(chunk, SQL)) return chunk.queryChunks.map((c) => compileChunk(c, params)).join("");
  if (is(chunk, StringChunk)) {
    return chunk.value
      .join("")
      .replace(/ <> | != /g, " !== ")
      .replace(/ = /g, " === ")
      .replace(/ and /gi, " && ")
      .replace(/ or /gi, " || ")
      .replace(/\bnot\b/gi, "!");
  }
  if (is(chunk, Column)) {
    const key = columnKeys.get(chunk);
    if (!key) throw new Error("fake db: unknown column in where clause");
    return `row[${JSON.stringify(key)}]`;
  }
  if (is(chunk, Param)) {
    params.push(chunk.value);
    return `$p[${params.length - 1}]`;
  }
  throw new Error(`fake db: unsupported where chunk ${String(chunk)}`);
}

function matches(cond: unknown, row: Row): boolean {
  if (cond === undefined) return true;
  const params: unknown[] = [];
  const expr = compileChunk(cond, params);
  const fn = new Function("row", "$p", `return (${expr});`) as (r: Row, p: unknown[]) => unknown;
  return Boolean(fn(row, params));
}

function findColumn(node: unknown): unknown {
  if (is(node, Column)) return node;
  if (is(node, SQL)) {
    for (const chunk of node.queryChunks) {
      const found = findColumn(chunk);
      if (found) return found;
    }
  }
  return undefined;
}

function toTime(value: unknown): number {
  return value instanceof Date ? value.getTime() : Number(value);
}

function comparator(order: unknown) {
  const key = columnKeys.get(findColumn(order));
  if (!key) throw new Error("fake db: unknown orderBy column");
  const text = new PgDialect().sqlToQuery(sql`${order}`).sql;
  const desc = /\bdesc\b/i.test(text);
  return (a: Row, b: Row) => {
    const diff = toTime(a[key]) - toTime(b[key]);
    return desc ? -diff : diff;
  };
}

type Store = { rows: Row[]; nextId: number };
type Kind = "select" | "insert" | "update" | "delete";

class FakeQuery implements PromiseLike<unknown[]> {
  private cond: unknown = undefined;
  private order: unknown = undefined;
  private max: number | undefined = undefined;
  private payload: Partial<Row> = {};

  constructor(
    private readonly store: Store,
    private readonly kind: Kind,
  ) {}

  from(_table?: unknown) {
    return this;
  }
  where(cond: unknown) {
    this.cond = cond;
    return this;
  }
  orderBy(order: unknown) {
    this.order = order;
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  values(v: Partial<Row>) {
    this.payload = v;
    return this;
  }
  set(v: Partial<Row>) {
    this.payload = v;
    return this;
  }
  returning(_fields?: unknown) {
    return this;
  }

  then<R1 = unknown[], R2 = never>(
    onOk?: ((value: unknown[]) => R1 | PromiseLike<R1>) | null,
    onErr?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): Promise<R1 | R2> {
    return this.run().then(onOk, onErr);
  }

  private run(): Promise<unknown[]> {
    const copy = (rows: Row[]) => rows.map((r) => ({ ...r }));
    const rows = this.store.rows;
    switch (this.kind) {
      case "select": {
        let out = rows.filter((r) => matches(this.cond, r));
        if (this.order !== undefined) out = [...out].sort(comparator(this.order));
        if (this.max !== undefined) out = out.slice(0, this.max);
        return Promise.resolve(copy(out));
      }
      case "insert": {
        const now = new Date();
        const row: Row = {
          id: this.store.nextId++,
          userId: "",
          title: "",
          description: "",
          image: null,
          servings: null,
          ingredients: [],
          steps: [],
          sourceUrl: null,
          sourceType: "manual",
          isPublic: false,
          createdAt: now,
          updatedAt: now,
          ...this.payload,
        } as Row;
        rows.push(row);
        return Promise.resolve(copy([row]));
      }
      case "update": {
        const hit = rows.filter((r) => matches(this.cond, r));
        for (const r of hit) Object.assign(r, this.payload, { updatedAt: new Date() });
        return Promise.resolve(copy(hit));
      }
      case "delete": {
        const hit = rows.filter((r) => matches(this.cond, r));
        this.store.rows = rows.filter((r) => !hit.includes(r));
        return Promise.resolve(copy(hit));
      }
    }
  }
}

function fakeDb(rows: Row[]) {
  const store: Store = { rows, nextId: 100 };
  return {
    store,
    select: (_fields?: unknown) => new FakeQuery(store, "select"),
    insert: (_table?: unknown) => new FakeQuery(store, "insert"),
    update: (_table?: unknown) => new FakeQuery(store, "update"),
    delete: (_table?: unknown) => new FakeQuery(store, "delete"),
  };
}

function makeRow(partial: Partial<Row> & Pick<Row, "id" | "userId" | "isPublic" | "updatedAt">): Row {
  return {
    title: `Recipe ${partial.id}`,
    description: "",
    image: null,
    servings: null,
    ingredients: [],
    steps: [],
    sourceUrl: null,
    sourceType: "manual",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    ...partial,
  } as Row;
}

const d = (iso: string) => new Date(iso);

// id 1: A public (old), 2: A private, 3: B public, 4: B private, 5: A public (newest)
function seedRows(): Row[] {
  return [
    makeRow({ id: 1, userId: A, title: "A public old", isPublic: true, updatedAt: d("2026-01-01T00:00:00Z") }),
    makeRow({ id: 2, userId: A, title: "A private secret", isPublic: false, updatedAt: d("2026-03-01T00:00:00Z") }),
    makeRow({ id: 3, userId: B, title: "B public", isPublic: true, updatedAt: d("2026-02-01T00:00:00Z") }),
    makeRow({ id: 4, userId: B, title: "B private secret", isPublic: false, updatedAt: d("2026-04-01T00:00:00Z") }),
    makeRow({ id: 5, userId: A, title: "A public newest", isPublic: true, updatedAt: d("2026-05-01T00:00:00Z") }),
  ];
}

const VIEW_KEYS = [
  "createdAt",
  "description",
  "id",
  "image",
  "ingredients",
  "isOwner",
  "isPublic",
  "servings",
  "sourceType",
  "sourceUrl",
  "steps",
  "title",
  "updatedAt",
];

// ---- HTTP helpers

type Res = { status: number; body: unknown };

async function call(
  base: string,
  method: string,
  path: string,
  opts: { user?: string; body?: unknown } = {},
): Promise<Res> {
  const headers: Record<string, string> = {};
  if (opts.user) headers["x-test-user"] = opts.user;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const init: RequestInit = { method, headers };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  const res = await fetch(base + path, init);
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    // non-JSON body (e.g. sendStatus text)
  }
  return { status: res.status, body };
}

async function withServer<T>(app: Express, fn: (base: string) => Promise<T>): Promise<T> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

async function loadModule(path: string): Promise<Record<string, unknown>> {
  return (await import(path)) as Record<string, unknown>;
}

async function loadDiscovery(): Promise<RequestHandler> {
  const mod = await loadModule("../src/routes/recipe-discovery.js");
  assert.equal(typeof mod.createRecipeDiscoveryRouter, "function", "recipe-discovery.ts must export createRecipeDiscoveryRouter");
  return (mod.createRecipeDiscoveryRouter as (executor: unknown) => RequestHandler)(fakeDb(seedRows()));
}

function discoveryApp(router: RequestHandler): Express {
  return createApp({
    requireAuth: fakeRequireAuth,
    routers: { recipes: router } as NonNullable<AppOptions["routers"]>,
  });
}

// ---- Migration and schema

test("migration adds recipe.is_public as boolean not null default false", () => {
  const dir = fileURLToPath(new URL("../drizzle/", import.meta.url));
  const folders = readdirSync(dir).filter((name) => existsSync(`${dir}${name}/migration.sql`));
  const matching = folders.filter((name) =>
    /ALTER TABLE "recipe"\s+ADD COLUMN "is_public"\s+boolean\s+DEFAULT\s+false\s+NOT NULL/i.test(
      readFileSync(`${dir}${name}/migration.sql`, "utf8"),
    ),
  );
  assert.equal(matching.length, 1, `expected one migration adding recipe.is_public, found ${matching.length}`);
  const folder = matching[0] ?? "";
  assert.ok(folder > "20261201134412_glorious_misty_knight", "is_public migration must be newer than existing migrations");
  const snapshot = readFileSync(`${dir}${folder}/snapshot.json`, "utf8");
  assert.match(snapshot, /"is_public"/, "drizzle snapshot must include is_public");
});

test("recipe schema declares isPublic as a not-null boolean defaulting to false", () => {
  const column = (recipe as unknown as Record<string, unknown>)["isPublic"];
  assert.ok(is(column, Column), "recipe.isPublic column must exist");
  assert.equal(column.name, "is_public");
  assert.equal(column.dataType, "boolean");
  assert.equal(column.notNull, true);
  assert.equal(column.hasDefault, true);
  assert.equal(column.default, false);
});

// ---- Pure helper seam (lib/recipe-view.ts)

test("toRecipeView strips userId and sets isOwner from the viewer", async () => {
  const mod = await loadModule("../src/lib/recipe-view.js");
  const toRecipeView = mod.toRecipeView as (row: Row, viewerId: string) => RecipeJson;
  assert.equal(typeof toRecipeView, "function", "recipe-view.ts must export toRecipeView");
  const row = seedRows()[0] as Row;
  const own = toRecipeView(row, A);
  const other = toRecipeView(row, B);
  assert.deepEqual(Object.keys(own).sort(), VIEW_KEYS);
  assert.equal(own.isOwner, true);
  assert.equal(other.isOwner, false);
  assert.equal("userId" in other, false);
  assert.equal(other.isPublic, true);
});

test("listPublicRecipeViews returns public recipes newest first, including the viewer's own", async () => {
  const mod = await loadModule("../src/lib/recipe-view.js");
  const list = mod.listPublicRecipeViews as (executor: unknown, viewer: string) => Promise<RecipeJson[]>;
  assert.equal(typeof list, "function", "recipe-view.ts must export listPublicRecipeViews");
  const views = await list(fakeDb(seedRows()), A);
  assert.deepEqual(views.map((v) => v.id), [5, 3, 1]);
  assert.deepEqual(views.map((v) => v.isOwner), [true, false, true]);
});

test("getVisibleRecipeView hides another user's private recipe and returns null", async () => {
  const mod = await loadModule("../src/lib/recipe-view.js");
  const get = mod.getVisibleRecipeView as (executor: unknown, viewer: string, id: number) => Promise<RecipeJson | null>;
  assert.equal(typeof get, "function", "recipe-view.ts must export getVisibleRecipeView");
  assert.equal(await get(fakeDb(seedRows()), B, 2), null);
  assert.equal(await get(fakeDb(seedRows()), C, 4), null);
  assert.equal((await get(fakeDb(seedRows()), A, 3))?.isOwner, false);
  assert.equal((await get(fakeDb(seedRows()), A, 2))?.isOwner, true);
});

// ---- Owner create/update (routes/recipe.ts via createRecipeRouter)

async function ownerApp(rows: Row[]) {
  const mod = await loadModule("../src/routes/recipe.js");
  assert.equal(typeof mod.createRecipeRouter, "function", "recipe.ts must export createRecipeRouter(executor)");
  const router = (mod.createRecipeRouter as (executor: unknown) => RequestHandler)(fakeDb(rows));
  return createApp({ requireAuth: fakeRequireAuth, routers: { recipe: router } });
}

test("owner create omitting isPublic stores and returns false", async () => {
  const rows: Row[] = [];
  await withServer(await ownerApp(rows), async (base) => {
    const res = await call(base, "POST", `/api/recipe/${A}`, { user: A, body: { title: "Soup" } });
    assert.equal(res.status, 201);
    assert.equal((res.body as RecipeJson).isPublic, false);
  });
});

test("owner create accepts isPublic true", async () => {
  const rows: Row[] = [];
  await withServer(await ownerApp(rows), async (base) => {
    const res = await call(base, "POST", `/api/recipe/${A}`, { user: A, body: { title: "Soup", isPublic: true } });
    assert.equal(res.status, 201);
    assert.equal((res.body as RecipeJson).isPublic, true);
  });
});

test("owner update toggles isPublic in both directions and rejects non-boolean", async () => {
  const rows = seedRows();
  await withServer(await ownerApp(rows), async (base) => {
    const on = await call(base, "PUT", `/api/recipe/${A}/2`, { user: A, body: { isPublic: true } });
    assert.equal(on.status, 200);
    assert.equal((on.body as RecipeJson).isPublic, true);
    const off = await call(base, "PUT", `/api/recipe/${A}/2`, { user: A, body: { isPublic: false } });
    assert.equal(off.status, 200);
    assert.equal((off.body as RecipeJson).isPublic, false);
    const bad = await call(base, "PUT", `/api/recipe/${A}/2`, { user: A, body: { isPublic: "yes" } });
    assert.equal(bad.status, 400);
  });
});

test("owner list and detail include isPublic", async () => {
  const rows = seedRows();
  await withServer(await ownerApp(rows), async (base) => {
    const list = await call(base, "GET", `/api/recipe/${A}`, { user: A });
    assert.equal(list.status, 200);
    const items = list.body as RecipeJson[];
    assert.ok(items.every((item) => typeof item.isPublic === "boolean"));
    const detail = await call(base, "GET", `/api/recipe/${A}/2`, { user: A });
    assert.equal(detail.status, 200);
    assert.equal((detail.body as RecipeJson).isPublic, false);
  });
});

test("another user cannot update or delete an owner's recipe", async () => {
  const rows = seedRows();
  await withServer(await ownerApp(rows), async (base) => {
    // B's own scope: the recipe is A's, so the owner-scoped query matches nothing.
    const put = await call(base, "PUT", `/api/recipe/${B}/2`, { user: B, body: { title: "hijacked", isPublic: true } });
    assert.equal(put.status, 404);
    const del = await call(base, "DELETE", `/api/recipe/${B}/2`, { user: B });
    assert.equal(del.status, 404);
    // Addressing A's scope with B's session stays blocked by requireSelf.
    const crossScope = await call(base, "PUT", `/api/recipe/${A}/2`, { user: B, body: { isPublic: true } });
    assert.equal(crossScope.status, 403);
    assert.equal(rows.find((r) => r.id === 2)?.title, "A private secret");
    assert.equal(rows.find((r) => r.id === 2)?.isPublic, false);
  });
});

// ---- Discovery router over HTTP (routes/recipe-discovery.ts)

test("discovery endpoints require authentication", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    assert.equal((await call(base, "GET", "/api/recipes/public")).status, 401);
    assert.equal((await call(base, "GET", "/api/recipes/1")).status, 401);
  });
});

test("public list includes all public recipes incl. own, newest first, no private, no userId", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    const res = await call(base, "GET", "/api/recipes/public", { user: A });
    assert.equal(res.status, 200);
    const items = res.body as RecipeJson[];
    assert.deepEqual(items.map((i) => i.id), [5, 3, 1]);
    assert.deepEqual(items.map((i) => i.isOwner), [true, false, true]);
    for (const item of items) {
      assert.deepEqual(Object.keys(item).sort(), VIEW_KEYS);
      assert.equal(item.isPublic, true);
      assert.equal("userId" in item, false);
    }
  });
});

test("public list is the same for another signed-in user", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    const res = await call(base, "GET", "/api/recipes/public", { user: C });
    assert.equal(res.status, 200);
    const items = res.body as RecipeJson[];
    assert.deepEqual(items.map((i) => i.id), [5, 3, 1]);
    assert.ok(items.every((i) => i.isOwner === false));
  });
});

test("detail returns the owner's own private recipe with isOwner true", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    const res = await call(base, "GET", "/api/recipes/2", { user: A });
    assert.equal(res.status, 200);
    const item = res.body as RecipeJson;
    assert.equal(item.isOwner, true);
    assert.equal(item.isPublic, false);
    assert.deepEqual(Object.keys(item).sort(), VIEW_KEYS);
    assert.equal("userId" in item, false);
  });
});

test("detail returns another user's public recipe with isOwner false and no userId", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    const res = await call(base, "GET", "/api/recipes/3", { user: A });
    assert.equal(res.status, 200);
    const item = res.body as RecipeJson;
    assert.equal(item.isOwner, false);
    assert.equal(item.title, "B public");
    assert.deepEqual(Object.keys(item).sort(), VIEW_KEYS);
    assert.equal("userId" in item, false);
  });
});

test("detail hides another user's private recipe as 404 without leaking its content", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    const res = await call(base, "GET", "/api/recipes/4", { user: A });
    assert.equal(res.status, 404);
    assert.equal(JSON.stringify(res.body ?? "").includes("B private secret"), false);
    const missing = await call(base, "GET", "/api/recipes/999", { user: A });
    assert.equal(missing.status, 404);
  });
});

test("detail rejects invalid ids with 400 and never parses 'public' as an id", async () => {
  const app = discoveryApp(await loadDiscovery());
  await withServer(app, async (base) => {
    assert.equal((await call(base, "GET", "/api/recipes/abc", { user: A })).status, 400);
    assert.equal((await call(base, "GET", "/api/recipes/0", { user: A })).status, 400);
    assert.equal((await call(base, "GET", "/api/recipes/public", { user: A })).status, 200);
  });
});

// ---- App mount (app.ts)

test("/api/recipes is mounted with auth only while /api/recipe/:id stays self-checked", async () => {
  const okRouter = Router().get("/", (_req, res) => res.sendStatus(200));
  const app = createApp({
    requireAuth: fakeRequireAuth,
    routers: { recipes: await loadDiscovery(), recipe: okRouter } as NonNullable<AppOptions["routers"]>,
  });
  await withServer(app, async (base) => {
    // Auth-only: any signed-in user may call the discovery list (no self constraint).
    assert.equal((await call(base, "GET", "/api/recipes/public", { user: B })).status, 200);
    assert.equal((await call(base, "GET", "/api/recipes/public")).status, 401);
    // Owner-scoped API still denies cross-user access.
    assert.equal((await call(base, "GET", `/api/recipe/${A}`, { user: B })).status, 403);
    assert.equal((await call(base, "GET", `/api/recipe/${A}`, { user: A })).status, 200);
  });
});
