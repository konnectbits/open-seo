/**
 * Error taxonomy for HybridAPI (formerly YepAPI).
 * Ported from konnectbits/openseo packages/yepapi (MIT, Copyright (c) 2026 OpenSEO contributors).
 */

export type HybridApiServerErrorCode =
  | "INVALID_API_KEY"
  | "REVOKED_API_KEY"
  | "NO_CREDITS"
  | "ACCOUNT_FROZEN"
  | "VALIDATION_ERROR"
  | "INVALID_PARAMS"
  | "NOT_FOUND"
  | "UPSTREAM_ERROR"
  | "INTERNAL_ERROR";

export type HybridApiClientErrorCode =
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "ABORTED"
  | "INVALID_RESPONSE";

export type HybridApiErrorCode =
  | HybridApiServerErrorCode
  | HybridApiClientErrorCode
  | (string & {});

export interface HybridApiErrorInit {
  status: number;
  code: HybridApiErrorCode;
  endpoint: string;
  requestId?: string;
  retryAfterMs?: number;
  attempts?: number;
  /** False when the connection failed before the request could reach HybridAPI. */
  requestSent?: boolean;
  cause?: unknown;
}

export class HybridApiError extends Error {
  readonly status: number;
  readonly code: HybridApiErrorCode;
  readonly endpoint: string;
  readonly requestId?: string;
  readonly retryAfterMs?: number;
  readonly requestSent?: boolean;
  attempts: number;

  constructor(message: string, init: HybridApiErrorInit) {
    super(
      message,
      init.cause === undefined ? undefined : { cause: init.cause },
    );
    this.name = "HybridApiError";
    this.status = init.status;
    this.code = init.code;
    this.endpoint = init.endpoint;
    this.requestId = init.requestId;
    this.retryAfterMs = init.retryAfterMs;
    this.requestSent = init.requestSent;
    this.attempts = init.attempts ?? 1;
  }

  get isInvalidKey(): boolean {
    return (
      this.status === 401 ||
      this.code === "INVALID_API_KEY" ||
      this.code === "REVOKED_API_KEY"
    );
  }

  get isAccountFrozen(): boolean {
    return (
      this.code === "ACCOUNT_FROZEN" ||
      (this.status === 403 && this.code !== "HTTP_403")
    );
  }

  get isInsufficientBalance(): boolean {
    return this.status === 402 || this.code === "NO_CREDITS";
  }

  get isValidation(): boolean {
    return (
      this.status === 400 ||
      this.code === "VALIDATION_ERROR" ||
      this.code === "INVALID_PARAMS"
    );
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }

  get isTimeout(): boolean {
    return this.code === "TIMEOUT";
  }

  get isNetworkError(): boolean {
    return this.code === "NETWORK_ERROR";
  }

  /**
   * True ONLY when HybridAPI provably did NOT bill the call:
   * invalid/revoked key, frozen account, zero balance, 429 rate limit,
   * or a connection error before any bytes were sent.
   * NEVER true on timeout, mid-flight disconnect, 5xx, or malformed 2xx.
   */
  get isSafeFailover(): boolean {
    return (
      this.isInvalidKey ||
      this.isAccountFrozen ||
      this.isInsufficientBalance ||
      this.isRateLimited ||
      (this.isNetworkError && this.requestSent === false)
    );
  }
}
