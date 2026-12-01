# Contributing to Repo Pulse API

Contributions are welcome! Please open an issue before proposing major architectural changes.

## Local Setup

```bash
git clone https://github.com/nurunnobejisan/repo-pulse-api.git
cd repo-pulse-api
npm ci
npm run lint
npm test
npm run build
```

## Security & PR Guidelines

- Never commit `.env`, `.secrets/`, `.pem` private keys, or webhook secrets.
- Always verify webhook signatures on raw `Buffer` bytes using `crypto.timingSafeEqual`.
- Keep TypeScript `strict: true` clean (`npm run typecheck`) and add Vitest coverage in `tests/` for any new routes or auth checks.
