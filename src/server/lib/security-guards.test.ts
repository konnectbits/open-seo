import { describe, expect, it } from "vitest";
import { assertSameOriginPost, isSafePublicHttpsUrl } from "./security-guards";

describe("security-guards CSRF and SSRF protection", () => {
  it("allows same-origin JSON POST and blocks cross-origin or non-JSON POST", () => {
    const okReq = new Request("https://bitseo.test/api/admin/saas", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://bitseo.test",
      },
      body: "{}",
    });
    expect(assertSameOriginPost(okReq)).toBeNull();

    const crossOriginReq = new Request("https://bitseo.test/api/admin/saas", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: "{}",
    });
    expect(assertSameOriginPost(crossOriginReq)?.status).toBe(403);

    const formReq = new Request("https://bitseo.test/api/admin/saas", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: "https://bitseo.test",
      },
      body: "a=1",
    });
    expect(assertSameOriginPost(formReq)?.status).toBe(415);
  });

  it("allows public HTTPS URLs and blocks HTTP, loopback, metadata, and private IPs", () => {
    expect(isSafePublicHttpsUrl("https://api.hybridapi.com")).toBe(true);
    expect(isSafePublicHttpsUrl("https://example.com/page")).toBe(true);

    expect(isSafePublicHttpsUrl("http://api.hybridapi.com")).toBe(false);
    expect(isSafePublicHttpsUrl("https://localhost:3001")).toBe(false);
    expect(isSafePublicHttpsUrl("https://127.0.0.1")).toBe(false);
    expect(isSafePublicHttpsUrl("https://169.254.169.254/latest")).toBe(false);
    expect(isSafePublicHttpsUrl("https://10.0.0.1")).toBe(false);
    expect(isSafePublicHttpsUrl("https://192.168.1.1")).toBe(false);
    expect(isSafePublicHttpsUrl("https://[::1]")).toBe(false);
  });
});
