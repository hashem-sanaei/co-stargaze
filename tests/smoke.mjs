import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";
const server = await createServer({ server: { port: 0, host: "127.0.0.1" } });
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route("https://celestrak.org/**", (r) => r.abort());
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator(".loading").waitFor({ state: "hidden" });
  assert.equal(await page.locator("nav svg").count(), 5);
  for (const name of ["Moon", "ISS"]) {
    await page.getByLabel("Search sky").tap();
    await page.locator(".field input").fill(name);
    await page.locator(".results button").first().tap();
    await page
      .locator(".inspection h2")
      .getByText(name, { exact: true })
      .or(page.locator(".inspection h2").filter({ hasText: name }))
      .first()
      .waitFor();
    await page.locator(".marker:not(.partner) .reticle").waitFor();
    if (name === "ISS")
      assert.match(
        await page.locator(".inspection").innerText(),
        /Estimated orbit[\s\S]*km\/s/,
      );
    await page.getByLabel("Close inspection").tap();
  }
  await page.getByText("Night Vision").tap();
  assert.equal(await page.locator("main.red").count(), 1);
  await page.getByText("Invite", { exact: false }).first().tap();
  await page.getByText("Create Room").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Mobile sky, Moon, offline ISS, red mode and invite dialog passed.",
  );
} finally {
  await browser?.close();
  await server.close();
}
