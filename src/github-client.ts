/**
 * Thin GitHub REST client: builds the "pulse" for a repository using an
 * installation access token.
 *
 * Docs: https://docs.github.com/en/rest/repos/repos
 */

export type FetchLike = typeof fetch;

export interface PullSummary {
  number: number;
  title: string;
  author: string | null;
  updatedAt: string;
  draft: boolean;
}

export interface CommitSummary {
  sha: string;
  message: string;
  author: string | null;
  date: string | null;
}

export interface RepoPulse {
  owner: string;
  repo: string;
  defaultBranch: string;
  openPullCount: number;
  openPulls: PullSummary[];
  recentCommits: CommitSummary[];
  fetchedAt: string;
}

async function ghGet<T>(url: string, token: string, fetchFn: FetchLike): Promise<T> {
  const res = await fetchFn(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "repo-pulse-api",
    },
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} ${res.statusText} for ${url}`);
  }
  return (await res.json()) as T;
}

/**
 * Fetch open PRs + recent commits for a repository.
 *
 * Uses three plain REST calls — no GraphQL — so the token only needs
 * read access to metadata, contents and pull requests.
 */
export async function getRepoPulse(
  token: string,
  owner: string,
  repo: string,
  fetchFn: FetchLike = fetch,
): Promise<RepoPulse> {
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  interface RepoResp {
    default_branch: string;
  }
  interface PullResp {
    number: number;
    title: string;
    user: { login: string } | null;
    updated_at: string;
    draft: boolean;
  }
  interface CommitResp {
    sha: string;
    commit: {
      message: string;
      author: { name: string; date: string | null } | null;
    };
  }

  const [repoInfo, pulls, commits] = await Promise.all([
    ghGet<RepoResp>(base, token, fetchFn),
    ghGet<PullResp[]>(`${base}/pulls?state=open&per_page=10`, token, fetchFn),
    ghGet<CommitResp[]>(`${base}/commits?per_page=5`, token, fetchFn),
  ]);

  return {
    owner,
    repo,
    defaultBranch: repoInfo.default_branch,
    openPullCount: pulls.length,
    openPulls: pulls.map((p) => ({
      number: p.number,
      title: p.title,
      author: p.user?.login ?? null,
      updatedAt: p.updated_at,
      draft: p.draft,
    })),
    recentCommits: commits.map((c) => ({
      sha: c.sha,
      message: c.commit.message.split("\n")[0] ?? "",
      author: c.commit.author?.name ?? null,
      date: c.commit.author?.date ?? null,
    })),
    fetchedAt: new Date().toISOString(),
  };
}
