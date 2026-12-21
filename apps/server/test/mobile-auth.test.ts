import "./setup-env.js";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import {
  clearMobileAuthCodes,
  createMobileAuthCode,
  pickSessionCookie,
  redeemMobileAuthCode,
} from "../src/lib/mobile-auth.js";

test("pickSessionCookie keeps only Better Auth session token cookies", () => {
  assert.equal(pickSessionCookie(undefined), null);
  assert.equal(pickSessionCookie("theme=night; other=1"), null);
  assert.equal(
    pickSessionCookie("theme=night; __Secure-better-auth.session_token=abc; plan=pro"),
    "__Secure-better-auth.session_token=abc",
  );
  assert.equal(
    pickSessionCookie("better-auth.session_token=dev; better-auth.session_token.0=chunk"),
    "better-auth.session_token=dev; better-auth.session_token.0=chunk",
  );
});

test("mobile auth codes are random, single-use and need a session cookie", () => {
  clearMobileAuthCodes();
  assert.equal(createMobileAuthCode("theme=night"), null);
  const first = createMobileAuthCode("__Secure-better-auth.session_token=abc");
  const second = createMobileAuthCode("__Secure-better-auth.session_token=abc");
  assert.ok(first && second);
  assert.notEqual(first, second);
  assert.equal(redeemMobileAuthCode(first), "__Secure-better-auth.session_token=abc");
  assert.equal(redeemMobileAuthCode(first), null);
  assert.equal(redeemMobileAuthCode("unknown"), null);
  clearMobileAuthCodes();
});

test("mobile auth start rejects a missing request id", async () => {
  const server: Server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/mobile-auth/start`);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid request id" });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("mobile auth finish renders a return link when there is no browser session", async () => {
  const server: Server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/mobile-auth/finish`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Return to Nutrition App/);
    assert.match(html, /dev\.kozsombat\.nutrition:\/\/auth\?error=not_authenticated/);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("mobile auth exchange rejects an unknown code", async () => {
  const server: Server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/mobile-auth/exchange?code=unknown`,
    );
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Invalid or expired code" });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
