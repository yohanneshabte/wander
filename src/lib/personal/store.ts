/**
 * Device-only storage and CRUD helpers for the personal dashboard (`localStorage`, nothing sent to a server).
 *
 * Best practices for user, customer, vendor, and sensitive data in browser storage:
 * - Strict allowlist normalization: unknown keys (notes, emails, vendor URLs/tokens, order/account IDs, diagnoses) are dropped.
 * - Automatic sensitive-text redaction: URLs, emails, phone numbers, SSNs, and card/account digit sequences are redacted before persistence.
 * - Versioned envelope (`version: 1`) with legacy `wander-personal-v1` read compatibility.
 * - Explicit persistence status & error reporting when storage is full, blocked, or unreadable.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { CREDITS_DEFAULT, HSA_TARGET_DEFAULT, MEMBERSHIP_DEFAULT } from "./config.ts";
import {
  uid,
  type CreditUse,
  type Gear,
  type HsaSpend,
  type PanelTest,
  type Planned,
  type SaunaSession,
} from "./calc.ts";

export const STORAGE_KEY = "wander-personal-v1";
const PROBE_KEY = "wander-personal-probe";
export const SCHEMA_VERSION = 1;
export const MAX_LABEL_LENGTH = 120;
export const MAX_COLLECTION_ITEMS = 500;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type PersistenceStatus = "loading" | "saved" | "error";
export type PersistenceErrorKind = "quota_exceeded" | "blocked" | "corrupt" | "limit_exceeded";

export type PersistenceError = {
  kind: PersistenceErrorKind;
  message: string;
};

/** Only counts, dates, generic venue/gear labels, temps/minutes, and amounts. No health or identity fields by design. */
export type PersonalData = {
  sessions: SaunaSession[];
  panelTests: PanelTest[];
  planned: Planned[];
  gear: Gear[];
  hsa: HsaSpend[];
  hsaTarget: number;
  credits: { label: string; total: number; used: CreditUse[] };
  membership: { label: string; venueName: string; monthlyPrice: number };
};

export type PersonalCollectionKey = "sessions" | "panelTests" | "planned" | "gear" | "hsa";

export type PersonalCollectionMap = {
  sessions: SaunaSession;
  panelTests: PanelTest;
  planned: Planned;
  gear: Gear;
  hsa: HsaSpend;
};

type StoredEnvelope = {
  version: number;
  updatedAt: string;
  data: PersonalData;
};

const PERSONAL_KEYS = [
  "sessions",
  "panelTests",
  "planned",
  "gear",
  "hsa",
  "hsaTarget",
  "credits",
  "membership",
] as const;

export const EMPTY: PersonalData = {
  sessions: [],
  panelTests: [],
  planned: [],
  gear: [],
  hsa: [],
  hsaTarget: HSA_TARGET_DEFAULT,
  credits: { ...CREDITS_DEFAULT, used: [] },
  membership: { ...MEMBERSHIP_DEFAULT },
};

