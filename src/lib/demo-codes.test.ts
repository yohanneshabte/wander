import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { codeFromEnv } from "./demo-codes.ts";

describe("codeFromEnv", () => {
  it("uses the env value, lowercased and trimmed", () => {
    assert.equal(codeFromEnv("X", "demo", { X: "  Secret " }), "secret");
  });

  it("falls back to the demo code outside production", () => {
    assert.equal(codeFromEnv("X", "Demo", {}), "demo");
    assert.equal(codeFromEnv("X", "demo", { NODE_ENV: "development" }), "demo");
  });

  it("fails closed in production when unset or blank", () => {
    assert.equal(codeFromEnv("X", "demo", { NODE_ENV: "production" }), null);
    assert.equal(codeFromEnv("X", "demo", { NODE_ENV: "production", X: " " }), null);
  });
});
