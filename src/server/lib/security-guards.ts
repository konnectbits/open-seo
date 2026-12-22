/**
 * Shared defensive security guards for cookie-authenticated API routes and
 * outbound URL validation.
 */

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "metadata.google.internal",
  "metadata",
]);

/**
 * Validates that a cookie-authenticated POST request comes from the same
 * origin and carries a JSON content type (blocks cross-site form/fetch CSRF).
 */
export function assertSameOriginPost(request: Request): Response | null {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return Response.json(
      { ok: false, code: "INVALID_CONTENT_TYPE", error: "JSON body required." },
      { status: 415 },
    );
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    const secFetchSite = (
      request.headers.get("sec-fetch-site") ?? ""
    ).toLowerCase();
    if (
      secFetchSite &&
      secFetchSite !== "same-origin" &&
      secFetchSite !== "none"
    ) {
      return Response.json(
        {
          ok: false,
          code: "CSRF_REJECTED",
          error: "Cross-origin request blocked.",
        },
        { status: 403 },
      );
    }
    return null;
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(request.url).origin;
  } catch {
    return Response.json(
      { ok: false, code: "CSRF_REJECTED", error: "Invalid request origin." },
      { status: 403 },
    );
  }

  if (origin !== expectedOrigin) {
    return Response.json(
      {
        ok: false,
        code: "CSRF_REJECTED",
        error: "Cross-origin request blocked.",
      },
      { status: 403 },
    );
  }
  return null;
}

/**
 * Validates that an outbound URL uses HTTPS and does not target loopback,
 * link-local, cloud metadata, or RFC1918 private network addresses.
 */
export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || BLOCKED_HOSTNAMES.has(host)) return false;
  if (host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (
    host === "::1" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    return false;
  }
  if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host))) {
    return false;
  }
  return true;
}
