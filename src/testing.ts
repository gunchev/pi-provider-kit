/**
 * Test helpers (K7), exported as `pi-provider-kit/testing`.
 *
 * The mock server uses an ephemeral localhost port, so tests never touch the
 * network. It records every request, accepts either a node request listener
 * or a small request-to-reply callback, and can be closed repeatedly.
 */

import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** One request as seen by the mock server. */
export interface MockRequestRecord {
  method: string;
  /** Request target including the query string, e.g. `/v1/models?limit=1`. */
  url: string;
  /** Pathname only, e.g. `/v1/models`. */
  path: string;
  query: URLSearchParams;
  headers: Record<string, string | string[] | undefined>;
  authorization: string | undefined;
  /** UTF-8 request body; filled in once the request stream ends. */
  body: string;
}

/** A reply the mock server writes for the caller. */
export interface MockReply {
  status?: number;
  json?: unknown;
  /** Alias for `json`, for callers that name the payload `body`. */
  body?: unknown;
  /** Raw text body, overriding the JSON payload (for malformed-payload tests). */
  text?: string;
  /** Alias for `text`. */
  raw?: string;
  headers?: Record<string, string>;
  /** Delay before writing the reply, for abort/deadline tests. */
  delayMs?: number;
}

/** Handler signature: either style may ignore the parameters it does not need. */
export type MockServerFunction = (
  request: IncomingMessage & MockRequestRecord,
  res: ServerResponse,
) => MockReply | Response | void | Promise<MockReply | Response | void>;

/** A handler that receives the recorded request and returns a reply. */
export type MockRequestHandler = MockServerFunction;

/** A plain `node:http` request listener. */
export type NodeRequestListener = (
  req: IncomingMessage,
  res: ServerResponse,
) => MockReply | Response | void | Promise<MockReply | Response | void>;

/** Everything `startMockServer` accepts as its handler. */
export type MockServerHandler = MockServerFunction | Response | MockReply;

export interface MockServer {
  /** Origin without a path, e.g. `http://127.0.0.1:43210`. */
  url: string;
  /** Alias for `url`. */
  origin: string;
  requests: MockRequestRecord[];
  /** Idempotent; repeated calls resolve with the same promise. */
  close(): Promise<void>;
}

function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}

function isMockReply(value: unknown): value is MockReply {
  return typeof value === "object" && value !== null && !isResponse(value);
}

function responseHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, name) => {
    result[name] = value;
  });
  return result;
}

async function writeResponse(res: ServerResponse, response: Response): Promise<void> {
  res.writeHead(response.status, responseHeaders(response.headers));
  res.end(await response.text());
}

async function writeReply(res: ServerResponse, reply: MockReply): Promise<void> {
  if (reply.delayMs !== undefined && reply.delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
  }
  if (res.writableEnded || res.destroyed) return;
  const headers = { ...reply.headers };
  const raw = reply.text ?? reply.raw;
  if (raw !== undefined) {
    res.writeHead(reply.status ?? 200, headers);
    res.end(raw);
    return;
  }
  const payload = reply.json !== undefined ? reply.json : reply.body;
  const text = payload === undefined ? "{}" : JSON.stringify(payload);
  headers["content-type"] ??= "application/json";
  res.writeHead(reply.status ?? 200, headers);
  res.end(text);
}

async function applyResult(
  res: ServerResponse,
  result: MockReply | Response | void,
): Promise<void> {
  if (isResponse(result)) {
    // A Response body reads once: clone so a static handler serves every request.
    await writeResponse(res, result.clone());
  } else if (isMockReply(result)) {
    await writeReply(res, result);
  } else if (!res.writableEnded && !res.destroyed) {
    await writeReply(res, {});
  }
}

/** Builds a JSON `Response` with the given status (default 200). */
export function jsonResponse(body: unknown, status?: number): Response;
export function jsonResponse(body: unknown, init?: ResponseInit): Response;
export function jsonResponse(body: unknown, statusOrInit?: number | ResponseInit): Response {
  const init = typeof statusOrInit === "number" ? { status: statusOrInit } : (statusOrInit ?? {});
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return new Response(JSON.stringify(body) ?? "null", { ...init, headers });
}

/**
 * Starts a `node:http` server on an ephemeral `127.0.0.1` port.
 *
 * The handler may be a node request listener `(req, res)`, a callback that
 * receives the recorded request and returns a reply, or a ready-made
 * `Response`/`MockReply` used for every request.
 */
export function startMockServer(handler: MockServerFunction): Promise<MockServer>;
export function startMockServer(handler: Response | MockReply): Promise<MockServer>;
export async function startMockServer(handler: MockServerHandler): Promise<MockServer> {
  const requests: MockRequestRecord[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const record: MockRequestRecord = {
      method: req.method ?? "GET",
      url: req.url ?? "/",
      path: url.pathname,
      query: url.searchParams,
      headers: req.headers as Record<string, string | string[] | undefined>,
      authorization: req.headers.authorization,
      body: "",
    };
    requests.push(record);
    // Record-style handlers should see the same convenience fields as the log.
    Object.assign(req, {
      path: record.path,
      query: record.query,
      authorization: record.authorization,
      body: record.body,
    });
    const body = new Promise<string>((resolve) => {
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      req.on("error", () => resolve(Buffer.concat(chunks).toString("utf8")));
    });

    void (async () => {
      let result: MockReply | Response | void;
      if (typeof handler !== "function") {
        result = handler;
      } else if (handler.length <= 1) {
        record.body = await body;
        (req as IncomingMessage & { body: string }).body = record.body;
        result = await handler(req as IncomingMessage & MockRequestRecord, res);
      } else {
        result = await handler(req as IncomingMessage & MockRequestRecord, res);
        record.body = await body;
      }
      await applyResult(res, result);
    })().catch((error: unknown) => {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(500, { "content-type": "text/plain" });
        res.end(error instanceof Error ? error.message : String(error));
      } else if (!res.destroyed) {
        res.destroy();
      }
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}`;

  let closing: Promise<void> | undefined;
  return {
    url,
    origin: url,
    requests,
    close() {
      closing ??= new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
      return closing;
    },
  };
}
