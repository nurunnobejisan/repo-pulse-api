import { describe, expect, it } from "vitest";
import { createAppJwt, decodeJwt, verifyJwtSignature, JWT_TTL_SECONDS } from "../src/jwt.js";
import { testKeyPair } from "./helpers.js";

describe("GitHub App JWT", () => {
  const { privateKeyPem } = testKeyPair();

  it("produces a well-formed RS256 JWT signed by the App key", () => {
    const jwt = createAppJwt(12345, privateKeyPem);
    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);

    const { header, payload } = decodeJwt(jwt) as {
      header: { alg: string; typ: string };
      payload: { iss: string; iat: number; exp: number };
    };
    expect(header.alg).toBe("RS256");
    expect(header.typ).toBe("JWT");
    expect(payload.iss).toBe("12345");
    expect(verifyJwtSignature(jwt, privateKeyPem)).toBe(true);
  });

  it("expires exactly 10 minutes after issuance (GitHub's maximum)", () => {
    const nowMs = Date.parse("2026-11-27T00:00:00.000Z");
    const { payload } = decodeJwt(createAppJwt(1, privateKeyPem, nowMs)) as {
      payload: { iat: number; exp: number };
    };
    expect(payload.exp - payload.iat).toBe(JWT_TTL_SECONDS);
    expect(JWT_TTL_SECONDS).toBeLessThanOrEqual(600);
    expect(payload.iat).toBe(Math.floor(nowMs / 1000));
  });

  it("rejects a JWT signed with a different key", () => {
    const other = testKeyPair();
    const jwt = createAppJwt(1, other.privateKeyPem);
    expect(verifyJwtSignature(jwt, privateKeyPem)).toBe(false);
  });

  it("fails closed on malformed input", () => {
    expect(verifyJwtSignature("not-a-jwt", privateKeyPem)).toBe(false);
    expect(() => decodeJwt("only.two")).toThrow();
  });
});
