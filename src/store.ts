/**
 * Append-only JSONL event log for delivered webhooks.
 *
 * One JSON object per line; `read(limit)` returns the most recent entries.
 */
import { appendFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

export interface StoredEvent {
  receivedAt: string;
  event: string;
  deliveryId: string | null;
  action: string | null;
  repository: string | null;
  payload: unknown;
}

export class EventStore {
  private readonly filePath: string;

  constructor(dataDir: string, fileName = "events.jsonl") {
    this.filePath = path.resolve(dataDir, fileName);
  }

  get file(): string {
    return this.filePath;
  }

  append(event: StoredEvent): void {
    mkdirSync(path.dirname(this.filePath), { recursive: true });
    appendFileSync(this.filePath, `${JSON.stringify(event)}\n`, "utf8");
  }

  /** Most recent `limit` events, oldest first within that window. */
  read(limit = 50): StoredEvent[] {
    if (!existsSync(this.filePath)) return [];
    const lines = readFileSync(this.filePath, "utf8").split("\n").filter(Boolean);
    const tail = lines.slice(-Math.max(0, limit));
    const events: StoredEvent[] = [];
    for (const line of tail) {
      try {
        events.push(JSON.parse(line) as StoredEvent);
      } catch {
        // Skip corrupt lines rather than failing the whole read.
      }
    }
    return events;
  }
}