function cloneEmpty(): PersonalData {
  return {
    sessions: [],
    panelTests: [],
    planned: [],
    gear: [],
    hsa: [],
    hsaTarget: HSA_TARGET_DEFAULT,
    credits: { ...CREDITS_DEFAULT, used: [] },
    membership: { ...MEMBERSHIP_DEFAULT },
  };
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return uid();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/g;
const PHONE_PATTERN =
  /(?:^|(?<=[\s([{]))(?:\+\d{1,2}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g;

function redactLongDigitRuns(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input[i] >= "0" && input[i] <= "9") {
      let end = i;
      let digits = 0;
      while (end < input.length) {
        const ch = input[end];
        if (ch >= "0" && ch <= "9") {
          digits++;
          end++;
        } else if (
          (ch === " " || ch === "-") &&
          end + 1 < input.length &&
          input[end + 1] >= "0" &&
          input[end + 1] <= "9"
        ) {
          end++;
        } else {
          break;
        }
      }
      if (digits >= 13 && digits <= 19) {
        out += "[redacted-account]";
        i = end;
        continue;
      }
    }
    out += input[i];
    i++;
  }
  return out;
}

function redactToken(token: string): string {
  const leadMatch = token.match(/^[([{"']*/);
  const trailMatch = token.match(/[)\]}"',;:.!?]*$/);
  const lead = leadMatch ? leadMatch[0] : "";
  const trail = trailMatch ? trailMatch[0] : "";
  const core = token.slice(lead.length, token.length - trail.length);
  const lower = core.toLowerCase();

  if (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("www.") ||
    /^[a-z0-9.-]+\.[a-z]{2,}(?:\/|$)/i.test(lower)
  ) {
    return `${lead}[redacted-url]${trail}`;
  }

  const at = core.indexOf("@");
  if (at > 0 && at === core.lastIndexOf("@")) {
    const domain = core.slice(at + 1);
    const dot = domain.lastIndexOf(".");
    if (dot > 0 && dot < domain.length - 2) {
      return `${lead}[redacted-email]${trail}`;
    }
  }

  return token;
}

function stripControlChars(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    out += code < 32 || code === 127 ? " " : raw[i];
  }
  return out;
}

/**
 * Redacts common personal, customer, vendor, and account identifiers from free-text labels
 * before storing in unencrypted browser storage.
 */
export function redactSensitiveText(raw: string): string {
  const bounded = stripControlChars(raw.slice(0, 2000));
  const tokenRedacted = bounded.split(/\s+/).filter(Boolean).map(redactToken).join(" ");
  return redactLongDigitRuns(
    tokenRedacted.replace(SSN_PATTERN, "[redacted-id]").replace(PHONE_PATTERN, "[redacted-phone]"),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeLabel(value: unknown, fallback = "", maxLength = MAX_LABEL_LENGTH): string {
  if (typeof value !== "string") return fallback;
  const cleaned = redactSensitiveText(value).slice(0, maxLength).trim();
  return cleaned;
}

export function sanitizeDate(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return fallback;
  const [y, m, d] = trimmed.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return fallback;
  }
  return trimmed;
}

export function sanitizeTime(value: unknown, fallback = "09:00"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeId(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value
      .trim()
      .slice(0, 64)
      .replace(/[^a-zA-Z0-9_-]/g, "");
    if (trimmed) return trimmed;
  }
  return createId();
}

function sanitizeNumber(
  value: unknown,
  opts: { fallback: number; min: number; max: number; decimals?: number },
): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return opts.fallback;
  const clamped = Math.min(opts.max, Math.max(opts.min, num));
  if (opts.decimals === undefined) return clamped;
  const factor = 10 ** opts.decimals;
  return Math.round(clamped * factor) / factor;
}

function sanitizeSession(raw: unknown): SaunaSession | null {
  if (!isRecord(raw)) return null;
  const date = sanitizeDate(raw.date);
  if (!date) return null;
  return {
    id: sanitizeId(raw.id),
    date,
    venue: sanitizeLabel(raw.venue, "Venue"),
    tempF: sanitizeNumber(raw.tempF, { fallback: 125, min: 0, max: 300, decimals: 0 }),
    minutes: sanitizeNumber(raw.minutes, { fallback: 15, min: 0, max: 600, decimals: 0 }),
    coolDown: Boolean(raw.coolDown),
  };
}

function sanitizePanelTest(raw: unknown): PanelTest | null {
  if (!isRecord(raw)) return null;
  const date = sanitizeDate(raw.date);
  if (!date) return null;
  return {
    id: sanitizeId(raw.id),
    date,
    device: sanitizeLabel(raw.device, "Device"),
    area: sanitizeLabel(raw.area),
    setting: sanitizeLabel(raw.setting),
    minutes: sanitizeNumber(raw.minutes, { fallback: 10, min: 0, max: 600, decimals: 0 }),
    skinCheck: Boolean(raw.skinCheck),
  };
}

function sanitizePlanned(raw: unknown): Planned | null {
  if (!isRecord(raw)) return null;
  const date = sanitizeDate(raw.date);
  if (!date) return null;
  return {
    id: sanitizeId(raw.id),
    date,
    time: sanitizeTime(raw.time, "09:00"),
    title: sanitizeLabel(raw.title) || "Planned session",
    venue: sanitizeLabel(raw.venue),
  };
}

function sanitizeGear(raw: unknown): Gear | null {
  if (!isRecord(raw)) return null;
  const name = sanitizeLabel(raw.name);
  if (!name) return null;
  return {
    id: sanitizeId(raw.id),
    date: sanitizeDate(raw.date, ""),
    name,
    price: sanitizeNumber(raw.price, { fallback: 0, min: 0, max: 1_000_000, decimals: 2 }),
    source: sanitizeLabel(raw.source, "Manual", 32) || "Manual",
  };
}

function sanitizeHsa(raw: unknown): HsaSpend | null {
  if (!isRecord(raw)) return null;
  const date = sanitizeDate(raw.date);
  const amount = sanitizeNumber(raw.amount, {
    fallback: 0,
    min: 0,
    max: 1_000_000,
    decimals: 2,
  });
  if (!date || !(amount > 0)) return null;
  return {
    id: sanitizeId(raw.id),
    date,
    amount,
    category: sanitizeLabel(raw.category, "Other", 64) || "Other",
  };
}

function sanitizeCreditUse(raw: unknown): CreditUse | null {
  if (!isRecord(raw)) return null;
  const date = sanitizeDate(raw.date);
  if (!date) return null;
  return {
    id: sanitizeId(raw.id),
    date,
  };
}

function sanitizeList<T>(
  raw: unknown,
  mapItem: (item: unknown) => T | null,
  limit = MAX_COLLECTION_ITEMS,
): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const entry of raw) {
    if (out.length >= limit) break;
    const clean = mapItem(entry);
    if (clean) out.push(clean);
  }
  return out;
}

/**
 * Normalizes untrusted or user-edited data to an allowlisted `PersonalData` shape,
 * stripping unknown keys and redacting sensitive text patterns.
 */
export function sanitizePersonalData(raw: unknown): PersonalData {
  if (!isRecord(raw)) return cloneEmpty();
  const payload = isRecord(raw.data) && typeof raw.version === "number" ? raw.data : raw;

  const creditsRaw = isRecord(payload.credits) ? payload.credits : {};
  const membershipRaw = isRecord(payload.membership) ? payload.membership : {};

  const planned = sanitizeList(payload.planned, sanitizePlanned).sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time),
  );

  return {
    sessions: sanitizeList(payload.sessions, sanitizeSession),
    panelTests: sanitizeList(payload.panelTests, sanitizePanelTest),
    planned,
    gear: sanitizeList(payload.gear, sanitizeGear),
    hsa: sanitizeList(payload.hsa, sanitizeHsa),
    hsaTarget: sanitizeNumber(payload.hsaTarget, {
      fallback: HSA_TARGET_DEFAULT,
      min: 0,
      max: 1_000_000,
      decimals: 2,
    }),
    credits: {
      label:
        creditsRaw.label === undefined
          ? CREDITS_DEFAULT.label
          : sanitizeLabel(creditsRaw.label, ""),
      total: sanitizeNumber(creditsRaw.total, {
        fallback: CREDITS_DEFAULT.total,
        min: 0,
        max: 10_000,
        decimals: 0,
      }),
      used: sanitizeList(creditsRaw.used, sanitizeCreditUse),
    },
    membership: {
      label:
        membershipRaw.label === undefined
          ? MEMBERSHIP_DEFAULT.label
          : sanitizeLabel(membershipRaw.label, ""),
      venueName:
        membershipRaw.venueName === undefined
          ? MEMBERSHIP_DEFAULT.venueName
          : sanitizeLabel(membershipRaw.venueName, ""),
      monthlyPrice: sanitizeNumber(membershipRaw.monthlyPrice, {
        fallback: MEMBERSHIP_DEFAULT.monthlyPrice,
        min: 0,
        max: 100_000,
        decimals: 2,
      }),
    },
  };
}

export function classifyStorageError(err: unknown): PersistenceError {
  if (isRecord(err)) {
    const name = typeof err.name === "string" ? err.name : "";
    const code = typeof err.code === "number" ? err.code : 0;
    if (
      name === "QuotaExceededError" ||
      name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      code === 22 ||
      code === 1014
    ) {
      return {
        kind: "quota_exceeded",
        message:
          "Browser storage is full. Changes are kept in memory only and will be lost on reload — export a JSON backup or remove older entries, then retry saving.",
      };
    }
  }
  return {
    kind: "blocked",
    message:
      "Browser storage is unavailable or blocked. Changes are kept in memory only and will be lost on reload — export a JSON backup before closing this tab.",
  };
}

function resolveBrowserStorage():
  { storage: StorageLike; error: null } | { storage: null; error: PersistenceError } {
  if (typeof window === "undefined") {
    return { storage: null, error: classifyStorageError(new Error("No window")) };
  }
  try {
    const storage = window.localStorage;
    if (!storage) {
      return { storage: null, error: classifyStorageError(new Error("No localStorage")) };
    }
    return { storage, error: null };
  } catch (err) {
    return { storage: null, error: classifyStorageError(err) };
  }
}

function probeStorageWritable(storage: StorageLike): PersistenceError | null {
  try {
    storage.setItem(PROBE_KEY, "1");
    storage.removeItem(PROBE_KEY);
    return null;
  } catch (err) {
    return classifyStorageError(err);
  }
}

export function readPersonalStorage(storageArg?: StorageLike | null): {
  data: PersonalData;
  updatedAt: string | null;
  error: PersistenceError | null;
} {
  let storage: StorageLike | null;
  if (storageArg === undefined) {
    const resolved = resolveBrowserStorage();
    if (!resolved.storage) {
      return { data: cloneEmpty(), updatedAt: null, error: resolved.error };
    }
    storage = resolved.storage;
  } else {
    storage = storageArg;
    if (!storage) {
      return {
        data: cloneEmpty(),
        updatedAt: null,
        error: classifyStorageError(new Error("Storage unavailable")),
      };
    }
  }

  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch (err) {
    return { data: cloneEmpty(), updatedAt: null, error: classifyStorageError(err) };
  }

  if (!raw) {
    const probeError = probeStorageWritable(storage);
    return { data: cloneEmpty(), updatedAt: null, error: probeError };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      data: cloneEmpty(),
      updatedAt: null,
      error: {
        kind: "corrupt",
        message:
          "Saved browser data was unreadable and was not overwritten. Changes are kept in memory until you save over it or clear local data.",
      },
    };
  }

  const updatedAt =
    isRecord(parsed) && typeof parsed.updatedAt === "string" ? parsed.updatedAt : null;
  return {
    data: sanitizePersonalData(parsed),
    updatedAt,
    error: null,
  };
}

export function writePersonalStorage(
  data: PersonalData,
  storageArg?: StorageLike | null,
): {
  ok: boolean;
  data: PersonalData;
  updatedAt: string | null;
  error: PersistenceError | null;
} {
  const clean = sanitizePersonalData(data);
  let storage: StorageLike | null;
  if (storageArg === undefined) {
    const resolved = resolveBrowserStorage();
    if (!resolved.storage) {
      return { ok: false, data: clean, updatedAt: null, error: resolved.error };
    }
    storage = resolved.storage;
  } else {
    storage = storageArg;
    if (!storage) {
      return {
        ok: false,
        data: clean,
        updatedAt: null,
        error: classifyStorageError(new Error("Storage unavailable")),
      };
    }
  }

  const envelope: StoredEnvelope = {
    version: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    data: clean,
  };

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true, data: clean, updatedAt: envelope.updatedAt, error: null };
  } catch (err) {
    return { ok: false, data: clean, updatedAt: null, error: classifyStorageError(err) };
  }
}

