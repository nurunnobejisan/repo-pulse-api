/**
 * GitHub App JWT (RS256).
 *
 * The App authenticates itself to the GitHub API with a short-lived JWT
 * signed by its private key (`iss` = App ID). That JWT is then exchanged for
 * an installation access token (see installation.ts).
 *
 * Docs: https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/about-authentication-with-a-github-app
 */
import { createPrivateKey, createSign, createVerify, createPublicKey } from "node:crypto";

/** GitHub rejects tokens valid for more than 10 minutes. */
export const JWT_TTL_SECONDS = 600;

function b64url(input: string): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Create a GitHub App JWT valid for 10 minutes from `nowMs`.
 */
export function createAppJwt(
  appId: string | number,
  privateKeyPem: string,
  nowMs: number = Date.now(),
): string {
  const header = { alg: "RS256", typ: "JWT" };
  const iat = Math.floor(nowMs / 1000);
  const payload = { iat, exp: iat + JWT_TTL_SECONDS, iss: String(appId) };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;

  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = signer.sign(createPrivateKey(privateKeyPem));

  return `${signingInput}.${signature.toString("base64url")}`;
}

/** Decode without verifying — used by tests and diagnostics only. */
export function decodeJwt(jwt: string): { header: unknown; payload: unknown } {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("malformed JWT");
  const [h, p] = parts as [string, string, string];
  return {
    header: JSON.parse(Buffer.from(h, "base64url").toString("utf8")),
    payload: JSON.parse(Buffer.from(p, "base64url").toString("utf8")),
  };
}

/** Verify an RS256 JWT against the matching public key (test helper). */
export function verifyJwtSignature(jwt: string, privateKeyPem: string): boolean {
  const parts = jwt.split(".");
  if (parts.length !== 3) return false;
  const [h, p, s] = parts as [string, string, string];
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${h}.${p}`);
  return verifier.verify(createPublicKey(privateKeyPem), Buffer.from(s, "base64url"));
}
