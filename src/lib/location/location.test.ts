import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  describeState,
  requestDeviceLocation,
  roundCoord,
  stateFromError,
  toOrigin,
  type GeolocationLike,
} from "./geolocation.ts";
import { formatDistance, rankByDistance, resolveOrigin } from "./rank.ts";
import { ANCHORS } from "../directory/geo.ts";

// Clearly fake coordinates on a made-up grid; no real places.
const ORIGIN = { lat: 10, lng: 20 };
const NEAR = { id: "near", lat: 10.1, lng: 20.1 };
const FAR = { id: "far", lat: 40, lng: 60 };
const MID = { id: "mid", lat: 11, lng: 21 };

function fakeGeo(result: "ok" | number | "throw"): GeolocationLike & { calls: number } {
  return {
    calls: 0,
    getCurrentPosition(success, error) {
      this.calls += 1;
      if (result === "throw") throw new Error("boom");
      if (result === "ok") success({ coords: { latitude: 12.3456, longitude: -45.6789 } });
      else error({ code: result });
    },
  };
}

describe("coordinate helpers", () => {
  it("rounds to two decimals", () => {
    assert.equal(roundCoord(12.3456), 12.35);
    assert.equal(roundCoord(-45.6789), -45.68);
  });

  it("rejects values that are not real coordinates", () => {
    assert.equal(toOrigin(Number.NaN, 0), null);
    assert.equal(toOrigin(0, Number.POSITIVE_INFINITY), null);
    assert.equal(toOrigin(91, 0), null);
    assert.equal(toOrigin(0, -181), null);
    assert.deepEqual(toOrigin(1.234, 2.345), { lat: 1.23, lng: 2.35 });
  });
});

describe("requestDeviceLocation", () => {
  it("returns a rounded origin when the user allows it", async () => {
    const geo = fakeGeo("ok");
    const state = await requestDeviceLocation(geo);
    assert.deepEqual(state, { status: "granted", origin: { lat: 12.35, lng: -45.68 } });
    assert.equal(geo.calls, 1);
  });

  it("maps permission denied, unavailable and timeout", async () => {
    assert.deepEqual(await requestDeviceLocation(fakeGeo(1)), { status: "denied" });
    assert.deepEqual(await requestDeviceLocation(fakeGeo(2)), { status: "unavailable" });
    assert.deepEqual(await requestDeviceLocation(fakeGeo(3)), { status: "timeout" });
    assert.deepEqual(stateFromError(99), { status: "unavailable" });
  });

  it("never rejects: missing API or a throwing API is 'unavailable'", async () => {
    assert.deepEqual(await requestDeviceLocation(undefined), { status: "unavailable" });
    assert.deepEqual(await requestDeviceLocation(null), { status: "unavailable" });
    assert.deepEqual(await requestDeviceLocation(fakeGeo("throw")), { status: "unavailable" });
  });

  it("asks for coarse, non-stale, time-limited location", async () => {
    let seen: Record<string, unknown> | undefined;
    await requestDeviceLocation(
      {
        getCurrentPosition(_s, e, o) {
          seen = o as Record<string, unknown>;
          e({ code: 1 });
        },
      },
      { timeoutMs: 5000 },
    );
    assert.equal(seen?.enableHighAccuracy, false);
    assert.equal(seen?.timeout, 5000);
    assert.equal(typeof seen?.maximumAge, "number");
  });
});

describe("resolveOrigin", () => {
  it("has no built-in default origin", () => {
    assert.equal(resolveOrigin({ status: "idle" }, null), null);
    assert.equal(resolveOrigin({ status: "denied" }, null), null);
    assert.equal(resolveOrigin({ status: "requesting" }, null), null);
  });

  it("uses the device position when granted, even if an area was picked earlier", () => {
    const state = { status: "granted", origin: ORIGIN } as const;
    assert.deepEqual(resolveOrigin(state, "paloAlto"), ORIGIN);
  });

  it("falls back to a manually chosen area when location is denied", () => {
    const key = Object.keys(ANCHORS)[0] as keyof typeof ANCHORS;
    const got = resolveOrigin({ status: "denied" }, key);
    assert.deepEqual(got, { lat: ANCHORS[key].lat, lng: ANCHORS[key].lng });
  });
});

describe("rankByDistance", () => {
  it("keeps rows in range, nearest first", () => {
    const rows = rankByDistance([FAR, MID, NEAR], ORIGIN, 200);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["near", "mid"],
    );
    assert.ok(rows[0].dist! < rows[1].dist!);
  });

  it("with no origin lists everything in input order, without distances", () => {
    const rows = rankByDistance([FAR, MID, NEAR], null, 100);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["far", "mid", "near"],
    );
    assert.ok(rows.every((r) => r.dist === null));
  });

  it("can skip the radius filter", () => {
    const rows = rankByDistance([FAR, NEAR], ORIGIN, Infinity);
    assert.deepEqual(
      rows.map((r) => r.id),
      ["near", "far"],
    );
  });

  it("formats distance or nothing", () => {
    assert.equal(formatDistance(null), null);
    assert.equal(formatDistance(3.14159), "3.1 mi");
  });
});

describe("describeState", () => {
  it("is silent when idle and kind when denied", () => {
    assert.equal(describeState({ status: "idle" }), null);
    assert.match(describeState({ status: "denied" }) ?? "", /pick an area/i);
    assert.match(describeState({ status: "timeout" }) ?? "", /try again/i);
  });
});