export function clearPersonalStorage(storageArg?: StorageLike | null): {
  ok: boolean;
  error: PersistenceError | null;
} {
  let storage: StorageLike | null;
  if (storageArg === undefined) {
    const resolved = resolveBrowserStorage();
    if (!resolved.storage) {
      return { ok: false, error: resolved.error };
    }
    storage = resolved.storage;
  } else {
    storage = storageArg;
    if (!storage) {
      return { ok: false, error: classifyStorageError(new Error("Storage unavailable")) };
    }
  }

  try {
    storage.removeItem(STORAGE_KEY);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: classifyStorageError(err) };
  }
}

/** Pure CRUD helper: create a record in a personal collection. */
export function addPersonalItem<K extends PersonalCollectionKey>(
  data: PersonalData,
  key: K,
  item: Omit<PersonalCollectionMap[K], "id"> & { id?: string },
): PersonalData {
  const created = { ...item, id: item.id ?? createId() } as PersonalCollectionMap[K];
  const current = data[key] as PersonalCollectionMap[K][];
  const nextList = key === "planned" ? [...current, created] : [created, ...current];
  return sanitizePersonalData({ ...data, [key]: nextList });
}

/** Pure CRUD helper: update a record in place by `id`. */
export function updatePersonalItem<K extends PersonalCollectionKey>(
  data: PersonalData,
  key: K,
  id: string,
  patch: Partial<Omit<PersonalCollectionMap[K], "id">>,
): PersonalData {
  const current = data[key] as PersonalCollectionMap[K][];
  const nextList = current.map((entry) =>
    entry.id === id ? ({ ...entry, ...patch, id } as PersonalCollectionMap[K]) : entry,
  );
  return sanitizePersonalData({ ...data, [key]: nextList });
}

