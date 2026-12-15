# Contributing

Thanks for helping improve Repo Pulse API. It is intentionally tiny: Node.js 20+
standard library only, TypeScript strict, Vitest for tests, no runtime dependencies.

## Ground rules

1. **No runtime dependencies.** `package.json` `dependencies` stays empty — the point of
   this service is that it only needs Node and the GitHub API.
2. **Never log secrets.** The App private key, webhook secret, JWTs, and installation
   tokens must not reach `console.log`, error messages, or the event log.
3. **Verify raw bodies.** Webhook HMAC must be computed over the raw request body,
   never a re-serialized object.
4. **Strict TypeScript.** No `any` in new code, and no `@ts-expect-error` without a
   comment explaining why.

## Setup

```bash
git clone https://github.com/nurunnobejisan/repo-pulse-api.git
cd repo-pulse-api
npm install
cp .env.example .env    # fill in the GitHub App values, or leave them blank for unit tests
```

## Checks before opening a pull request

```bash
npm run typecheck   # strict tsc over src/ and tests/
npm test            # vitest
npm run build       # emits dist/
```

## Pull requests

- One concern per PR with an imperative title, e.g. `fix(webhook): reject bodies over 1 MB`.
- Describe the behaviour change and how you verified it.
- New route or helper ⇒ new test in `tests/`.

## Security

Please read [`SECURITY.md`](SECURITY.md) before reporting a vulnerability; security
issues must not go through public issues.
