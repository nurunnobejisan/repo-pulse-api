# Contributing to Repo Pulse API

Contributions are welcome! Please open an issue before proposing major architectural changes.

## Ground rules

1. **No runtime dependencies.** `package.json` `dependencies` stays empty — the point of
   this service is that it only needs Node and the GitHub API.
2. **Never log secrets.** The App private key, webhook secret, JWTs, and installation
   tokens must not reach `console.log`, error messages, or the event log.
3. **Verify raw bodies.** Webhook HMAC must be computed over the raw request body, never
   a re-serialized object.
4. **Strict TypeScript.** No `any` in new code, and no `@ts-expect-error` without a
   comment explaining why.

## Local Setup

```bash
git clone https://github.com/nurunnobejisan/repo-pulse-api.git
cd repo-pulse-api
npm ci
npm run lint
npm test
npm run build
```

Create `.env` from `.env.example` and fill in the GitHub App values, or leave them blank
for the unit tests (they never call the network).

## Security & PR Guidelines

- Never commit `.env`, `.secrets/`, `.pem` private keys, or webhook secrets.
- Always verify webhook signatures on raw `Buffer` bytes using `crypto.timingSafeEqual`.
- Keep TypeScript `strict: true` clean (`npm run typecheck`) and add Vitest coverage in `tests/` for any new routes or auth checks.

## Pull requests

- One concern per PR with an imperative title, e.g. `fix(webhook): reject bodies over 1 MB`.
- Describe the behaviour change and how you verified it.

## Security reports

Please read [`SECURITY.md`](SECURITY.md) before reporting a vulnerability; security issues
must not go through public issues.