/** Pure CRUD helper: delete a record by `id`. */
export function removePersonalItem<K extends PersonalCollectionKey>(
  data: PersonalData,
  key: K,
  id: string,
): PersonalData {
  const current = data[key] as PersonalCollectionMap[K][];
  return sanitizePersonalData({
    ...data,
    [key]: current.filter((entry) => entry.id !== id),
  });
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of incoming) byId.set(item.id, item);
  for (const item of current) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()];
}

export function mergePersonalData(current: PersonalData, incoming: PersonalData): PersonalData {
  return sanitizePersonalData({
    sessions: mergeById(current.sessions, incoming.sessions),
    panelTests: mergeById(current.panelTests, incoming.panelTests),
    planned: mergeById(current.planned, incoming.planned),
    gear: mergeById(current.gear, incoming.gear),
    hsa: mergeById(current.hsa, incoming.hsa),
    hsaTarget: incoming.hsaTarget,
    credits: {
      label: incoming.credits.label,
      total: incoming.credits.total,
      used: mergeById(current.credits.used, incoming.credits.used),
    },
    membership: { ...incoming.membership },
  });
}

function reconcileList<T extends { id: string }>(base: T[], local: T[], latest: T[]): T[] {
  const before = new Map(base.map((item) => [item.id, item]));
  const after = new Map(local.map((item) => [item.id, item]));
  const changed = local.filter(
    (item) => JSON.stringify(item) !== JSON.stringify(before.get(item.id)),
  );
  const changedIds = new Set(changed.map((item) => item.id));
  return [
    ...changed,
    ...latest.filter(
      (item) => !changedIds.has(item.id) && (!before.has(item.id) || after.has(item.id)),
    ),
  ];
}

