/**
 * Webhook signature verification (HMAC SHA-256) and event parsing.
 *
 * Docs: https://docs.github.com/en/webhooks/securing-your-webhooks
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verify an `X-Hub-Signature-256` header against the raw request body.
 *
 * The body must be the exact bytes GitHub sent (Buffer), not a re-serialized
 * object — re-serializing changes the HMAC.
 */
export function verifySignature(
  secret: string,
  payload: Buffer,
  signatureHeader: string | null | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface ParsedEvent {
  /** `X-GitHub-Event` header value, e.g. "pull_request". */
  event: string;
  /** `X-GitHub-Delivery` header value (GUID), if present. */
  deliveryId: string | null;
  /** `action` field from the payload, if present. */
  action: string | null;
  /** Repository full name (`owner/repo`), if present. */
  repository: string | null;
  /** Parsed payload. */
  payload: unknown;
}

export function parseEvent(
  eventType: string | null,
  deliveryId: string | null,
  body: Buffer,
): ParsedEvent {
  const payload = JSON.parse(body.toString("utf8")) as Record<string, unknown>;
  const repo = payload.repository as { full_name?: unknown } | undefined;
  return {
    event: eventType ?? "unknown",
    deliveryId,
    action: typeof payload.action === "string" ? payload.action : null,
    repository: typeof repo?.full_name === "string" ? repo.full_name : null,
    payload,
  };
}
