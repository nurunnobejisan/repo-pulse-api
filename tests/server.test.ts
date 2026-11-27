import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createPulseServer, type ServerDeps } from "../src/server.js";
import { EventStore } from "../src/store.js";
import { loadConfig, type AppConfig } from "../src/config.js";
import { testKeyPair } from "./helpers.js";

const { privateKeyPem } = testKeyPair();
const SECRET = "webhook-secret-for-tests";

const dirs: string[] = [];
const servers: Server[] = [];

function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    ...loadConfig({}),
    appId: "424242",
    installationId: "987654",
    privateKeyPath: "/nonexistent/key.pem",
    webhookSecret: SECRET,
    apiKey: null,
    dataDir: mkdtempSync(path.join(tmpdir(), "pulse-server-")),
    ...overrides,
  };
}

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function start(deps: ServerDeps): Promise<{ url: string; store: EventStore }> {
  dirs.push(deps.config.dataDir);
  const server = createPulseServer(deps);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  return { url: `http://127.0.0.1:${address.port}`, store: deps.store };
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))),
  );
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("Repo Pulse API server", () => {
  it("serves a liveness probe without auth", async () => {
    const config = testConfig();
    const { url } = await start({ config, store: new EventStore(config.dataDir) });
    const res = await fetch(`${url}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: "repo-pulse-api" });
  });

  it("rejects webhooks with an invalid signature (401) and stores nothing", async () => {
    const config = testConfig();
    const store = new EventStore(config.dataDir);
    const { url } = await start({ config, store });

    const body = JSON.stringify({ action: "opened" });
    const res = await fetch(`${url}/webhooks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": sign(body, "wrong-secret"),
        "X-GitHub-Event": "pull_request",
      },
      body,
    });
    expect(res.status).toBe(401);
    expect(store.read()).toHaveLength(0);
  });

  it("accepts a correctly signed webhook (202) and logs the event", async () => {
    const config = testConfig();
    const store = new EventStore(config.dataDir);
    const { url } = await start({ config, store });

    const body = JSON.stringify({
      action: "opened",
      repository: { full_name: "nurunnobejisan/SEO-Studio" },
    });
    const res = await fetch(`${url}/webhooks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": sign(body),
        "X-GitHub-Event": "pull_request",
        "X-GitHub-Delivery": "delivery-guid-1",
      },
      body,
    });
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ ok: true, event: "pull_request" });

    const events = await (await fetch(`${url}/api/events`)).json() as {
      events: { event: string; repository: string; deliveryId: string }[];
    };
    expect(events.events).toHaveLength(1);
    expect(events.events[0]).toMatchObject({
      event: "pull_request",
      repository: "nurunnobejisan/SEO-Studio",
      deliveryId: "delivery-guid-1",
    });
  });

  it("enforces the bearer token on /api/* when PULSE_API_KEY is set", async () => {
    const config = testConfig({ apiKey: "local-api-key" });
    const { url } = await start({ config, store: new EventStore(config.dataDir) });

    expect((await fetch(`${url}/api/events`)).status).toBe(401);
    const ok = await fetch(`${url}/api/events`, {
      headers: { Authorization: "Bearer local-api-key" },
    });
    expect(ok.status).toBe(200);
  });

  it("requires owner and repo for /api/pulse", async () => {
    const config = testConfig();
    const { url } = await start({ config, store: new EventStore(config.dataDir) });
    const res = await fetch(`${url}/api/pulse`);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: expect.stringContaining("owner") });
  });

  it("answers 503 when the App key is not configured yet", async () => {
    const config = testConfig();
    const { url } = await start({ config, store: new EventStore(config.dataDir) });
    const res = await fetch(`${url}/api/pulse?owner=o&repo=r`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: expect.stringContaining("private key") });
  });

  it("mints a token and returns the pulse end-to-end (mocked GitHub)", async () => {
    const config = testConfig({ privateKeyPath: "/fake/key.pem" });
    const fetchFn = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes("/access_tokens")) {
        return Response.json({ token: "ghs_e2e", expires_at: "2099-01-01T00:00:00Z" });
      }
      if (u.endsWith("/pulls?state=open&per_page=10")) return Response.json([]);
      if (u.endsWith("/commits?per_page=5")) {
        return Response.json([
          {
            sha: "abc123",
            commit: { message: "hello", author: { name: "dev", date: "2026-11-27T00:00:00Z" } },
          },
        ]);
      }
      return Response.json({ default_branch: "main" });
    }) as typeof fetch;

    const { url } = await start({
      config,
      store: new EventStore(config.dataDir),
      fetchFn,
      readPrivateKey: () => privateKeyPem,
    });

    const res = await fetch(`${url}/api/pulse?owner=nurunnobejisan&repo=SEO-Studio`);
    expect(res.status).toBe(200);
    const pulse = (await res.json()) as { defaultBranch: string; recentCommits: { sha: string }[] };
    expect(pulse.defaultBranch).toBe("main");
    expect(pulse.recentCommits[0]?.sha).toBe("abc123");
  });

  it("404s unknown routes", async () => {
    const config = testConfig();
    const { url } = await start({ config, store: new EventStore(config.dataDir) });
    expect((await fetch(`${url}/nope`)).status).toBe(404);
  });
});