export function reconcilePersonalData(
  base: PersonalData,
  local: PersonalData,
  latest: PersonalData,
): PersonalData {
  const choose = <T>(before: T, after: T, current: T): T =>
    JSON.stringify(before) === JSON.stringify(after) ? current : after;
  return {
    sessions: reconcileList(base.sessions, local.sessions, latest.sessions),
    panelTests: reconcileList(base.panelTests, local.panelTests, latest.panelTests),
    planned: reconcileList(base.planned, local.planned, latest.planned),
    gear: reconcileList(base.gear, local.gear, latest.gear),
    hsa: reconcileList(base.hsa, local.hsa, latest.hsa),
    hsaTarget: choose(base.hsaTarget, local.hsaTarget, latest.hsaTarget),
    credits: {
      label: choose(base.credits.label, local.credits.label, latest.credits.label),
      total: choose(base.credits.total, local.credits.total, latest.credits.total),
      used: reconcileList(base.credits.used, local.credits.used, latest.credits.used),
    },
    membership: {
      label: choose(base.membership.label, local.membership.label, latest.membership.label),
      venueName: choose(
        base.membership.venueName,
        local.membership.venueName,
        latest.membership.venueName,
      ),
      monthlyPrice: choose(
        base.membership.monthlyPrice,
        local.membership.monthlyPrice,
        latest.membership.monthlyPrice,
      ),
    },
  };
}

export function commitPersonalStorage(
  base: PersonalData,
  local: PersonalData,
  storageArg?: StorageLike | null,
) {
  const latest = readPersonalStorage(storageArg);
  if (latest.error) return { ok: false, data: local, updatedAt: null, error: latest.error };
  const merged = reconcilePersonalData(base, local, latest.data);
  if (
    [
      merged.sessions,
      merged.panelTests,
      merged.planned,
      merged.gear,
      merged.hsa,
      merged.credits.used,
    ].some((items) => items.length > MAX_COLLECTION_ITEMS)
  ) {
    return {
      ok: false,
      data: local,
      updatedAt: null,
      error: {
        kind: "limit_exceeded" as const,
        message:
          "Changes were not saved because merging another tab's data exceeds the collection limit. Export your changes or remove entries before retrying.",
      },
    };
  }
  return writePersonalStorage(merged, storageArg);
}

export function countPersonalItems(data: PersonalData): number {
  return (
    data.sessions.length +
    data.panelTests.length +
    data.planned.length +
    data.gear.length +
    data.hsa.length +
    data.credits.used.length
  );
}

export function serializePersonalBackup(data: PersonalData): string {
  const clean = sanitizePersonalData(data);
  return JSON.stringify(
    {
      app: "wander-personal",
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: clean,
    },
    null,
    2,
  );
}

