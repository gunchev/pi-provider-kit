import assert from "node:assert/strict";
import { test } from "node:test";

import { fetchJson, fetchJsonWithResponse, HttpError, MalformedJsonError } from "../src/index.ts";
import { jsonResponse, startMockServer } from "../src/testing.ts";

test("fetchJson: performs one GET and parses the body", async (t) => {
  const server = await startMockServer((request) => {
    assert.equal(request.method, "GET");
    assert.equal(request.path, "/v1/models");
    assert.equal(request.headers["x-test"], "yes");
    return { json: { data: [{ id: "model" }] } };
  });
  t.after(() => server.close());

  const body = await fetchJson<{ data: { id: string }[] }>(fetch, `${server.url}/v1/models`, {
    headers: { "x-test": "yes" },
  });
  assert.deepEqual(body, { data: [{ id: "model" }] });
  assert.equal(server.requests.length, 1);
  assert.equal(server.requests[0].method, "GET");
  assert.equal(server.requests[0].url, "/v1/models");
  assert.equal(server.requests[0].query.size, 0);
});

test("fetchJson: records the query string", async (t) => {
  const server = await startMockServer(jsonResponse({ ok: true }));
  t.after(() => server.close());

  await fetchJson(fetch, `${server.url}/models?limit=2&offset=4`);
  const request = server.requests[0];
  assert.equal(request.path, "/models");
  assert.equal(request.url, "/models?limit=2&offset=4");
  assert.equal(request.query.get("limit"), "2");
  assert.equal(request.query.get("offset"), "4");
});

test("fetchJson: non-2xx throws HttpError with status and url", async (t) => {
  const secret = "Bearer super-secret-token";
  const server = await startMockServer((request) => {
    assert.equal(request.authorization, secret);
    return { status: 401, json: { error: "nope" } };
  });
  t.after(() => server.close());

  const url = `${server.url}/v1/models`;
  await assert.rejects(fetchJson(fetch, url, { headers: { Authorization: secret } }), (error: unknown) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 401);
    assert.equal(error.url, url);
    assert.match(error.message, /401/);
    assert.ok(error.message.includes(url));
    assert.equal(error.message.includes(secret), false);
    return true;
  });
});

test("fetchJson: a JSON body that is not an object is still returned", async (t) => {
  const server = await startMockServer({ json: null });
  t.after(() => server.close());

  assert.equal(await fetchJson(fetch, server.url), null);
});

test("fetchJson: malformed JSON throws MalformedJsonError", async (t) => {
  const server = await startMockServer({ text: "{not json", headers: { "content-type": "application/json" } });
  t.after(() => server.close());

  const url = `${server.url}/broken`;
  await assert.rejects(fetchJson(fetch, url), (error: unknown) => {
    assert.ok(error instanceof MalformedJsonError);
    assert.equal(error.url, url);
    assert.match(error.message, /Malformed JSON/);
    assert.ok(error.cause instanceof SyntaxError);
    return true;
  });
});

test("fetchJson: an aborted request rejects with the caller's reason", async (t) => {
  const server = await startMockServer({ delayMs: 500, json: { ok: true } });
  t.after(() => server.close());
  const controller = new AbortController();
  const reason = new Error("stop");
  const pending = fetchJson(fetch, server.url, { signal: controller.signal });
  setTimeout(() => controller.abort(reason), 10);

  await assert.rejects(pending, (error: unknown) => {
    assert.equal(error instanceof HttpError, false);
    assert.equal(error instanceof MalformedJsonError, false);
    assert.equal(error, reason);
    return true;
  });
});

test("fetchJsonWithResponse: exposes status and headers, including 304", async (t) => {
  const server = await startMockServer((request) =>
    request.path === "/conditional" ? { status: 304, headers: { etag: '"v1"' } } : { json: { ok: true } },
  );
  t.after(() => server.close());

  const notModified = await fetchJsonWithResponse(fetch, `${server.url}/conditional`);
  assert.equal(notModified.status, 304);
  assert.equal(notModified.ok, false);
  assert.equal(notModified.headers.get("etag"), '"v1"');
  assert.equal(notModified.data, undefined);

  const ok = await fetchJsonWithResponse<{ ok: boolean }>(fetch, `${server.url}/ok`);
  assert.equal(ok.status, 200);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data, { ok: true });
});

test("fetchJson: a non-2xx text body is an HttpError, not a JSON error", async (t) => {
  const server = await startMockServer(() => ({ status: 503, text: "nope" }));
  t.after(() => server.close());

  await assert.rejects(fetchJson(fetch, server.url), (error: unknown) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 503);
    return true;
  });
});

test("fetchJsonWithResponse: a non-2xx text body returns the status without throwing", async (t) => {
  const server = await startMockServer(() => ({ status: 503, text: "nope" }));
  t.after(() => server.close());

  const response = await fetchJsonWithResponse(fetch, server.url);
  assert.equal(response.status, 503);
  assert.equal(response.ok, false);
  assert.equal(response.data, undefined);
});

test("fetchJson: an empty 2xx body is malformed JSON", async (t) => {
  const server = await startMockServer(() => ({ status: 200, text: "" }));
  t.after(() => server.close());

  await assert.rejects(fetchJson(fetch, server.url), MalformedJsonError);
});

test("errors redact URL credentials in both the message and the url property", () => {
  const url = "http://user:pass@host:1234/v1/models?api_key=secret";
  const redacted = "http://host:1234/v1/models";
  const http = new HttpError(500, url);
  assert.equal(http.message, `HTTP 500 for ${redacted}`);
  assert.equal(http.url, redacted);
  const json = new MalformedJsonError(url);
  assert.equal(json.message, `Malformed JSON from ${redacted}`);
  assert.equal(json.url, redacted);
});
