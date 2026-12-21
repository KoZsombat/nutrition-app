import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import {
  RecipeImportError,
  fetchPage,
  isPrivateAddress,
  pinnedRequest,
  resolvePublicUrl,
  type PublicLookup,
} from "../src/lib/recipe-import.js";

function lookupReturning(results: Array<{ address: string; family: number }>): PublicLookup {
  return async () => results;
}

test("isPrivateAddress blocks private, reserved and mapped addresses", () => {
  const blocked = [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "192.31.196.1",
    "192.52.193.1",
    "192.175.48.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::",
    "::1",
    "fe80::1",
    "fd00::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "64:ff9b::7f00:1",
    "2002::1",
    "2001:2::1",
    "3fff::1",
  ];
  for (const address of blocked) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const publicAddress of [
    "8.8.8.8",
    "93.184.216.34",
    "172.32.0.1",
    "2001:4860:4860::8888",
    "::ffff:8.8.8.8",
  ]) {
    assert.equal(isPrivateAddress(publicAddress), false, publicAddress);
  }
});

test("resolvePublicUrl rejects private, mapped and localhost literals", async () => {
  let lookupCalls = 0;
  const lookupFn: PublicLookup = async () => {
    lookupCalls += 1;
    return [{ address: "93.184.216.34", family: 4 }];
  };

  for (const raw of [
    "http://127.0.0.1/",
    "http://10.0.0.5/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:7f00:1]/",
    "http://localhost/",
    "http://foo.localhost/",
    "http://printer.local/",
    "http://service.internal/",
    "http://user:pass@example.com/",
    "ftp://example.com/file",
  ]) {
    await assert.rejects(
      () => resolvePublicUrl(new URL(raw), lookupFn),
      (error) => error instanceof RecipeImportError && error.status === 400,
      raw,
    );
  }
  assert.equal(lookupCalls, 0);
});

test("resolvePublicUrl rejects hostnames that resolve to a private address", async () => {
  await assert.rejects(
    () =>
      resolvePublicUrl(
        new URL("https://recipes.example/"),
        lookupReturning([{ address: "10.0.0.8", family: 4 }]),
      ),
    (error) => error instanceof RecipeImportError && error.status === 400,
  );
  await assert.rejects(
    () =>
      resolvePublicUrl(
        new URL("https://recipes.example/"),
        lookupReturning([
          { address: "93.184.216.34", family: 4 },
          { address: "127.0.0.1", family: 4 },
        ]),
      ),
    (error) => error instanceof RecipeImportError && error.status === 400,
  );
});

test("resolvePublicUrl keeps checked public addresses", async () => {
  const addresses = await resolvePublicUrl(
    new URL("https://recipes.example/"),
    lookupReturning([{ address: "93.184.216.34", family: 4 }]),
  );
  assert.deepEqual(addresses, [{ address: "93.184.216.34", family: 4 }]);
});

test("pinnedRequest dials the checked address and keeps the original Host", async () => {
  let seenHost: string | undefined;
  const server = createServer((req, res) => {
    seenHost = req.headers.host;
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<html><body>ok</body></html>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    const response = await pinnedRequest(
      new URL(`http://recipes.example:${address.port}/page`),
      [{ address: "127.0.0.1", family: 4 }],
      AbortSignal.timeout(3000),
    );
    assert.equal(response.status, 200);
    assert.equal(seenHost, `recipes.example:${address.port}`);
    assert.match(await response.text(), /ok/);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("fetchPage re-checks redirect targets before requesting them", async () => {
  for (const location of [
    "http://127.0.0.1/secret",
    "http://localhost/secret",
    "http://[::ffff:7f00:1]/secret",
  ]) {
    const requested: string[] = [];
    const lookupFn = lookupReturning([{ address: "93.184.216.34", family: 4 }]);

    await assert.rejects(
      () =>
        fetchPage(new URL("https://recipes.example/start"), {
          lookup: lookupFn,
          request: async (url) => {
            requested.push(url.toString());
            return new Response(null, { status: 302, headers: { location } });
          },
        }),
      (error) => error instanceof RecipeImportError && error.status === 400,
      location,
    );
    assert.deepEqual(requested, ["https://recipes.example/start"], location);
  }
});