export function parsePersonalBackup(
  rawJson: string,
): { ok: true; data: PersonalData; itemCount: number } | { ok: false; error: string } {
  if (!rawJson.trim()) {
    return { ok: false, error: "Backup file is empty." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Invalid JSON file." };
  }
  if (!isRecord(parsed)) {
    return { ok: false, error: "Backup must be a JSON object." };
  }
  const candidate = isRecord(parsed.data) ? parsed.data : parsed;
  const hasKnownKey = PERSONAL_KEYS.some((key) => key in candidate);
  if (!hasKnownKey) {
    return { ok: false, error: "Unrecognized backup format — no personal log fields found." };
  }
  const data = sanitizePersonalData(candidate);
  return { ok: true, data, itemCount: countPersonalItems(data) };
}

export function usePersonal() {
  const [data, setData] = useState<PersonalData>(EMPTY);
  const dataRef = useRef<PersonalData>(EMPTY);
  const savedRef = useRef<PersonalData>(EMPTY);
  const pendingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [persistenceError, setPersistenceError] = useState<PersistenceError | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const initial = readPersonalStorage();
    dataRef.current = initial.data;
    savedRef.current = initial.data;
    setData(initial.data);
    setLastSavedAt(initial.updatedAt);
    setPersistenceError(initial.error);
    setReady(true);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      const synced = readPersonalStorage();
      if (pendingRef.current || synced.error) return;
      dataRef.current = synced.data;
      savedRef.current = synced.data;
      setData(synced.data);
      setLastSavedAt(synced.updatedAt);
      setPersistenceError(synced.error);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((nextRaw: PersonalData): boolean => {
    const result = commitPersonalStorage(savedRef.current, nextRaw);
    dataRef.current = result.data;
    setData(result.data);
    if (result.ok) {
      savedRef.current = result.data;
      pendingRef.current = false;
      setPersistenceError(null);
      setLastSavedAt(result.updatedAt);
    } else {
      pendingRef.current = true;
      setPersistenceError(result.error);
    }
    return result.ok;
  }, []);

  const update = useCallback(
    (fn: (d: PersonalData) => PersonalData): boolean => commit(fn(dataRef.current)),
    [commit],
  );

  const saveNow = useCallback((): boolean => commit(dataRef.current), [commit]);

  const addItem = useCallback(
    <K extends PersonalCollectionKey>(
      key: K,
      item: Omit<PersonalCollectionMap[K], "id"> & { id?: string },
    ): boolean => commit(addPersonalItem(dataRef.current, key, item)),
    [commit],
  );

  const updateItem = useCallback(
    <K extends PersonalCollectionKey>(
      key: K,
      id: string,
      patch: Partial<Omit<PersonalCollectionMap[K], "id">>,
    ): boolean => commit(updatePersonalItem(dataRef.current, key, id, patch)),
    [commit],
  );

  const removeItem = useCallback(
    <K extends PersonalCollectionKey>(key: K, id: string): boolean =>
      commit(removePersonalItem(dataRef.current, key, id)),
    [commit],
  );

  const importBackup = useCallback(
    (
      rawJson: string,
      mode: "replace" | "merge" = "replace",
    ): { ok: true; itemCount: number; persisted: boolean } | { ok: false; error: string } => {
      const parsed = parsePersonalBackup(rawJson);
      if (!parsed.ok) return parsed;
      const next = mode === "merge" ? mergePersonalData(dataRef.current, parsed.data) : parsed.data;
      const persisted = commit(next);
      return { ok: true, itemCount: countPersonalItems(dataRef.current), persisted };
    },
    [commit],
  );

  const exportBackup = useCallback((): string => serializePersonalBackup(dataRef.current), []);

  const clearAll = useCallback((): boolean => {
    const cleared = cloneEmpty();
    dataRef.current = cleared;
    setData(cleared);
    setLastSavedAt(null);
    const res = clearPersonalStorage();
    if (res.ok) {
      savedRef.current = cleared;
      pendingRef.current = false;
    } else {
      pendingRef.current = true;
    }
    setPersistenceError(res.ok ? null : res.error);
    return res.ok;
  }, []);

  const status: PersistenceStatus = !ready ? "loading" : persistenceError ? "error" : "saved";

  return {
    data,
    update,
    ready,
    status,
    persistenceError,
    lastSavedAt,
    saveNow,
    addItem,
    updateItem,
    removeItem,
    exportBackup,
    importBackup,
    clearAll,
  };
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
