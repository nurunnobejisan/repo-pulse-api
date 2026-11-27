/**
 * Installation access tokens.
 *
 * Exchanges the App JWT for an installation token scoped to one installation,
 * caching it until shortly before GitHub expires it.
 *
 * Docs: https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app
 */
import { createAppJwt } from "./jwt.js";

export interface InstallationToken {
  token: string;
  /** ISO timestamp when GitHub expires the token. */
  expiresAt: string;
}

export type FetchLike = typeof fetch;

const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

interface CacheEntry {
  value: InstallationToken;
}

/** In-memory cache, keyed by installation id. Single-process dev server. */
const cache = new Map<string, CacheEntry>();

/** Test hook: drop cached tokens. */
export function clearTokenCache(): void {
  cache.clear();
}

/**
 * Mint (or reuse) an installation access token.
 */
export async function getInstallationToken(opts: {
  appId: string;
  privateKeyPem: string;
  installationId: string;
  fetchFn?: FetchLike;
}): Promise<InstallationToken> {
  const { appId, privateKeyPem, installationId, fetchFn = fetch } = opts;

  const cached = cache.get(installationId);
  if (cached && Date.parse(cached.value.expiresAt) - TOKEN_REFRESH_MARGIN_MS > Date.now()) {
    return cached.value;
  }

  const appJwt = createAppJwt(appId, privateKeyPem);
  const res = await fetchFn(
    `https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${appJwt}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "repo-pulse-api",
      },
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `installation token request failed: ${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 300)}` : ""}`,
    );
  }

  const data = (await res.json()) as { token: string; expires_at: string };
  const value: InstallationToken = { token: data.token, expiresAt: data.expires_at };
  cache.set(installationId, { value });
  return value;
}
