/**
 * Repo Pulse API — HTTP server.
 *
 * Routes:
 *   GET  /health              liveness probe (no auth)
 *   POST /webhooks            GitHub webhook receiver (HMAC-verified, 202)
 *   GET  /api/pulse?owner=&repo=&installation=
 *                             repo pulse via the GitHub API (installation token)
 *   GET  /api/events?limit=   recent webhook events from the JSONL log
 *
 * If PULSE_API_KEY is set, /api/* requires `Authorization: Bearer <key>`.
 * The webhook endpoint authenticates with the GitHub HMAC signature instead.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { loadConfig, type AppConfig } from "./config.js";
import { EventStore } from "./store.js";
import { parseEvent, verifySignature } from "./webhook.js";
import { getInstallationToken, type FetchLike } from "./installation.js";
import { getRepoPulse } from "./github-client.js";

export interface ServerDeps {
  config: AppConfig;
  store: EventStore;
  fetchFn?: FetchLike;
  /** Injected for tests: how to read the private key. */
  readPrivateKey?: (path: string) => string;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function readBody(req: IncomingMessage, maxBytes = 5 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function authorized(req: IncomingMessage, apiKey: string | null): boolean {
  if (!apiKey) return true;
  const header = req.headers.authorization ?? "";
  return header === `Bearer ${apiKey}`;
}

export function createPulseServer(deps: ServerDeps): Server {
  const { config, store, fetchFn = fetch } = deps;
  const readPrivateKey = deps.readPrivateKey ?? ((p: string) => readFileSync(p, "utf8"));

  return createServer((req, res) => {
    void handle(req, res).catch((err: unknown) => {
      json(res, 500, { error: err instanceof Error ? err.message : String(err) });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    const route = `${req.method ?? "GET"} ${url.pathname}`;

    if (route === "GET /health") {
      json(res, 200, { ok: true, service: "repo-pulse-api" });
      return;
    }

    if (route === "POST /webhooks") {
      const body = await readBody(req);
      const signature = req.headers["x-hub-signature-256"];
      if (!verifySignature(config.webhookSecret, body, Array.isArray(signature) ? signature[0] : signature)) {
        json(res, 401, { error: "invalid webhook signature" });
        return;
      }
      const event = parseEvent(
        (req.headers["x-github-event"] as string | undefined) ?? null,
        (req.headers["x-github-delivery"] as string | undefined) ?? null,
        body,
      );
      store.append({
        receivedAt: new Date().toISOString(),
        event: event.event,
        deliveryId: event.deliveryId,
        action: event.action,
        repository: event.repository,
        payload: event.payload,
      });
      json(res, 202, { ok: true, event: event.event, deliveryId: event.deliveryId });
      return;
    }

    if (route.startsWith("GET /api/")) {
      if (!authorized(req, config.apiKey)) {
        json(res, 401, { error: "missing or invalid bearer token" });
        return;
      }

      if (url.pathname === "/api/events") {
        const limit = Number(url.searchParams.get("limit") ?? 50);
        json(res, 200, { events: store.read(Number.isFinite(limit) ? limit : 50) });
        return;
      }

      if (url.pathname === "/api/pulse") {
        const owner = url.searchParams.get("owner") ?? "";
        const repo = url.searchParams.get("repo") ?? "";
        const installationId = url.searchParams.get("installation") ?? config.installationId;
        if (!owner || !repo) {
          json(res, 400, { error: "owner and repo query parameters are required" });
          return;
        }
        if (!config.appId || !installationId) {
          json(res, 503, {
            error: "GITHUB_APP_ID / installation id not configured — see .env.example",
          });
          return;
        }

        let privateKeyPem: string;
        try {
          privateKeyPem = readPrivateKey(config.privateKeyPath);
        } catch {
          json(res, 503, {
            error: `cannot read private key at ${config.privateKeyPath} — see README "GitHub App setup"`,
          });
          return;
        }

        const { token } = await getInstallationToken({
          appId: config.appId,
          privateKeyPem,
          installationId,
          fetchFn,
        });
        const pulse = await getRepoPulse(token, owner, repo, fetchFn);
        json(res, 200, pulse);
        return;
      }

      json(res, 404, { error: "not found" });
      return;
    }

    json(res, 404, { error: "not found" });
  }
}

function isMain(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === new URL(`file://${entry}`).href;
}

if (isMain()) {
  const config = loadConfig();
  const store = new EventStore(config.dataDir);
  const server = createPulseServer({ config, store });
  server.listen(config.port, () => {
    // Log non-secret config only — never the key or webhook secret.
    console.log(`repo-pulse-api listening on http://localhost:${config.port}`);
    console.log(`  app id: ${config.appId || "(not set)"}`);
    console.log(`  events: ${store.file}`);
  });
}
