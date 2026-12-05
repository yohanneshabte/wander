import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY,
  MAX_COLLECTION_ITEMS,
  STORAGE_KEY,
  addPersonalItem,
  clearPersonalStorage,
  commitPersonalStorage,
  mergePersonalData,
  parsePersonalBackup,
  readPersonalStorage,
  redactSensitiveText,
  removePersonalItem,
  sanitizePersonalData,
  serializePersonalBackup,
  updatePersonalItem,
  writePersonalStorage,
  type StorageLike,
} from "./store.ts";

const DEFAULT_VENUE = "Venue A";
const OTHER_VENUE = "Venue B";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function quotaError(): Error {
  const err = new Error("Quota exceeded");
  err.name = "QuotaExceededError";
  return err;
}

describe("readPersonalStorage and writePersonalStorage", () => {
  it("persists a versioned envelope and reads it back", () => {
    const storage = memoryStorage();
    const withSession = addPersonalItem(EMPTY, "sessions", {
      id: "s-1",
      date: "2026-11-05",
      venue: DEFAULT_VENUE,
    });

    const written = writePersonalStorage(withSession, storage);
    assert.equal(written.ok, true);
    assert.equal(written.error, null);
    assert.ok(written.updatedAt);

    const loaded = readPersonalStorage(storage);
    assert.equal(loaded.error, null);
    assert.equal(loaded.updatedAt, written.updatedAt);
    assert.equal(loaded.data.sessions.length, 1);
    assert.equal(loaded.data.sessions[0]?.venue, DEFAULT_VENUE);
  });

  it("reads legacy flat wander-personal-v1 payloads", () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        sessions: [
          {
            id: "legacy-1",
            date: "2026-10-12",
            venue: DEFAULT_VENUE,
            tempF: 125,
            minutes: 12,
            coolDown: true,
          },
        ],
        hsaTarget: 2500,
      }),
    });

    const loaded = readPersonalStorage(storage);
    assert.equal(loaded.error, null);
    assert.equal(loaded.data.sessions.length, 1);
    assert.equal(loaded.data.hsaTarget, 2500);
    assert.equal(loaded.data.credits.total, EMPTY.credits.total);
  });

  it("migrates legacy device and venue labels without retaining health fields", () => {
    const data = sanitizePersonalData({
      sessions: [{ id: "s", date: "2026-01-01", venue: " Recovery studio ", tempF: 120 }],
      planned: [{ id: "p", date: "2026-01-01", venue: "Recovery studio" }],
      panelTests: [{ id: "d", date: "2026-01-01", device: "Panel", skinCheck: true }],
      membership: { venueName: "Recovery studio" },
    });
    assert.equal(data.sessions[0].venue, "Studio");
    assert.equal(data.planned[0].venue, "Studio");
    assert.equal(data.membership.venueName, "Studio");
    assert.deepEqual(data.devices[0], { id: "d", date: "2026-01-01", device: "Panel", note: "" });
    assert.equal("tempF" in data.sessions[0], false);
    assert.equal("skinCheck" in data.devices[0], false);
  });

  it("reports quota_exceeded when setItem fails while keeping sanitized in-memory data", () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw quotaError();
      },
      removeItem: () => {},
    };

    const next = addPersonalItem(EMPTY, "sessions", {
      id: "s-quota",
      date: "2026-11-06",
      venue: DEFAULT_VENUE,
    });

    const result = writePersonalStorage(next, storage);
    assert.equal(result.ok, false);
    assert.equal(result.error?.kind, "quota_exceeded");
    assert.equal(result.data.sessions.length, 1);
    assert.equal(result.data.sessions[0]?.id, "s-quota");
  });

  it("reports blocked storage on initial read when storage writes are blocked", () => {
    const blockedStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        const err = new Error("Access denied");
        err.name = "SecurityError";
        throw err;
      },
      removeItem: () => {},
    };

    const loaded = readPersonalStorage(blockedStorage);
    assert.equal(loaded.error?.kind, "blocked");
    assert.deepEqual(loaded.data, EMPTY);
  });

  it("flags corrupt JSON without overwriting the stored value", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: "{not-valid-json" });

    const loaded = readPersonalStorage(storage);
    assert.equal(loaded.error?.kind, "corrupt");
    assert.equal(storage.dump()[STORAGE_KEY], "{not-valid-json");
  });

  it("clears stored personal data cleanly", () => {
    const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify(EMPTY) });
    const cleared = clearPersonalStorage(storage);
    assert.equal(cleared.ok, true);
    assert.equal(storage.getItem(STORAGE_KEY), null);
  });

  it("reconciles stale tab additions, edits, deletions, and independent settings", () => {
    const storage = memoryStorage();
    const base = addPersonalItem(EMPTY, "gear", {
      id: "original",
      name: "Original",
      date: "2026-05-01",
      price: 50,
      source: "Manual",
    });
    writePersonalStorage(base, storage);
    const remote = addPersonalItem({ ...base, hsaTarget: 4500 }, "gear", {
      id: "remote",
      name: "Remote",
      date: "2026-05-02",
      price: 20,
      source: "Manual",
    });
    writePersonalStorage(remote, storage);
    const local = addPersonalItem(removePersonalItem(base, "gear", "original"), "gear", {
      id: "local",
      name: "Local",
      date: "2026-05-03",
      price: 30,
      source: "Manual",
    });
    const result = commitPersonalStorage(
      base,
      {
        ...local,
        membership: { ...local.membership, monthlyPrice: 75 },
      },
      storage,
    );
    assert.equal(result.ok, true);
    assert.deepEqual(
      result.data.gear.map((item) => item.id),
      ["local", "remote"],
    );
    assert.equal(result.data.hsaTarget, 4500);
    assert.equal(result.data.membership.monthlyPrice, 75);
    assert.deepEqual(readPersonalStorage(storage).data, result.data);
  });

  it("preserves remote edits to unchanged records and applies local edits", () => {
    const storage = memoryStorage();
    const base = addPersonalItem(
      addPersonalItem(EMPTY, "gear", {
        id: "a",
        name: "A",
        date: "2026-05-01",
        price: 1,
        source: "Manual",
      }),
      "gear",
      { id: "b", name: "B", date: "2026-05-01", price: 2, source: "Manual" },
    );
    const remote = updatePersonalItem(base, "gear", "a", { price: 10 });
    const local = updatePersonalItem(base, "gear", "b", { price: 20 });
    writePersonalStorage(remote, storage);
    const result = commitPersonalStorage(base, local, storage);
    assert.equal(result.ok, true);
    assert.equal(result.data.gear.find((item) => item.id === "a")?.price, 10);
    assert.equal(result.data.gear.find((item) => item.id === "b")?.price, 20);
  });

  it("does not overwrite unreadable storage or truncate an over-limit merge", () => {
    const corrupt = memoryStorage({ [STORAGE_KEY]: "{invalid" });
    assert.equal(commitPersonalStorage(EMPTY, EMPTY, corrupt).ok, false);
    assert.equal(corrupt.getItem(STORAGE_KEY), "{invalid");

    const storage = memoryStorage();
    const full = {
      ...EMPTY,
      gear: Array.from({ length: MAX_COLLECTION_ITEMS }, (_, i) => ({
        id: `g-${i}`,
        name: "Item",
        date: "2026-05-01",
        price: 1,
        source: "Manual",
      })),
    };
    writePersonalStorage(full, storage);
    const local = addPersonalItem(EMPTY, "gear", {
      id: "local",
      name: "Local",
      date: "2026-05-01",
      price: 1,
      source: "Manual",
    });
    const result = commitPersonalStorage(EMPTY, local, storage);
    assert.equal(result.ok, false);
    assert.equal(result.error?.kind, "limit_exceeded");
    assert.equal(result.data.gear[0]?.id, "local");
    assert.equal(readPersonalStorage(storage).data.gear.length, MAX_COLLECTION_ITEMS);
  });
});

