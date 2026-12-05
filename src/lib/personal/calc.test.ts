import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildIcs,
  costPerVisit,
  creditsLeft,
  GearCsvParseError,
  heatReminders,
  hsaYearTotal,
  monthGrid,
  needsRestDay,
  parseGearCsv,
  visitsByMonth,
} from "./calc.ts";

const DEFAULT_VENUE = "Venue A";
const OTHER_VENUE = "Venue B";
const UNMATCHED_VENUE = "Venue C";
const DEFAULT_TEMP_F = 125;
const DEFAULT_MINUTES = 15;

function session(date: string, venue = DEFAULT_VENUE) {
  return {
    id: `${date}-${venue}`,
    date,
    venue,
    tempF: DEFAULT_TEMP_F,
    minutes: DEFAULT_MINUTES,
    coolDown: true,
  };
}

describe("visitsByMonth", () => {
  it("groups matching visits newest month first", () => {
    assert.deepEqual(
      visitsByMonth(
        [
          session("2026-11-01"),
          session("2026-11-03"),
          session("2026-10-30"),
          session("2026-11-02", OTHER_VENUE),
        ],
        " venue a ",
      ),
      [
        ["2026-11", 2],
        ["2026-10", 1],
      ],
    );
  });

  it("returns no visits when the venue does not match", () => {
    assert.deepEqual(visitsByMonth([session("2026-11-01")], UNMATCHED_VENUE), []);
  });
});

describe("costPerVisit", () => {
  it("calculates a rounded cost and returns null without visits", () => {
    assert.equal(costPerVisit(100, 3), 33.33);
    assert.equal(costPerVisit(100, 0), null);
    assert.equal(costPerVisit(0, 3), null);
  });
});

describe("creditsLeft", () => {
  it("subtracts usage without going below zero", () => {
    assert.equal(creditsLeft(4, [{ id: "a", date: "2026-11-01" }]), 3);
    assert.equal(
      creditsLeft(1, [
        { id: "a", date: "2026-11-01" },
        { id: "b", date: "2026-11-02" },
      ]),
      0,
    );
  });
});

describe("hsaYearTotal", () => {
  it("totals valid spending for the requested year", () => {
    assert.equal(
      hsaYearTotal(
        [
          { id: "a", date: "2026-01-02", amount: 40, category: "x" },
          { id: "b", date: "2025-12-31", amount: 99, category: "x" },
          { id: "c", date: "2026-06-01", amount: Number.NaN, category: "x" },
        ],
        2026,
      ),
      40,
    );
  });
});

describe("heatReminders", () => {
  it("returns reminders only for exceeded limits", () => {
    assert.deepEqual(heatReminders({ tempF: 125, minutes: 15, coolDown: true }), []);
    assert.deepEqual(heatReminders({ tempF: 125, minutes: 25, coolDown: false }), [
      "That's over the 20-minute cap — next time, try a shorter round.",
      "Remember a cool-down after heat.",
    ]);
  });
});

describe("needsRestDay", () => {
  it("flags back-to-back heat days but not gaps or fewer than two days", () => {
    assert.equal(needsRestDay([session("2026-11-03"), session("2026-11-04")]), true);
    assert.equal(needsRestDay([session("2026-11-01"), session("2026-11-04")]), false);
    assert.equal(needsRestDay([session("2026-11-01")]), false);
    assert.equal(needsRestDay([]), false);
  });
});

describe("parseGearCsv", () => {
  it("parses quoted names, prices, and dates", () => {
    assert.deepEqual(
      parseGearCsv('Order Date,Title,Item Total\n2026-03-02,"Back pad, infrared",$89.99\n'),
      [
        {
          name: "Back pad, infrared",
          date: "2026-03-02",
          price: 89.99,
          source: "CSV",
        },
      ],
    );
  });

  it("returns no rows without a valid header and data row", () => {
    assert.deepEqual(parseGearCsv("nope"), []);
    assert.deepEqual(parseGearCsv("Order Date,Title\n"), []);
  });

  it("supports BOMs, escaped quotes, multiline fields, and blank lines", () => {
    assert.deepEqual(
      parseGearCsv(
        '\uFEFFOrder Date,Title,Item Total\r\n\r\n2026-03-02,"Pad ""Pro"",\r\nlarge","$1,234.50"\r\n',
      ),
      [{ name: 'Pad "Pro",\r\nlarge', date: "2026-03-02", price: 1234.5, source: "CSV" }],
    );
  });

  it("prefers exact order dates and item prices over earlier competing columns", () => {
    assert.deepEqual(
      parseGearCsv(
        "Shipment Date,Item Subtotal,Order Total,Order Date,Title,Item Total,Unit Price\n" +
          "2026-03-05,12,100,2026-03-02,Pad,20,10",
      ),
      [{ name: "Pad", date: "2026-03-02", price: 20, source: "CSV" }],
    );
    assert.deepEqual(parseGearCsv("Order Total,Unit Price,Title\n100,10,Pad"), [
      { name: "Pad", date: "", price: 10, source: "CSV" },
    ]);
  });

  it("falls back to prioritized substring matches when exact headers are absent", () => {
    assert.deepEqual(
      parseGearCsv(
        "Shipment Date,Purchase Order Date,Order Total USD,Item Total USD,Title\n" +
          "2026-03-05,2026-03-02,100,20,Pad",
      ),
      [{ name: "Pad", date: "2026-03-02", price: 20, source: "CSV" }],
    );
  });

  it("rejects malformed CSV rather than importing partial data", () => {
    assert.throws(() => parseGearCsv('Title\nValid\n"Unclosed'), GearCsvParseError);
  });
});

describe("buildIcs", () => {
  it("exports an event with escaped text and its location", () => {
    const calendar = buildIcs([
      {
        id: "event",
        date: "2026-11-05",
        time: "09:30",
        title: "Soak, then contrast",
        venue: DEFAULT_VENUE,
      },
    ]);

    assert.match(calendar, /DTSTART:20261105T093000\r\n/);
    assert.match(calendar, /SUMMARY:Soak\\, then contrast/);
    assert.match(calendar, /LOCATION:Venue A/);
  });
});

describe("monthGrid", () => {
  it("returns a Sunday-first grid padded to a full week", () => {
    const grid = monthGrid(2026, 11);

    assert.deepEqual(grid.slice(0, 2), ["", ""]);
    assert.equal(grid[2], "2026-12-01");
    assert.equal(grid.at(-3), "2026-12-31");
    assert.equal(grid.length % 7, 0);
  });
});
