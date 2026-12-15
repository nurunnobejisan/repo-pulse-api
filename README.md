# Repo Pulse API

[![CI](https://img.shields.io/github/actions/workflow/status/nurunnobejisan/repo-pulse-api/ci.yml?style=flat-square&logo=githubactions&logoColor=white)](https://github.com/nurunnobejisan/repo-pulse-api/actions)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-20+-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

A small, real **GitHub App integration**: it receives HMAC-verified GitHub webhooks and serves a REST API that queries the GitHub API with short-lived **installation access tokens** — no personal access tokens, no long-lived credentials. Built for GitHub App maintainers and developer-analytics dashboards that need auditable webhook ingestion and repo pulse metrics.

## Architecture & Data Flow

```mermaid
flowchart LR
    GH["GitHub Webhook (X-Hub-Signature-256)"] -->|POST /webhooks| WH["webhook.ts (HMAC SHA-256)"]
    WH -->|Append| LOG["store.ts (data/events.jsonl)"]
    API["GET /api/events"] --> LOG
    PULSE["GET /api/pulse?owner=&repo="] --> JWT["jwt.ts (10m RS256 App JWT)"]
    JWT --> INST["installation.ts (Cached Token)"]
    INST --> GHAPI["github-client.ts -> GitHub REST API"]
```

## What you get

| Route | Auth | Description |
| --- | --- | --- |
| `GET /health` | — | Liveness probe |
| `POST /webhooks` | GitHub HMAC signature | Verifies `X-Hub-Signature-256`, appends the event to a JSONL log, returns `202` |
| `GET /api/pulse?owner=&repo=` | Bearer key (optional) | Open PRs + recent commits for a repository, via the GitHub API |
| `GET /api/events?limit=` | Bearer key (optional) | The most recent webhook events from the log |

Full OpenAPI 3.1 specification: [`docs/openapi.yaml`](docs/openapi.yaml).

Example:

```bash
curl 'http://localhost:3000/api/pulse?owner=nurunnobejisan&repo=SEO-Studio'
```

```json
{
  "owner": "nurunnobejisan",
  "repo": "SEO-Studio",
  "defaultBranch": "main",
  "openPullCount": 1,
  "openPulls": [{ "number": 20, "title": "…", "author": "…", "updatedAt": "…", "draft": false }],
  "recentCommits": [{ "sha": "…", "message": "…", "author": "…", "date": "…" }],
  "fetchedAt": "2026-11-27T09:00:00.000Z"
}
```

## GitHub App setup

1. **Create the App**: GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**.
   - **Webhook URL**: `POST https://<your-host>/webhooks` (or leave "Active" unchecked for local development and test with a signed curl request).
   - **Webhook secret**: generate a random string — you'll put it in `.env` as `GITHUB_WEBHOOK_SECRET`.
   - **Repository permissions** (read-only): *Contents*, *Metadata*, *Pull requests*.
   - **Subscribe to events**: *Push*, *Pull requests*, *Issues*.
2. **Generate a private key** on the App's page and save it as `.secrets/github-app.pem` (gitignored — `.env` and `.secrets/` are never committed).
3. **Install the App** on the repositories you want to pulse.
4. **Configure**:

   ```bash
   cp .env.example .env       # fill in GITHUB_APP_ID, GITHUB_INSTALLATION_ID, GITHUB_WEBHOOK_SECRET
   npm install
   npm run build
   node --env-file=.env dist/server.js   # serves on http://localhost:3000
   ```

`GITHUB_INSTALLATION_ID` is visible in the App's "Install app" page URL (`.../installations/<id>`).

## Authentication model

- The App proves its identity with a **10-minute RS256 JWT** (`iss` = App ID) signed by its private key — see [`src/jwt.ts`](src/jwt.ts).
- That JWT is exchanged for an **installation access token** (cached in memory, refreshed 5 minutes before expiry) — [`src/installation.ts`](src/installation.ts).
- Webhooks are authenticated with **HMAC SHA-256 over the raw body**, compared in constant time — [`src/webhook.ts`](src/webhook.ts). The body is never re-serialized before verification.
- If `PULSE_API_KEY` is set, every `/api/*` route requires `Authorization: Bearer <key>`.

Secrets live only in `.env` / `.secrets/` (both gitignored) and are never logged.

## Development

```bash
npm run lint        # strict tsc --noEmit over src/ and tests/
npm test            # vitest — JWT, webhook HMAC, token exchange, store, HTTP routes
npm run build       # emits dist/
npm run dev         # build + run server with .env if present
```

## Project Structure

```text
repo-pulse-api/
├── src/
│   ├── config.ts          # Environment variable loading & defaults
│   ├── github-client.ts   # GitHub REST API pulse fetcher (metadata, PRs, commits)
│   ├── installation.ts    # Short-lived installation access token exchange & cache
│   ├── jwt.ts             # RS256 GitHub App JWT signer
│   ├── server.ts          # Node HTTP router, auth, and body size guards
│   ├── store.ts           # Append-only JSONL webhook event store
│   └── webhook.ts         # Constant-time HMAC SHA-256 verification & parser
├── tests/                 # Vitest suite (29 tests across 6 files)
├── docs/openapi.yaml      # OpenAPI 3.1 endpoint specification
├── .env.example           # GitHub App & server env template
└── tsconfig.json          # Strict TypeScript (NodeNext) configuration
```

## Ecosystem

Part of the [`nurunnobejisan`](https://github.com/nurunnobejisan/nurunnobejisan) open-source ecosystem:

- [`SEO-Studio`](https://github.com/nurunnobejisan/SEO-Studio) — Universal SEO & GEO auditing web app and Chrome MV3 extension
- [`lambda-afterwork`](https://github.com/nurunnobejisan/lambda-afterwork) — Post-response background execution & AST checker for AWS Lambda
- [`BanglaTau`](https://github.com/nurunnobejisan/BanglaTau) — Executable tool-calling benchmark for Bangla and Banglish agents

## Contributing & License

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and open issues.

MIT — see [LICENSE](LICENSE).
