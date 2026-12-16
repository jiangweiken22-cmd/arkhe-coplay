async page => {
  const base = "http://localhost:3100";
  const errors = [];
  const warnings = [];
  const failedResponses = [];
  const failedRequests = [];
  const loadedChunks = new Set();
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => failedRequests.push(`${request.failure()?.errorText} ${request.url()}`));
  page.on("response", response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
    const match = response.url().match(/\/assets\/([^/]+\.js)$/);
    if (match) loadedChunks.add(match[1]);
  });
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(30000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /玩点新的。\s*做点真的。/ }).waitFor();
  await page.getByRole("heading", { name: "2048", exact: true }).first().waitFor();
  const controlled = await page.evaluate(async () => {
    const timeout = new Promise(resolve => setTimeout(() => resolve(false), 15000));
    const readiness = (async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
      }
      return Boolean(navigator.serviceWorker.controller);
    })();
    return Promise.race([readiness, timeout]);
  });
  assert(controlled, "V5 production Service Worker did not control the cold client");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v5-production-cold-home.png", fullPage: true });

  await page.goto(`${base}/discover`, { waitUntil: "domcontentloaded" });
  await page.getByText("8 款可玩作品", { exact: true }).waitFor();
  assert(await page.getByText("开源精选", { exact: true }).count() === 4, "production discovery does not show four open-source badges");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v5-production-cold-discover.png", fullPage: true });

  await page.goto(`${base}/series`, { waitUntil: "domcontentloaded" });
  const openSeries = page.locator("section").filter({ has: page.getByRole("heading", { name: "GitHub 开源游戏馆", exact: true }) });
  await openSeries.waitFor();
  assert(await openSeries.locator('a[href^="/game/open-"]').count() === 4, "production open series does not contain four games");

  await page.goto(`${base}/game/open-2048`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "2048", exact: true }).first().waitFor();
  const source = page.locator('section[aria-label="开源原作与许可证"]');
  await source.waitFor();
  const sourceText = await source.innerText();
  assert(sourceText.includes("Gabriele Cirulli") && sourceText.includes("MIT"), "production attribution or license missing");
  assert(sourceText.includes("478b6ec346e3787f589e4af751378d06ded4cbbc"), "production fixed commit missing");
  assert(sourceText.includes("负责发行策展与运行适配，不是原作作者"), "curator is misrepresented as original author");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v5-production-cold-open-detail.png", fullPage: true });

  await page.goto(`${base}/opc`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll(".opc-card").length === 4);
  for (const prefix of ["Discover-", "Series-", "GameDetail-", "OpcDiscover-"]) {
    assert([...loadedChunks].some(name => name.startsWith(prefix)), `${prefix} lazy chunk was not loaded`);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}/discover`, { waitUntil: "domcontentloaded" });
  await page.getByText("8 款可玩作品", { exact: true }).waitFor();
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert(widths.document <= widths.viewport && widths.body <= widths.viewport, `cold mobile overflow ${JSON.stringify(widths)}`);
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v5-production-cold-mobile.png", fullPage: true });
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  // This Chromium build can emit a GPU-capability warning before app code runs.
  // Keep it in evidence, but continue to reject every application warning.
  const applicationWarnings = warnings.filter(text => text !== "Failed to create WebGPU Context Provider");
  assert(applicationWarnings.length === 0, `application warnings: ${applicationWarnings.join(" | ")}`);
  assert(failedResponses.length === 0, `failed responses: ${failedResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return {
    home: true,
    eightGames: true,
    openSeriesGames: 4,
    openAttribution: true,
    opcProjects: 4,
    lazyChunks: [...loadedChunks].filter(name => /^(Discover|Series|GameDetail|OpcDiscover)-/.test(name)),
    controlled,
    mobileWidths: widths,
    errors,
    warnings,
    applicationWarnings,
    failedResponses,
    failedRequests,
    allPassed: true,
  };
}
