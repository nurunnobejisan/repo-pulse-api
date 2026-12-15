# Security policy

## Supported versions

The `main` branch is the supported line; releases are tagged from it.

## Reporting a vulnerability

This service verifies GitHub webhooks and mints GitHub App tokens, so signature and
credential-handling issues are treated as high priority.

- **Do not** open a public issue for a security problem.
- Email **jisan@razibmarketing.net** with the subject `repo-pulse-api security`, or use
  GitHub's private **Report a vulnerability** flow on the Security tab.
- Include the commit you tested, a minimal reproduction, and the impact you observed.
- You can expect an acknowledgement within **72 hours** and a status update within **7 days**.

Please allow a reasonable fix window before public disclosure.

## What is in scope

- Webhook signature verification (`X-Hub-Signature-256`, timing-safe comparison)
- GitHub App JWT signing and installation-token caching (`src/jwt.ts`, `src/installation.ts`)
- Authentication on `/api/*` routes when `PULSE_API_KEY` is set
- Request body limits, header handling, and event-log injection (`src/server.ts`, `src/store.ts`)

## What is not in scope

- Missing security headers on a self-hosted deployment behind your own proxy
- Rate limiting or abuse protection — deploy behind a proxy or gateway for that
- Reports that require the attacker to already hold the App private key or webhook secret
