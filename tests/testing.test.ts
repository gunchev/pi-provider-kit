import assert from "node:assert/strict";
import { test } from "node:test";

import { jsonResponse, startMockServer } from "../src/testing.ts";

test("testing: jsonResponse builds a JSON Response", async () => {
  const response = jsonResponse({ ok: true }, 201);
  assert.ok(response instanceof Response);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.deepEqual(await response.json(), { ok: true });
});

test("testing: the mock server listens on an ephemeral localhost port", async (t) => {
  const server = await startMockServer(jsonResponse({ ok: true }));
  t.after(() => server.close());

  assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(server.url, server.origin);
  assert.equal(new URL(server.url).port === "0", false);
});

test("testing: a node request listener can answer normally", async (t) => {
  const server = await startMockServer((req, res) => {
    assert.equal(req.method, "GET");
    assert.equal(req.url, "/node?x=1");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ mode: "node" }));
  });
  t.after(() => server.close());

  const response = await fetch(`${server.url}/node?x=1`);
  assert.deepEqual(await response.json(), { mode: "node" });
  assert.equal(server.requests.length, 1);
  assert.equal(server.requests[0].method, "GET");
  assert.equal(server.requests[0].path, "/node");
  assert.equal(server.requests[0].query.get("x"), "1");
});

test("testing: a record handler receives the request and returns a reply", async (t) => {
  const server = await startMockServer((request) => ({
    status: 202,
    json: { method: request.method, path: request.path },
    headers: { "x-mock": "1" },
  }));
  t.after(() => server.close());

  const response = await fetch(`${server.url}/record`);
  assert.equal(response.status, 202);
  assert.equal(response.headers.get("x-mock"), "1");
  assert.deepEqual(await response.json(), { method: "GET", path: "/record" });
});

test("testing: a handler may return a Response", async (t) => {
  const server = await startMockServer(() => jsonResponse({ via: "response" }, 203));
  t.after(() => server.close());

  const response = await fetch(server.url);
  assert.equal(response.status, 203);
  assert.deepEqual(await response.json(), { via: "response" });
});

test("testing: raw text replies support malformed payload tests", async (t) => {
  const server = await startMockServer({ status: 200, text: "{truncated" });
  t.after(() => server.close());

  const response = await fetch(server.url);
  assert.equal(await response.text(), "{truncated");
});

test("testing: reply payloads accept the body and raw aliases", async (t) => {
  const server = await startMockServer((request) =>
    request.path === "/body" ? { status: 200, body: { alias: true } } : { status: 200, raw: "raw text" },
  );
  t.after(() => server.close());

  const body = await fetch(`${server.url}/body`);
  assert.deepEqual(await body.json(), { alias: true });
  const raw = await fetch(`${server.url}/raw`);
  assert.equal(await raw.text(), "raw text");
});

test("testing: the request log carries headers and bodies", async (t) => {
  const server = await startMockServer((request) => {
    assert.equal(request.body, '{"hello":"world"}');
    return { json: { seen: request.authorization } };
  });
  t.after(() => server.close());

  const response = await fetch(server.url, {
    method: "POST",
    headers: { authorization: "Bearer token", "content-type": "application/json" },
    body: '{"hello":"world"}',
  });
  assert.deepEqual(await response.json(), { seen: "Bearer token" });
  const request = server.requests[0];
  assert.equal(request.method, "POST");
  assert.equal(request.authorization, "Bearer token");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.body, '{"hello":"world"}');
});

test("testing: close is idempotent and stops the server", async () => {
  const server = await startMockServer(jsonResponse({ ok: true }));
  await fetch(server.url);

  await server.close();
  await server.close();
  await assert.rejects(fetch(server.url));
});

test("testing: a throwing handler yields a 500 instead of hanging", async (t) => {
  const server = await startMockServer(() => {
    throw new Error("handler exploded");
  });
  t.after(() => server.close());

  const response = await fetch(server.url);
  assert.equal(response.status, 500);
  assert.match(await response.text(), /handler exploded/);
});

test("testing: a static Response handler serves every request", async (t) => {
  const server = await startMockServer(jsonResponse({ ok: true }));
  t.after(() => server.close());
  for (let index = 0; index < 2; index += 1) {
    const response = await fetch(server.url);
    assert.deepEqual(await response.json(), { ok: true }, `request ${index + 1}`);
  }
});
