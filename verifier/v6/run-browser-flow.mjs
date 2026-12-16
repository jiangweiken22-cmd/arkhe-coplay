import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const flowPath = process.argv[2];
if (!flowPath) throw new Error("usage: node run-browser-flow.mjs <flow.js>");
const absolute = path.resolve(flowPath);
let source = readFileSync(absolute, "utf8");
if (!source.startsWith("async page =>")) throw new Error(`flow must start with an async page function: ${flowPath}`);
source = source.replace(/^async page =>/, "export default async page =>")
  .replaceAll("__ARKHE_V6_SLUG__", process.env.ARKHE_V6_SLUG ?? "")
  .replaceAll("__ARKHE_V6_BASE__", process.env.ARKHE_V6_BASE ?? "http://localhost:3100");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const { default: flow } = await import(moduleUrl);
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
let exitCode = 1;
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: process.env.ARKHE_V6_BLOCK_SW === "1" ? "block" : "allow" });
  page = await context.newPage();
  const result = await flow(page);
  if (!result || result.allPassed !== true) throw new Error(`flow returned no passing evidence: ${JSON.stringify(result)}`);
  console.log(JSON.stringify({ flow: path.basename(flowPath), slug: process.env.ARKHE_V6_SLUG || null, result }, null, 2));
  exitCode = 0;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (page && !page.isClosed()) {
    const diagnostics = await page.evaluate(() => ({
      url: location.href,
      active: document.querySelector("[data-feed-slide].is-active")?.getAttribute("data-project"),
      buttons: [...document.querySelectorAll("[data-feed-slide].is-active button")].map(button => ({ text: button.textContent?.trim(), disabled: button.disabled, testid: button.getAttribute("data-testid") })),
      iframes: document.querySelectorAll("iframe").length,
      feed: document.querySelector(".discovery-feed") ? { top: document.querySelector(".discovery-feed").scrollTop, height: document.querySelector(".discovery-feed").clientHeight } : null,
    })).catch(() => null);
    console.error(JSON.stringify({ diagnostics }, null, 2));
    await page.screenshot({ path: `/mnt/agents/output/app/verifier/runs/v6-${path.basename(flowPath, ".js")}-failure.png`, fullPage: false }).catch(() => undefined);
  }
} finally {
  await browser.close();
}
process.exit(exitCode);
