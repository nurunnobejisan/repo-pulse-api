import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EventStore, type StoredEvent } from "../src/store.js";

const dirs: string[] = [];

function tmpStore(): EventStore {
  const dir = mkdtempSync(path.join(tmpdir(), "pulse-store-"));
  dirs.push(dir);
  return new EventStore(dir);
}

function event(n: number): StoredEvent {
  return {
    receivedAt: `2026-11-27T00:00:0${n}.000Z`,
    event: "push",
    deliveryId: `d-${n}`,
    action: null,
    repository: "nurunnobejisan/SEO-Studio",
    payload: { n },
  };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("EventStore (JSONL)", () => {
  it("returns an empty list when nothing has been stored", () => {
    expect(tmpStore().read()).toEqual([]);
  });

  it("appends and reads events back", () => {
    const store = tmpStore();
    store.append(event(1));
    store.append(event(2));
    const events = store.read();
    expect(events).toHaveLength(2);
    expect(events[0]?.deliveryId).toBe("d-1");
    expect(events[1]?.deliveryId).toBe("d-2");
  });

  it("limits reads to the most recent entries", () => {
    const store = tmpStore();
    for (let i = 0; i < 10; i++) store.append(event(i));
    const recent = store.read(3);
    expect(recent.map((e) => e.deliveryId)).toEqual(["d-7", "d-8", "d-9"]);
  });

  it("skips corrupt lines instead of failing the read", () => {
    const store = tmpStore();
    store.append(event(1));
    writeFileSync(store.file, "not-json\n", { flag: "a" });
    store.append(event(2));
    expect(store.read().map((e) => e.deliveryId)).toEqual(["d-1", "d-2"]);
  });
});
