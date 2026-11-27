import { afterEach, describe, expect, it, vi } from "vitest";
import { clearTokenCache, getInstallationToken } from "../src/installation.js";
import { decodeJwt } from "../src/jwt.js";
import { testKeyPair } from "./helpers.js";

const { privateKeyPem } = testKeyPair();

const OPTS = {
  appId: "424242",
  privateKeyPem,
  installationId: "987654",
};

afterEach(() => {
  clearTokenCache();
  vi.restoreAllMocks();
});

describe("installation access tokens", () => {
  it("exchanges an App JWT for an installation token", async () => {
    const calls: { url: string; method: string; auth: string }[] = [];
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        auth: String((init?.headers as Record<string, string>).Authorization),
      });
      return Response.json({
        token: "ghs_testtoken",
        expires_at: "2026-11-27T09:00:00Z",
      });
    }) as unknown as typeof fetch;

    const result = await getInstallationToken({ ...OPTS, fetchFn });

    expect(result.token).toBe("ghs_testtoken");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      "https://api.github.com/app/installations/987654/access_tokens",
    );
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.auth.startsWith("Bearer ")).toBe(true);

    // The bearer JWT must itself be a valid App JWT with iss = App ID.
    const jwt = calls[0]!.auth.slice("Bearer ".length);
    const { payload } = decodeJwt(jwt) as { payload: { iss: string } };
    expect(payload.iss).toBe("424242");
  });

  it("caches the token until shortly before GitHub expires it", async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({ token: "ghs_cached", expires_at: "2099-01-01T00:00:00Z" }),
    ) as unknown as typeof fetch;

    const first = await getInstallationToken({ ...OPTS, fetchFn });
    const second = await getInstallationToken({ ...OPTS, fetchFn });

    expect(first.token).toBe("ghs_cached");
    expect(second).toBe(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("fails closed on a non-2xx response", async () => {
    const fetchFn = (async () =>
      new Response('{"message":"Must have admin rights"}', { status: 404 })) as typeof fetch;
    await expect(getInstallationToken({ ...OPTS, fetchFn })).rejects.toThrow(/404/);
  });
});