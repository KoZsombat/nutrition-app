import "./setup-env.js";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { Router, type RequestHandler } from "express";
import { createApp } from "../src/app.js";

const probe: RequestHandler = (req, res) => {
  const body: unknown = req.body;
  const size =
    body && typeof body === "object" && "data" in body && typeof body.data === "string"
      ? body.data.length
      : 0;
  res.status(200).json({ size });
};
const probeRouter = Router().use(probe);

const fakeRequireAuth: RequestHandler = (req, res, next) => {
  const id = req.headers["x-test-user"];
  if (typeof id !== "string" || !id) return res.sendStatus(401);
  // Test double for the Better Auth session shape.
  res.locals.auth = { user: { id } } as unknown as Express.Locals["auth"];
  return next();
};

function buildApp() {
  return createApp({
    requireAuth: fakeRequireAuth,
    routers: {
      user: probeRouter,
      food: probeRouter,
      meal: probeRouter,
      consumed: probeRouter,
      history: probeRouter,
      intake: probeRouter,
      load: probeRouter,
      recipe: probeRouter,
      off: probeRouter,
    },
  });
}

async function start(app: ReturnType<typeof createApp>) {
  const server: Server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  return {
    base,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}

function bigJson(marker: string, size = 100_000) {
  return JSON.stringify({ data: marker.repeat(size), marker });
}

test("auth rejects an oversized body before any JSON parsing", async () => {
  const app = buildApp();
  const server = await start(app);
  try {
    const body = bigJson("x");
    const unauthorized = await fetch(`${server.base}/api/load/u1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(unauthorized.status, 401);
    await unauthorized.body?.cancel();

    const authorized = await fetch(`${server.base}/api/load/u1`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "u1" },
      body,
    });
    assert.equal(authorized.status, 413);
    await authorized.body?.cancel();
  } finally {
    await server.close();
  }
});

test("recipe routes keep the 5 MB JSON limit while other routes use the small limit", async () => {
  const app = buildApp();
  const server = await start(app);
  try {
    const body = bigJson("r");
    const recipe = await fetch(`${server.base}/api/recipe/u1/import`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "u1" },
      body,
    });
    assert.equal(recipe.status, 200);
    const payload = (await recipe.json()) as { size: number };
    assert.equal(payload.size, 100_000);

    const food = await fetch(`${server.base}/api/food/u1`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": "u1" },
      body: JSON.stringify({ data: "f".repeat(70_000) }),
    });
    assert.equal(food.status, 413);
    await food.body?.cancel();
  } finally {
    await server.close();
  }
});

test("the API rate limiter runs before JSON parsing", async () => {
  const app = buildApp();
  const server = await start(app);
  try {
    const headers = {
      "content-type": "application/json",
      "x-test-user": "u1",
    };
    for (let index = 0; index < 30; index++) {
      const response = await fetch(`${server.base}/api/load/u1`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: "a" }),
      });
      assert.equal(response.status, 200, `request ${index + 1}`);
      await response.body?.cancel();
    }
    const limited = await fetch(`${server.base}/api/load/u1`, {
      method: "POST",
      headers,
      body: bigJson("z"),
    });
    assert.equal(limited.status, 429);
    await limited.body?.cancel();
  } finally {
    await server.close();
  }
});
