async page => {
  const base = "http://localhost:3100";
  const run = `v6discovery${Date.now().toString(36)}`;
  const errors = [];
  const warnings = [];
  const badResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const trackingEvents = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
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
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
    const url = new URL(response.url());
    const marker = "/api/trpc/";
    if (!url.pathname.includes(marker)) return;
    const procedures = url.pathname.slice(url.pathname.indexOf(marker) + marker.length).split(",");
    let payload = {};
    try { payload = JSON.parse(response.request().postData() || "{}"); } catch { /* query */ }
    procedures.forEach((procedure, index) => {
      if (procedure !== "tracking.event") return;
      const input = procedures.length === 1 ? payload?.json ?? payload?.[0]?.json ?? payload?.["0"]?.json : payload?.[index]?.json ?? payload?.[String(index)]?.json;
      trackingEvents.push({ type: input?.type, sessionId: input?.sessionId, durationSeconds: input?.durationSeconds, status: response.status() });
    });
  });
  page.setDefaultTimeout(25000);
  let catalog = [];
  let catalogAttempts = 0;
  let catalogStatus = 0;
  while (catalogAttempts < 3 && catalog.length !== 11) {
    catalogAttempts++;
    try {
      const response = await page.request.get(`${base}/api/trpc/catalog.list?input=${encodeURIComponent(JSON.stringify({ json: { sort: "new" } }))}`);
      catalogStatus = response.status();
      catalog = (await response.json())?.result?.data?.json ?? [];
    } catch { catalog = []; }
    if (catalog.length !== 11 && catalogAttempts < 3) await page.waitForTimeout(300);
  }
  assert(catalogStatus === 200 && catalog.length === 11, `expected eleven works after ${catalogAttempts} attempts, received ${catalog.length} with status ${catalogStatus}`);
  const applications = catalog.filter(game => game.contentKind === "application");
  const games = catalog.filter(game => game.contentKind === "game");
  assert(applications.length === 3 && games.length === 8, "kind counts are not 3 applications and 8 games");
  const sessionIds = Object.fromEntries(catalog.map(game => [game.id, `${run}${game.slug.replaceAll("-", "")}`]));
  await page.addInitScript(({ sessionIds }) => {
    if (window !== window.top) return;
    for (const [gameId, sessionId] of Object.entries(sessionIds)) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  }, { sessionIds });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  const waitActive = async slug => {
    await page.locator(`[data-project="${slug}"].is-active`).waitFor();
    await page.waitForFunction(slug => {
      const slide = document.querySelector(`[data-project="${slug}"].is-active`);
      const feed = document.querySelector(".discovery-feed");
      return slide && feed && Math.abs(slide.getBoundingClientRect().top - feed.getBoundingClientRect().top) < 2;
    }, slug);
    await page.waitForTimeout(80);
  };
  const position = async () => page.locator("[data-testid=feed-position]").innerText();
  const smallIndex = applications.findIndex(game => game.slug === "small-steps");
  assert(smallIndex >= 0, "small-steps is absent from application feed");

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/?kind=application&project=small-steps`, { waitUntil: "domcontentloaded" });
  await waitActive("small-steps");
  assert((await position()).includes(String(smallIndex + 1).padStart(2, "0")) && (await position()).includes("03"), `deep-link position mismatch: ${await position()}`);
  assert(await page.locator("[data-feed-slide]").count() === 3, "application filter does not show three slides");
  const controlled = await page.evaluate(async () => {
    const timeout = new Promise(resolve => setTimeout(() => resolve(false), 15000));
    const readiness = (async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
      return Boolean(navigator.serviceWorker.controller);
    })();
    return Promise.race([readiness, timeout]);
  });
  assert(controlled, "production Service Worker did not control discovery client");
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-discovery-desktop.png" });

  await page.keyboard.press("ArrowDown"); await waitActive("breathing-space");
  await page.keyboard.press("ArrowUp"); await waitActive("small-steps");
  await page.keyboard.press("PageDown"); await waitActive("breathing-space");
  await page.keyboard.press("PageUp"); await waitActive("small-steps");
  await page.keyboard.press("End"); await waitActive("breathing-space");
  await page.keyboard.press("Home"); await waitActive("palette-lab");
  await page.getByRole("button", { name: "下一个项目" }).click(); await waitActive("small-steps");
  await page.getByRole("button", { name: "上一个项目" }).click(); await waitActive("palette-lab");
  await page.mouse.move(960, 480);
  await page.mouse.wheel(0, 720); await waitActive("small-steps");

  await page.locator('[data-kind="game"]').click();
  await page.waitForFunction(() => document.querySelectorAll("[data-feed-slide]").length === 8);
  await page.locator('[data-kind="application"]').click();
  await page.waitForFunction(() => document.querySelectorAll("[data-feed-slide]").length === 3);
  await page.locator('[data-kind="all"]').click();
  await page.waitForFunction(() => document.querySelectorAll("[data-feed-slide]").length === 11);
  await page.goto(`${base}/?kind=application&project=small-steps`, { waitUntil: "domcontentloaded" });
  await waitActive("small-steps");

  await page.locator('[data-project="small-steps"].is-active [aria-label^="分享"]').click();
  await page.waitForFunction(() => navigator.clipboard.readText().then(text => text.includes("project=small-steps") && text.includes("from=share")));
  const sharedUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert(new URL(sharedUrl).origin === new URL(base).origin, "share URL points to an unexpected origin");

  await page.locator('[data-project="small-steps"].is-active [data-testid="open-intro"]').click();
  const dialog = page.locator('[data-testid="project-intro"]');
  await dialog.waitFor();
  assert(await page.evaluate(() => Boolean(document.querySelector('[data-testid="project-intro"]')?.contains(document.activeElement))), "dialog did not receive focus");
  await dialog.getByText("任务与实现记录", { exact: false }).waitFor();
  assert((await dialog.innerText()).includes("本地规则") && (await dialog.innerText()).includes("任务与实现记录"), "project intro lacks real task description or devlog");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await waitActive("small-steps");
  await page.waitForTimeout(750);
  const reopenIntro = page.locator('[data-project="small-steps"].is-active [data-testid="open-intro"]');
  await reopenIntro.scrollIntoViewIfNeeded();
  await reopenIntro.click();
  await dialog.getByRole("button", { name: "在当前页打开应用" }).click();
  await page.locator('[data-project="small-steps"].is-active iframe').waitFor();
  assert(await page.locator("iframe").count() === 1, "more than one runtime iframe is mounted");
  const sandbox = await page.locator("iframe").getAttribute("sandbox");
  assert(sandbox === "allow-scripts allow-pointer-lock", `unexpected sandbox ${sandbox}`);
  await page.getByRole("button", { name: "下一个项目" }).click();
  await waitActive("breathing-space");
  await page.waitForFunction(() => document.querySelectorAll("iframe").length === 0);
  await page.getByRole("button", { name: "上一个项目" }).click();
  await waitActive("small-steps");
  assert(await page.locator("iframe").count() === 0, "inactive application resumed without an explicit launch");
  await page.locator('[data-project="small-steps"].is-active [data-testid="start-experience"]').click();
  await page.locator("iframe").waitFor();
  await page.locator('[data-project="small-steps"].is-active [aria-label="结束体验"]').click();
  await page.waitForFunction(() => document.querySelectorAll("iframe").length === 0);
  const lifecycleDeadline = Date.now() + 10000;
  while (Date.now() < lifecycleDeadline && trackingEvents.filter(event => event.type === "end" && event.status === 200).length < 2) await page.waitForTimeout(100);
  assert(trackingEvents.filter(event => event.type === "end" && event.status === 200).length >= 2, `lifecycle did not settle before navigation: ${JSON.stringify({ trackingEvents, abortedRequests })}`);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}/?kind=application&project=palette-lab`, { waitUntil: "domcontentloaded" });
  await waitActive("palette-lab");
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert(widths.document <= 375 && widths.body <= 375, `mobile overflow ${JSON.stringify(widths)}`);
  const smallControls = await page.evaluate(() => [...document.querySelectorAll('.discovery-filters button, .discovery-links a, .discovery-rail button, .discovery-rail a, .discovery-pagination button, .discovery-mobile-start')]
    .filter(node => { const style = getComputedStyle(node); const rect = node.getBoundingClientRect(); return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0; })
    .map(node => ({ label: node.getAttribute("aria-label") || node.textContent?.trim(), width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height }))
    .filter(rect => rect.width < 44 || rect.height < 44));
  assert(smallControls.length === 0, `controls below 44px: ${JSON.stringify(smallControls)}`);
  await page.screenshot({ path: "/mnt/agents/output/app/verifier/runs/v6-discovery-mobile-375.png" });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 650 }] });
  for (let step = 1; step <= 6; step++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y: 650 - step * 75 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitActive("small-steps");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches && getComputedStyle(document.querySelector(".discovery-cover")).transform === "none");
  const reduced = await page.evaluate(() => ({ media: matchMedia("(prefers-reduced-motion: reduce)").matches, scroll: getComputedStyle(document.querySelector(".discovery-feed")).scrollBehavior, transform: getComputedStyle(document.querySelector(".discovery-cover")).transform }));
  assert(reduced.scroll === "auto" && reduced.transform === "none", `reduced motion not applied: ${JSON.stringify(reduced)}`);

  await page.goto(`${base}/opc`, { waitUntil: "domcontentloaded" });
  await page.getByText("404 / LOST IN PLAY", { exact: true }).waitFor();
  assert(!(await page.locator("body").innerText()).includes("赚钱 OPC"), "retired route rendered retired business content");
  const endEvents = trackingEvents.filter(event => event.type === "end" && event.status === 200);
  const shareEvents = trackingEvents.filter(event => event.type === "share" && event.status === 200);
  assert(endEvents.length >= 2, `expected lifecycle end events, received ${JSON.stringify(trackingEvents)}`);
  assert(shareEvents.length >= 1, "real share event was not recorded");
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  const applicationWarnings = warnings.filter(text => text !== "Failed to create WebGPU Context Provider");
  assert(applicationWarnings.length === 0, `application warnings: ${applicationWarnings.join(" | ")}`);
  assert(badResponses.length === 0, `failed responses: ${badResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return { catalogAttempts, controlled, deepLink: true, keyboard: true, wheel: true, touch: true, filters: { all: 11, games: 8, applications: 3 }, intro: true, sharedUrl, singleActiveIframe: true, endEvents: endEvents.length, widths, smallControls, reduced, sandbox, errors, applicationWarnings, badResponses, failedRequests, intentionalAborts: abortedRequests, allPassed: true };
}
