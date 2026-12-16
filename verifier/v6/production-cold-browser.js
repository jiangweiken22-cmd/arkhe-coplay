async page => {
  const base = "http://localhost:3100";
  const errors = [];
  const warnings = [];
  const failedResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const loadedChunks = new Set();
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => {
    const entry = `${request.failure()?.errorText} ${new URL(request.url()).pathname}`;
    if (request.failure()?.errorText === "net::ERR_ABORTED") abortedRequests.push(entry); else failedRequests.push(entry);
  });
  page.on("response", response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${new URL(response.url()).pathname}`);
    const match = response.url().match(/\/assets\/([^/]+\.js)$/);
    if (match) loadedChunks.add(match[1]);
  });
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(30000);
  const catalogResponse = await page.request.get(`${base}/api/trpc/catalog.list?input=${encodeURIComponent(JSON.stringify({ json: { sort: "new" } }))}`);
  const catalog = (await catalogResponse.json())?.result?.data?.json ?? [];
  assert(catalog.length === 11, "cold catalog does not contain eleven works");
  const sessionIds = Object.fromEntries(catalog.map(game => [game.id, `v6cold${Date.now().toString(36)}${game.slug.replaceAll("-", "")}`]));
  await page.addInitScript(({ sessionIds }) => {
    if (window !== window.top) return;
    for (const [gameId, sessionId] of Object.entries(sessionIds)) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { sessionIds });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.locator("[data-feed-slide].is-active").waitFor();
  assert(await page.locator("[data-feed-slide]").count() === 11, "cold home does not mount eleven discovery slides");
  const controlled = await page.evaluate(async () => {
    const timeout = new Promise(resolve => setTimeout(() => resolve(false), 15000));
    const readiness = (async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
      return Boolean(navigator.serviceWorker.controller);
    })();
    return Promise.race([readiness, timeout]);
  });
  assert(controlled, "V6 production Service Worker did not control the cold client");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-production-cold-home.png" });

  await page.goto(`${base}/discover`, { waitUntil: "domcontentloaded" });
  await page.getByText("11 款可体验作品", { exact: true }).waitFor();
  assert(await page.getByText("开源精选", { exact: true }).count() === 4, "discovery does not show four open-source badges");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-production-cold-discover.png", fullPage: true });
  await page.goto(`${base}/discover?kind=application`, { waitUntil: "domcontentloaded" });
  await page.getByText("3 款可体验作品", { exact: true }).waitFor();
  assert(await page.locator('a[href^="/game/"]').count() === 3, "application filter does not show exactly three project cards");

  await page.goto(`${base}/series`, { waitUntil: "domcontentloaded" });
  const openSeries = page.locator("section").filter({ has: page.getByRole("heading", { name: "GitHub 开源游戏馆", exact: true }) });
  await openSeries.waitFor();
  assert(await openSeries.locator('a[href^="/game/open-"]').count() === 4, "open series does not contain four games");

  await page.goto(`${base}/game/open-2048`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "2048", exact: true }).first().waitFor();
  const source = page.locator('section[aria-label="开源原作与许可证"]');
  await source.waitFor();
  const sourceText = await source.innerText();
  assert(sourceText.includes("Gabriele Cirulli") && sourceText.includes("MIT"), "attribution or license missing");
  assert(sourceText.includes("478b6ec346e3787f589e4af751378d06ded4cbbc"), "fixed upstream commit missing");
  assert(sourceText.includes("负责发行策展与运行适配，不是原作作者"), "curator is misrepresented as original author");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-production-cold-open-detail.png", fullPage: true });

  await page.goto(`${base}/opc`, { waitUntil: "domcontentloaded" });
  await page.getByText("404 / LOST IN PLAY", { exact: true }).waitFor();
  assert(!(await page.locator("body").innerText()).includes("赚钱 OPC"), "retired route rendered retired content");
  for (const prefix of ["Discover-", "Series-", "GameDetail-"]) assert([...loadedChunks].some(name => name.startsWith(prefix)), `${prefix} lazy chunk was not loaded`);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}/discover`, { waitUntil: "domcontentloaded" });
  await page.getByText("11 款可体验作品", { exact: true }).waitFor();
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert(widths.document <= widths.viewport && widths.body <= widths.viewport, `cold mobile overflow ${JSON.stringify(widths)}`);
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-production-cold-mobile.png", fullPage: true });
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  const applicationWarnings = warnings.filter(text => text !== "Failed to create WebGPU Context Provider");
  assert(applicationWarnings.length === 0, `application warnings: ${applicationWarnings.join(" | ")}`);
  assert(failedResponses.length === 0, `failed responses: ${failedResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return { homeSlides: 11, discoverWorks: 11, applicationCards: 3, openSeriesGames: 4, openAttribution: true, retiredRoute: true, lazyChunks: [...loadedChunks].filter(name => /^(Discover|Series|GameDetail)-/.test(name)), controlled, mobileWidths: widths, errors, applicationWarnings, failedResponses, failedRequests, intentionalAborts: abortedRequests, allPassed: true };
}
