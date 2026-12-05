// Browser smoke test (Playwright library + node:test). Run: BASE_URL=... npm run test:e2e
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8080";
let browser;
let ctx;

before(async () => {
  browser = await chromium.launch();
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
});
after(async () => {
  await browser?.close();
});

async function open(path) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60_000 });
  return { page, errors };
}

describe("health notice", () => {
  for (const path of ["/guide", "/me", "/search", "/service/watercourse-rooms-1"]) {
    it(`${path} shows the notice and has no page errors`, async () => {
      const { page, errors } = await open(path);
      assert.ok((await page.getByText("Health notice", { exact: true }).count()) >= 1);
      assert.deepEqual(errors, []);
      await page.close();
    });
  }
});

describe("pages", () => {
  it("unknown service shows the not-found state", async () => {
    const { page } = await open("/service/nope");
    assert.ok(await page.getByText("Not in the catalog").isVisible());
    await page.close();
  });

  it("/me logs a session and keeps it on this device", async () => {
    const { page } = await open("/me");
    await page.getByRole("button", { name: "Log session" }).click();
    const stored = await page.evaluate(() => localStorage.getItem("wander-personal-v1"));
    assert.match(stored ?? "", /"sessions":\[\{/);
    await page.close();
  });

  it("/me and /guide carry no outcome or dose wording", async () => {
    for (const path of ["/me", "/guide"]) {
      const { page } = await open(path);
      const text = await page.locator("body").innerText();
      assert.doesNotMatch(text, /detox|\bheal(s|ing|ed)?\b|\bcure[sd]?\b|°F|HSA-eligible/i);
      await page.close();
    }
  });
});
