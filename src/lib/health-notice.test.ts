import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HEALTH_NOTICE } from "./health-notice.ts";
import { HOUSES } from "./platform/catalog.ts";
import { KIND_LABEL, PROSPECTS } from "./directory/prospects.ts";
import { VISUAL_TAGS } from "./market/tags.ts";
import { ROOMS } from "./spa/rooms.ts";

// Wording that reads as a health claim. See docs/HEALTH.md before changing this list.
const CLAIM_WORDS =
  /\b(therap\w*|therapeutic|detox\w*|heal(s|ing|th benefit\w*)?|cure[sd]?|treat(s|ed|ment)?|clinically|proven|evidence|benefit\w*|boost\w*|relie[fv]\w*|lymphatic|cellular|circulat\w*|purif\w*|longevity|peptide\w*|protocol|inflamm\w*|immun\w*|hsa|fsa|fda|anti-?aging)\b/i;

// Vendor product or business names kept as the vendor writes them.
const VENDOR_NAMES = [
  /halotherapy/gi,
  /pressotherapy/gi,
  /aromatherapy/gi,
  /pemf therapy/gi,
  /^Refine Anti-Aging$/i,
];

const SKIP_KEYS = new Set([
  "id",
  "siteId",
  "slug",
  "key",
  "categoryKey",
  "source",
  "website",
  "phone",
  "address",
  "tags",
  "kinds",
  "match",
  "amenities",
]);

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) if (!SKIP_KEYS.has(k)) strings(v, out);
  }
  return out;
}

function claims(value: unknown) {
  return strings(value).filter((s) => {
    let text = s;
    for (const v of VENDOR_NAMES) text = text.replace(v, "");
    return CLAIM_WORDS.test(text);
  });
}

describe("health notice", () => {
  const text = [HEALTH_NOTICE.summary, HEALTH_NOTICE.short, ...HEALTH_NOTICE.points].join(" ");

  it("warns about unverified claims and points to the provider and a professional", () => {
    assert.match(text, /unverified/i);
    assert.match(text, /provider/i);
    assert.match(text, /professional/i);
    assert.match(text, /emergency/i);
    assert.match(text, /no medical advice/i);
  });

  it("states no numbers, so it cannot carry a dose, temperature, or duration", () => {
    assert.doesNotMatch(text, /\d/);
  });
});

describe("hosted copy stays claim-free", () => {
  it("house catalogs", () => {
    assert.deepEqual(claims(HOUSES), []);
  });

  it("room descriptions", () => {
    assert.deepEqual(claims(ROOMS), []);
  });

  it("directory prospects and kind labels", () => {
    assert.deepEqual(claims(PROSPECTS), []);
    assert.deepEqual(claims(KIND_LABEL), []);
  });

  it("search chips are kinds of place, not outcomes", () => {
    assert.deepEqual(claims(VISUAL_TAGS), []);
    const keys = VISUAL_TAGS.map((t) => t.key) as string[];
    for (const outcome of ["sleep", "pain", "focus"]) assert.ok(!keys.includes(outcome));
  });
});
