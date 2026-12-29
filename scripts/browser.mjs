import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const chromiumOptions = process.env.BROWSER_PATH
  ? { executablePath: process.env.BROWSER_PATH }
  : { channel: process.platform === "win32" ? "msedge" : "chrome" };
const browser = await chromium.launch({ ...chromiumOptions, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, locale: "en-US" });
  page.setDefaultTimeout(8500);
  let privateOrigin = "";
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:\/\//, (r) => {
    if (privateOrigin && new URL(r.request().url()).origin === privateOrigin) return r.continue();
    requests.push(r.request().url());
    return r.abort();
  });
  const url = pathToFileURL(resolve("docs/index.html")).href;
  await page.addInitScript({ path: require.resolve("axe-core/axe.min.js") });
  await page.goto(url);
  const shot = async (suffix) => {
    if (process.env.SCREENSHOT_DIR)
      await page.screenshot({
        path: resolve(process.env.SCREENSHOT_DIR, "recallmint-" + suffix + ".png"),
        fullPage: false,
        animations: "disabled",
      });
  };
  const checkA11y = async () => {
    const failures = await page.evaluate(async () => {
      const { violations } = await window.axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
      });
      return violations.map((v) => [
        v.id,
        v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary.slice(0, 200)]),
      ]);
    });
    assert.deepEqual(failures, []);
  };
  const btn = (name) => page.getByRole("button", { name, exact: true });
  async function download(control) {
    const result = page.waitForEvent("download");
    await control.click();
    const file = await result;
    return { text: await readFile(await file.path(), "utf8"), name: file.suggestedFilename() };
  }
  await page.locator("h1").first().waitFor();
  await shot("desktop");
  await checkA11y();

  await btn("Start review").click();
  await btn("Certain").click();
  await page.getByLabel("Your answer").fill("Probabilities");
  await btn("Reveal answer").click();
  await page.getByText("Reference answer", { exact: true }).waitFor();
  await shot("review");
  await checkA11y();
  await page.getByText("View prompt & import a response").click();
  await page.getByLabel("Model JSON").fill(
    JSON.stringify({
      insight: "You recalled probabilities instead of intermediate vectors.",
      followup: "Why do those vectors help?",
      quote: "keys and values",
    }),
  );
  await btn("Check response").click();
  await page.getByText("Why do those vectors help?").waitFor();
  await page.getByRole("button", { name: /^Missed/ }).click();
  await page.getByText("Do two retrieved passages guarantee a correct answer?").waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await btn("Exit session").click();
  await page.reload();
  await btn("Progress").click();
  await page.getByText("What does the KV cache actually store?", { exact: false }).first().click();
  await page.getByText("Probabilities", { exact: true }).waitFor();
  await checkA11y();
  await btn("Topic map").click();
  await checkA11y();
  await btn("Library").click();
  await checkA11y();
  const backup = await download(btn("Full backup"));
  assert.ok(JSON.parse(backup.text).decks[0].history.some((r) => r.answer === "Probabilities"));
  assert.equal(JSON.parse((await download(btn("Portable deck"))).text).history.length, 0);
  assert.match((await download(btn("Anki TSV"))).text, /^#separator:tab/);
  await page.getByLabel("Title", { exact: true }).fill("Practice book");
  await btn("Create deck").click();
  await btn("Use sample").click();
  await btn("Draft locally").click();
  await btn("Add selected (3)").waitFor();
  await checkA11y();
  await btn("Add selected (3)").click();
  await page.getByRole("heading", { name: "Cards · 3" }).waitFor();
  await page.getByText(/Revise sources/).click();
  await page.getByLabel("Updated text").fill("Updated.");
  await btn("Save revision").click();
  await btn("Today").click();
  await btn("Repair quote").click();
  await page.getByLabel("Exact quote").fill("Updated.");
  await btn("Save card").click();
  await btn("Today").click();
  await page.getByRole("button", { name: /Mock exam/ }).click();
  await page.getByLabel("Your answer").fill("The window");
  await btn("Guess").click();
  await btn("Finish & grade").click();
  await page.getByRole("button", { name: /^Correct/ }).click();
  await btn("Back to today").click();
  await btn("Library").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup.text),
  });
  await btn("Start review").waitFor();
  await btn("中文").click();
  await btn("开始复习").waitFor();
  await checkA11y();
  await shot("zh");

  for (const width of [1280, 1024, 810, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const dimensions = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    assert.ok(dimensions[0] <= dimensions[1], "Horizontal overflow at " + width + " px");
    if (width === 390 || width === 1024) await shot(width);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    "Browser workflows, offline operation, responsive widths and automated accessibility checks passed.",
  );
} finally {
  await browser.close();
}
