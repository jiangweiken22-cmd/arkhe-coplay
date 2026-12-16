async page => {
  const base = "http://localhost:3100";
  const run = `v6race${Date.now().toString(36)}`;
  const errors = [];
  const badResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const calls = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const mark = async label => console.log(JSON.stringify({ stage: label, state: await page.evaluate(() => ({ project: new URL(location.href).searchParams.get("project"), active: document.querySelector("[data-feed-slide].is-active")?.getAttribute("data-project"), top: document.querySelector(".discovery-feed")?.scrollTop, snap: document.querySelector(".discovery-feed")?.style.scrollSnapType })) }));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => {
    const entry = `${request.failure()?.errorText} ${new URL(request.url()).pathname}`;
    if (request.failure()?.errorText === "net::ERR_ABORTED") abortedRequests.push(entry); else failedRequests.push(entry);
  });
  page.on("response", response => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${new URL(response.url()).pathname}`);
    if (response.url().includes("/api/trpc/tracking.")) calls.push({ path: new URL(response.url()).pathname, status: response.status() });
  });
  page.setDefaultTimeout(25000);
  const detailResponse = await page.request.get(`${base}/api/trpc/catalog.detail?input=${encodeURIComponent(JSON.stringify({ json: { slug: "small-steps" } }))}`);
  const game = (await detailResponse.json())?.result?.data?.json?.game;
  const sessionId = `${run}smallsteps`;
  assert(game?.id, "cannot resolve race-test application");
  await page.addInitScript(({ gameId, sessionId }) => {
    if (window === window.top) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { gameId: game.id, sessionId });
  let delayed = false;
  await page.route("**/api/trpc/tracking.start*", async route => {
    if (!delayed) {
      delayed = true;
      await new Promise(resolve => setTimeout(resolve, 1800));
    }
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/?kind=application&project=small-steps`, { waitUntil: "domcontentloaded" });
  const small = page.locator('[data-project="small-steps"].is-active');
  await small.waitFor();
  await mark("initial-ready");
  await small.locator('[data-testid="start-experience"]').click();
  await mark("first-start-clicked");
  await page.getByRole("button", { name: "下一个项目" }).click();
  await page.locator('[data-project="breathing-space"].is-active').waitFor();
  await page.waitForTimeout(2300);
  await mark("after-delay-next");
  assert(await page.locator("iframe").count() === 0, "delayed first launch mounted an inactive iframe");
  await page.getByRole("button", { name: "上一个项目" }).click();
  await small.waitFor();
  await mark("previous-clicked");
  await page.waitForFunction(() => !(document.querySelector('[data-project="small-steps"].is-active [data-testid="start-experience"]'))?.disabled);
  await page.waitForFunction(() => Math.abs((document.querySelector(".discovery-feed")?.scrollTop ?? -1001) - 1000) < 2);
  await mark("before-second-start");
  assert(await page.locator("iframe").count() === 0, "returning to the project resumed a stale session");
  await small.locator('[data-testid="start-experience"]').click();
  await mark("second-start-clicked");
  await small.locator("iframe").waitFor();
  assert(await page.locator("iframe").count() === 1, "second explicit launch did not create exactly one current iframe");
  await small.locator('[aria-label="结束体验"]').click();
  await page.waitForFunction(() => document.querySelectorAll("iframe").length === 0);
  await page.waitForTimeout(400);
  assert(delayed, "first start request was not intercepted and delayed");
  const eventDeadline = Date.now() + 10000;
  while (Date.now() < eventDeadline && calls.filter(call => call.path.includes("tracking.event") && call.status === 200).length < 2) await page.waitForTimeout(100);
  const endResponses = calls.filter(call => call.path.includes("tracking.event") && call.status === 200);
  assert(endResponses.length >= 2, `expected stale-launch and explicit-stop end responses: ${JSON.stringify(calls)}`);
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(badResponses.length === 0, `failed responses: ${badResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return { delayedStart: delayed, inactiveIframeAfterDelay: 0, staleResumePrevented: true, secondExplicitLaunch: true, endResponses: endResponses.length, errors, badResponses, failedRequests, intentionalAborts: abortedRequests, allPassed: true };
}
