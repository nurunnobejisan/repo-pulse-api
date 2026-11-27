import { describe, expect, it } from "vitest";
import { getRepoPulse, type FetchLike } from "../src/github-client.js";

const REPO = { default_branch: "main" };
const PULLS = [
  {
    number: 18,
    title: "feat(provenance): tag pack & pageType",
    user: { login: "nurunnobejisan" },
    updated_at: "2026-11-27T08:15:45Z",
    draft: false,
  },
  { number: 19, title: "draft work", user: null, updated_at: "2026-11-27T07:00:00Z", draft: true },
];
const COMMITS = [
  {
    sha: "6a5be86abc",
    commit: { message: "Merge pull request #18\n\nchangelog line", author: { name: "nurunnobebe", date: "2026-11-27T08:15:45Z" } },
  },
  {
    sha: "4245228def",
    commit: { message: "feat(provenance): tag pack & pageType", author: null },
  },
];

function mockFetch(calls: string[]): FetchLike {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith("/pulls?state=open&per_page=10")) {
      return Response.json(PULLS);
    }
    if (url.endsWith("/commits?per_page=5")) {
      return Response.json(COMMITS);
    }
    if (url === "https://api.github.com/repos/nurunnobejisan/SEO-Studio") {
      return Response.json(REPO);
    }
    return new Response("not found", { status: 404 });
  }) as FetchLike;
}

describe("getRepoPulse", () => {
  it("builds a pulse from repo metadata, open PRs and recent commits", async () => {
    const calls: string[] = [];
    const pulse = await getRepoPulse("tok_abc", "nurunnobejisan", "SEO-Studio", mockFetch(calls));

    expect(pulse.defaultBranch).toBe("main");
    expect(pulse.openPullCount).toBe(2);
    expect(pulse.openPulls[0]).toMatchObject({
      number: 18,
      author: "nurunnobejisan",
      draft: false,
    });
    expect(pulse.recentCommits).toHaveLength(2);
    // First line of the commit message only, PR-merge bodies stripped.
    expect(pulse.recentCommits[0]?.message).toBe("Merge pull request #18");
    expect(pulse.recentCommits[1]?.author).toBeNull();
    expect(pulse.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("sends the installation token as a Bearer header", async () => {
    const auths: (string | null)[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      auths.push((init?.headers as Record<string, string> | undefined)?.Authorization ?? null);
      const url = String(input);
      if (url.endsWith("/pulls?state=open&per_page=10") || url.endsWith("/commits?per_page=5")) {
        return Response.json([]);
      }
      return Response.json({ default_branch: "main" });
    }) as FetchLike;

    await getRepoPulse("tok_xyz", "o", "r", fetchFn);
    expect(auths.every((h) => h === "Bearer tok_xyz")).toBe(true);
  });

  it("surfaces API failures instead of returning partial data", async () => {
    const fetchFn = (async () => new Response("rate limited", { status: 403 })) as FetchLike;
    await expect(getRepoPulse("t", "o", "r", fetchFn)).rejects.toThrow(/403/);
  });
});