describe("redactSensitiveText and sanitizePersonalData", () => {
  it("preserves generic labels while redacting emails, URLs, phones, IDs, and card numbers", () => {
    assert.equal(
      redactSensitiveText("Water + Contrast (hot and cold) 120–130°F"),
      "Water + Contrast (hot and cold) 120–130°F",
    );
    assert.equal(
      redactSensitiveText(
        "Order from https://example.com/orders/99?token=placeholder for user@example.com",
      ),
      "Order from [redacted-url] for [redacted-email]",
    );
    assert.equal(
      redactSensitiveText(
        "Call (555) 555-0123 or +1 555-555-0199 · ID 000-00-0000 · Card 0000 0000 0000 0000",
      ),
      "Call [redacted-phone] or [redacted-phone] · ID [redacted-id] · Card [redacted-account]",
    );
  });

  it("strips unknown user, customer, vendor, and health keys and invalid dates", () => {
    const dirty = {
      customerName: "<CLIENT_NAME>",
      vendorToken: "<API_KEY>",
      diagnosis: "should-not-persist",
      sessions: [
        {
          id: "s-valid",
          date: "2026-11-01",
          venue: `${DEFAULT_VENUE} https://example.com/ref?u=1`,
          tempF: 130,
          minutes: 15,
          coolDown: true,
          notes: "private note",
          customerEmail: "user@example.com",
        },
        {
          id: "s-bad-date",
          date: "2026-02-30",
          venue: DEFAULT_VENUE,
          tempF: 120,
          minutes: 10,
          coolDown: true,
        },
      ],
      hsa: [
        { id: "h-valid", date: "2026-11-02", amount: 45.556, category: "Sauna / heat" },
        { id: "h-zero", date: "2026-11-02", amount: 0, category: "Other" },
      ],
    };

    const clean = sanitizePersonalData(dirty);
    assert.equal("customerName" in clean, false);
    assert.equal("vendorToken" in clean, false);
    assert.equal("diagnosis" in clean, false);
    assert.equal(clean.sessions.length, 1);
    assert.equal(clean.sessions[0]?.venue, `${DEFAULT_VENUE} [redacted-url]`);
    assert.equal("notes" in (clean.sessions[0] as Record<string, unknown>), false);
    assert.equal(clean.hsa.length, 1);
    assert.equal(clean.hsa[0]?.amount, 45.56);
  });
});

