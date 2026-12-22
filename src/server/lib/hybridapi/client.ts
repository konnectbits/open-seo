/**
 * HTTP client for HybridAPI (formerly YepAPI).
 * Ported from konnectbits/openseo packages/yepapi (MIT, Copyright (c) 2026 OpenSEO contributors).
 */
import { HybridApiError } from "./errors";
import { computeHybridApiUsd, type HybridApiEndpoint } from "./pricing";

export const DEFAULT_HYBRIDAPI_BASE_URL = "https://api.hybridapi.com";

export interface HybridFetchResponseLike {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

export type HybridFetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<HybridFetchResponseLike>;

export interface HybridApiClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: HybridFetchLike;
  timeoutMs?: number;
}

export interface HybridApiCallResult {
  data: Record<string, unknown>;
  costUsd: number;
  status: number;
  requestId?: string;
}

const NOT_SENT_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function redactKey(message: string, apiKey: string): string {
  return apiKey === "" ? message : message.split(apiKey).join("[redacted]");
}

function failedBeforeSending(cause: unknown, depth = 0): boolean {
  if (!isRecord(cause) || depth > 4) return false;
  if (typeof cause.code === "string" && NOT_SENT_CODES.has(cause.code)) {
    return true;
  }
  if (Array.isArray(cause.errors) && cause.errors.length > 0) {
    return cause.errors.every((inner) => failedBeforeSending(inner, depth + 1));
  }
  return failedBeforeSending(cause.cause, depth + 1);
}

export function createHybridApiClient(options: HybridApiClientOptions) {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new TypeError("createHybridApiClient: apiKey is required");
  }
  const baseUrl = (options.baseUrl ?? DEFAULT_HYBRIDAPI_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const timeoutMs = options.timeoutMs ?? 60_000;
  const fetchImpl: HybridFetchLike =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));

  async function call(
    endpoint: HybridApiEndpoint,
    params: Record<string, unknown> = {},
  ): Promise<HybridApiCallResult> {
    const isGet = endpoint === "/v1/account/balance";
    const url = `${baseUrl}${endpoint}`;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      "x-api-key": apiKey,
    };
    if (!isGet) {
      headers["Content-Type"] = "application/json";
    }

    let response: HybridFetchResponseLike;
    let rawText: string;
    try {
      response = await fetchImpl(url, {
        method: isGet ? "GET" : "POST",
        headers,
        body: isGet ? undefined : JSON.stringify(params),
        signal: controller.signal,
      });
      rawText = await response.text();
    } catch (cause) {
      if (timedOut) {
        throw new HybridApiError(
          `HybridAPI ${endpoint} timed out after ${timeoutMs} ms`,
          { status: 0, code: "TIMEOUT", endpoint, cause },
        );
      }
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new HybridApiError(
        redactKey(`HybridAPI ${endpoint} network error: ${reason}`, apiKey),
        {
          status: 0,
          code: "NETWORK_ERROR",
          endpoint,
          requestSent: failedBeforeSending(cause) ? false : undefined,
          cause,
        },
      );
    } finally {
      clearTimeout(timer);
    }

    let parsed: unknown;
    try {
      parsed = rawText === "" ? undefined : JSON.parse(rawText);
    } catch {
      throw new HybridApiError(
        redactKey(`HybridAPI ${endpoint} returned invalid JSON`, apiKey),
        {
          status: response.status,
          code: response.ok ? "INVALID_RESPONSE" : `HTTP_${response.status}`,
          endpoint,
          requestId: nonEmptyString(response.headers.get("x-request-id")),
        },
      );
    }

    const requestId =
      (isRecord(parsed) ? nonEmptyString(parsed.request_id) : undefined) ??
      nonEmptyString(response.headers.get("x-request-id"));

    if (
      response.status >= 200 &&
      response.status < 300 &&
      isRecord(parsed) &&
      parsed.ok === true &&
      isRecord(parsed.data)
    ) {
      const costUsd = computeHybridApiUsd(endpoint, params, parsed.data);
      return {
        data: parsed.data,
        costUsd,
        status: response.status,
        requestId,
      };
    }

    const envelope = isRecord(parsed) ? parsed : {};
    const errorObj = isRecord(envelope.error) ? envelope.error : {};
    const code =
      nonEmptyString(errorObj.code) ??
      (response.ok ? "INVALID_RESPONSE" : `HTTP_${response.status}`);
    const message =
      nonEmptyString(errorObj.message) ??
      `HTTP ${response.status} from HybridAPI`;

    throw new HybridApiError(
      redactKey(`HybridAPI ${endpoint} failed: ${message} (${code})`, apiKey),
      {
        status: response.status,
        code,
        endpoint,
        requestId,
      },
    );
  }

  return { call };
}

export type HybridApiClient = ReturnType<typeof createHybridApiClient>;
