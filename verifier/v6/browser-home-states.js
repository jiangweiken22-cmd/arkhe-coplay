async page => {
  const base = "__ARKHE_V6_BASE__" || "http://localhost:3100";
  const run = `v6errors${Date.now().toString(36)}`;
  const sessionId = `${run}smallsteps`;
  const errors = [];
  const expectedConsoleErrors = [];
  const failedRequests = [];
  const intentionalAborts = [];
  const expectedResponses = [];
  const tracking = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => {
    if (error.message.includes("Service worker is disabled because the context is sandboxed")) expectedConsoleErrors.push(error.message);
    else errors.push(error.message);
  });
  page.on("console", message => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (text.includes("the server responded with a status of 500") || text.includes("Service worker is disabled because the context is sandboxed")) expectedConsoleErrors.push(text);
    else errors.push(text);
  });
  page.on("requestfailed", request => {
    const entry = `${request.failure()?.errorText} ${new URL(request.url()).pathname}`;
    if (request.failure()?.errorText === "net::ERR_ABORTED") intentionalAborts.push(entry); else failedRequests.push(entry);
  });
  page.on("response", response => {
    const path = new URL(response.url()).pathname;
    if (path.includes("catalog.list") && response.status() === 500) expectedResponses.push(`${response.status()} ${path}`);
    if (path === "/api/trpc/tracking.event" && response.status() === 200) {
      try {
        const input = JSON.parse(response.request().postData() || "{}")?.json;
        tracking.push({ type: input?.type, sessionId: input?.sessionId, status: response.status() });
      } catch { /* unrelated response */ }
    }
  });
  await page.addInitScript(sessionId => {
    if (window !== window.top) return;
    sessionStorage.setItem("playseed:session:240002", sessionId);
  }, sessionId);
  await page.setViewportSize({ width: 1280, height: 900 });

  let delayLoading = true;
  await page.route("**/api/trpc/catalog.list*", async route => {
    if (delayLoading) {
      delayLoading = false;
      await new Promise(resolve => setTimeout(resolve, 900));
    }
    await route.continue();
  });
  await page.goto(`${base}/?kind=application&project=small-steps`, { waitUntil: "domcontentloaded" });
  await page.getByText("正在准备游戏与应用", { exact: true }).waitFor();
  await page.locator('[data-project="small-steps"].is-active').waitFor();
  await page.unroute("**/api/trpc/catalog.list*");
  const loading = true;

  let emptyCatalog = true;
  await page.route("**/api/trpc/catalog.list*", async route => {
    if (emptyCatalog) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { data: { json: [] } } }) });
      return;
    }
    await route.continue();
  });
  await page.goto(`${base}/?kind=application`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "这个分类还没有作品" }).waitFor();
  emptyCatalog = false;
  await page.getByRole("button", { name: "查看全部" }).click();
  await page.waitForFunction(() => document.querySelectorAll("[data-feed-slide]").length === 11);
  await page.unroute("**/api/trpc/catalog.list*");
  const emptyRecovery = true;

  let failCatalog = true;
  await page.route("**/api/trpc/catalog.list*", async route => {
    if (failCatalog) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { json: { message: "V6 注入的目录读取失败", code: -32603, data: { code: "INTERNAL_SERVER_ERROR", path: "catalog.list" } } } }) });
      return;
    }
    await route.continue();
  });
  await page.goto(`${base}/?kind=application&project=small-steps`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "这次没有加载成功" }).waitFor();
  assert((await page.locator(".discovery-message").innerText()).includes("V6 注入的目录读取失败"), "real API error message was not rendered");
  failCatalog = false;
  await page.getByRole("button", { name: "重新加载" }).click();
  await page.locator('[data-project="small-steps"].is-active').waitFor();
  await page.unroute("**/api/trpc/catalog.list*");
  const apiRetry = true;

  const heldRuntimeRoutes = [];
  let holdRuntime = true;
  await page.route("**/api/runtime/8090002/index.html", async route => {
    if (holdRuntime) { heldRuntimeRoutes.push(route); return; }
    await route.continue();
  });
  await page.locator('[data-project="small-steps"].is-active [data-testid="start-experience"]').click();
  await page.getByRole("heading", { name: "资源加载失败" }).waitFor({ timeout: 30000 });
  assert(await page.getByRole("button", { name: "重新加载" }).isVisible(), "runtime failure has no executable retry");
  holdRuntime = false;
  await Promise.all(heldRuntimeRoutes.splice(0).map(route => route.continue().catch(() => undefined)));
  await page.unroute("**/api/runtime/8090002/index.html");
  await page.getByRole("button", { name: "重新加载" }).click();
  await page.locator('[data-project="small-steps"].is-active iframe').waitFor();
  await page.waitForFunction(() => !document.querySelector(".discovery-loading") && !document.querySelector(".discovery-runtime-error"));
  await page.locator('[data-project="small-steps"].is-active [aria-label="结束体验"]').click();
  await page.waitForFunction(() => document.querySelectorAll("iframe").length === 0);
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !tracking.some(item => item.type === "end" && item.sessionId === sessionId)) await page.waitForTimeout(100);
  assert(tracking.some(item => item.type === "end" && item.sessionId === sessionId && item.status === 200), `runtime end was not confirmed: ${JSON.stringify(tracking)}`);
  assert(expectedResponses.length >= 1, "catalog failure injection was not observed");
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(failedRequests.length === 0, `unexpected failed requests: ${failedRequests.join(" | ")}`);
  return { sessionId, loading, emptyRecovery, apiRetry, runtimeRetry: true, expectedResponses, expectedConsoleErrors, tracking, errors, failedRequests, intentionalAborts, allPassed: true };
}
