async page => {
  const base = "http://localhost:3100";
  const errors = [];
  const warnings = [];
  const failedResponses = [];
  const loadedChunks = new Set();
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "warning") warnings.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
    const match = response.url().match(/\/assets\/([^/]+\.js)$/);
    if (match) loadedChunks.add(match[1]);
  });
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(30000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /玩点新的。\s*做点真的。/ }).waitFor();
  await page.getByRole("heading", { name: /一个人，\s*也能闭环。/ }).waitFor();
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
  assert(controlled, "V4 production Service Worker did not control the cold client");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v4-production-cold-home.png", fullPage: true });

  await page.goto(`${base}/opc`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /一个人，\s*也能闭环。/ }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".opc-card").length === 4);
  assert(await page.locator(".opc-card").count() === 4, "cold production does not contain exactly four OPC cards");
  assert(!(await page.locator("body").innerText()).includes("V4UI"), "temporary V4 content leaked into the clean public list");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v4-production-cold-opc.png", fullPage: true });
  await page.goto(`${base}/opc/local-content-studio`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "本地商家内容共创室", exact: true }).waitFor();
  await page.locator("#calculator").waitFor();
  assert((await page.locator("body").innerText()).includes("平台不代收项目款项"), "OPC production disclosure missing");

  const detailResponse = await page.request.get(`${base}/api/trpc/catalog.detail?input=${encodeURIComponent(JSON.stringify({ json: { slug: "client-sorter" } }))}`);
  const detailBody = await detailResponse.json();
  const gameId = detailBody?.result?.data?.json?.game?.id;
  assert(detailResponse.status() === 200 && Number.isInteger(gameId), "could not resolve the public game id");
  await page.goto(`${base}/community/game/${gameId}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /围绕《.+》，把问题说透。/ }).waitFor();
  await page.getByText(/个公开话题/).waitFor();
  assert([...loadedChunks].some(name => name.startsWith("Community-")), "Community lazy chunk was not loaded");
  assert([...loadedChunks].some(name => name.startsWith("OpcDiscover-")), "OPC discovery lazy chunk was not loaded");
  assert([...loadedChunks].some(name => name.startsWith("OpcDetail-")), "OPC detail lazy chunk was not loaded");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v4-production-public-community.png", fullPage: true });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}/opc`, { waitUntil: "domcontentloaded" });
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert(widths.document <= widths.viewport && widths.body <= widths.viewport, `cold mobile overflow ${JSON.stringify(widths)}`);
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v4-production-cold-mobile.png", fullPage: true });
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(warnings.length === 0, `browser warnings: ${warnings.join(" | ")}`);
  assert(failedResponses.length === 0, `failed responses: ${failedResponses.join(" | ")}`);
  return {
    home: true,
    opcProjects: 4,
    opcDetail: true,
    publicCommunity: true,
    lazyChunks: [...loadedChunks].filter(name => /^(Community|OpcDiscover|OpcDetail)-/.test(name)),
    controlled,
    mobileWidths: widths,
    errors,
    warnings,
    failedResponses,
    allPassed: true,
  };
}