describe("CRUD and backup helpers", () => {
  it("creates, updates in place, and deletes collection items", () => {
    let state = addPersonalItem(EMPTY, "planned", {
      id: "p-late",
      date: "2026-11-10",
      time: "14:00",
      title: "Afternoon session",
      venue: DEFAULT_VENUE,
    });
    state = addPersonalItem(state, "planned", {
      id: "p-early",
      date: "2026-11-04",
      time: "09:00",
      title: "Morning session",
      venue: DEFAULT_VENUE,
    });

    assert.deepEqual(
      state.planned.map((p) => p.id),
      ["p-early", "p-late"],
    );

    state = updatePersonalItem(state, "planned", "p-early", {
      date: "2026-11-12",
      venue: OTHER_VENUE,
    });
    assert.deepEqual(
      state.planned.map((p) => [p.id, p.venue]),
      [
        ["p-late", DEFAULT_VENUE],
        ["p-early", OTHER_VENUE],
      ],
    );

    state = removePersonalItem(state, "planned", "p-late");
    assert.equal(state.planned.length, 1);
    assert.equal(state.planned[0]?.id, "p-early");
  });

  it("exports, validates, and merges JSON backups while rejecting unrelated JSON", () => {
    const base = addPersonalItem(EMPTY, "gear", {
      id: "g-1",
      name: "Item A",
      date: "2026-05-01",
      price: 50,
      source: "Manual",
    });
    const incoming = addPersonalItem(EMPTY, "gear", {
      id: "g-2",
      name: "Item B user@example.com",
      date: "2026-06-01",
      price: 75,
      source: "Manual",
    });

    const json = serializePersonalBackup(incoming);
    const parsed = parsePersonalBackup(json);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.itemCount, 1);
      assert.equal(parsed.data.gear[0]?.name, "Item B [redacted-email]");
      const merged = mergePersonalData(base, parsed.data);
      assert.equal(merged.gear.length, 2);
    }

    const invalid = parsePersonalBackup('{"unrelated": true}');
    assert.equal(invalid.ok, false);
  });
});
