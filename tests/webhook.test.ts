import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseEvent, verifySignature } from "../src/webhook.js";

const SECRET = "top-secret-webhook-value";
const BODY = Buffer.from(JSON.stringify({ action: "opened", repository: { full_name: "o/r" } }));

function sign(body: Buffer, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

describe("webhook signature verification", () => {
  it("accepts a correctly signed body", () => {
    expect(verifySignature(SECRET, BODY, sign(BODY))).toBe(true);
  });

  it("rejects a wrong secret", () => {
    expect(verifySignature(SECRET, BODY, sign(BODY, "other-secret"))).toBe(false);
  });

  it("rejects a tampered body (signature no longer matches)", () => {
    const tampered = Buffer.from(BODY.toString().replace("opened", "closed"));
    expect(verifySignature(SECRET, tampered, sign(BODY))).toBe(false);
  });

  it("rejects missing or malformed signature headers", () => {
    expect(verifySignature(SECRET, BODY, null)).toBe(false);
    expect(verifySignature(SECRET, BODY, undefined)).toBe(false);
    expect(verifySignature(SECRET, BODY, "sha256=deadbeef")).toBe(false);
    expect(verifySignature(SECRET, BODY, "no-prefix")).toBe(false);
  });

  it("rejects an empty secret (fail closed)", () => {
    expect(verifySignature("", BODY, sign(BODY))).toBe(false);
  });
});

describe("event parsing", () => {
  it("extracts event name, delivery id, action and repository", () => {
    const parsed = parseEvent("pull_request", "guid-1", BODY);
    expect(parsed.event).toBe("pull_request");
    expect(parsed.deliveryId).toBe("guid-1");
    expect(parsed.action).toBe("opened");
    expect(parsed.repository).toBe("o/r");
  });

  it("tolerates missing headers and optional fields", () => {
    const parsed = parseEvent(null, null, Buffer.from("{}"));
    expect(parsed.event).toBe("unknown");
    expect(parsed.action).toBeNull();
    expect(parsed.repository).toBeNull();
  });
});
