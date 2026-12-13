/**
 * One-shot JSON fetching with classified failures.
 *
 * Callers distinguish transport/status failures from a caller abort by
 * catching these errors and inspecting the refresh signal, so the messages
 * and the `url` property carry only the status and the redacted URL - never
 * request headers or credentials.
 */

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface FetchJsonOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

/** Messages and `.url` never carry credentials: drop userinfo and the query string (K3). */
function displayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/** A server answered, but not with a 2xx status. */
export class HttpError extends Error {
  readonly status: number;
  /** The redacted URL (no userinfo, no query), safe to print or serialize. */
  readonly url: string;

  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${displayUrl(url)}`);
    this.name = "HttpError";
    this.status = status;
    this.url = displayUrl(url);
  }
}

/** A server answered with 2xx, but the body was not valid JSON. */
export class MalformedJsonError extends Error {
  /** The redacted URL (no userinfo, no query), safe to print or serialize. */
  readonly url: string;

  constructor(url: string, options?: { cause?: unknown }) {
    super(`Malformed JSON from ${displayUrl(url)}`, options);
    this.name = "MalformedJsonError";
    this.url = displayUrl(url);
  }
}

/** A GET result with its status and headers alongside the parsed body. */
export interface JsonResponse<T> {
  status: number;
  ok: boolean;
  headers: Headers;
  /** Parsed body; undefined for a bodyless response such as 304. */
  data?: T;
}

/**
 * Performs exactly one GET and returns status, headers and the parsed body.
 *
 * Unlike {@link fetchJson} it never throws for a non-2xx status: conditional
 * requests (304) are handled by the caller. A body that is present but not
 * JSON throws {@link MalformedJsonError}.
 */
export async function fetchJsonWithResponse<T>(
  fetchFn: FetchLike,
  url: string,
  options: FetchJsonOptions = {},
): Promise<JsonResponse<T>> {
  const response = await fetchFn(url, {
    method: "GET",
    signal: options.signal,
    headers: options.headers,
  });
  const body = await response.text();
  let data: T | undefined;
  if (body !== "") {
    try {
      data = JSON.parse(body) as T;
    } catch (error) {
      // A non-2xx body is diagnostic only: the status is the failure, never a JSON error.
      if (response.ok) {
        throw new MalformedJsonError(url, { cause: error });
      }
    }
  }
  return { status: response.status, ok: response.ok, headers: response.headers, data };
}

/**
 * Performs exactly one GET and returns the parsed body.
 *
 * Throws {@link HttpError} for a non-2xx response and
 * {@link MalformedJsonError} for a body that is not JSON. Abort errors from
 * `signal` pass through unchanged so callers can classify them with
 * `callerAborted` or `isTimeoutAbort`.
 */
export async function fetchJson<T>(
  fetchFn: FetchLike,
  url: string,
  options: FetchJsonOptions = {},
): Promise<T> {
  const response = await fetchJsonWithResponse<T>(fetchFn, url, options);
  if (!response.ok) {
    throw new HttpError(response.status, url);
  }
  if (response.data === undefined) {
    throw new MalformedJsonError(url);
  }
  return response.data;
}
