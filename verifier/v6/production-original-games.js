async page => {
  const base = "http://localhost:3100";
  const slugs = ["weekly-escape", "client-sorter", "rooftop-garden", "night-store"];
  const run = `v6gamesorig${Date.now().toString(36)}`;
  const errors = [];
  const badResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const events = Object.fromEntries(slugs.map(slug => [slug, []]));
  let currentSlug = "";
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => {
    const entry = `${request.failure()?.errorText} ${new URL(request.url()).pathname}`;
    if (request.failure()?.errorText === "net::ERR_ABORTED") abortedRequests.push(entry); else failedRequests.push(entry);
  });
  page.on("response", response => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
    const url = new URL(response.url());
    const marker = "/api/trpc/";
    if (!currentSlug || !url.pathname.includes(marker)) return;
    const procedures = url.pathname.slice(url.pathname.indexOf(marker) + marker.length).split(",");
    let payload = {};
    try { payload = JSON.parse(response.request().postData() || "{}"); } catch { /* query */ }
    procedures.forEach((procedure, index) => {
      if (procedure !== "tracking.event") return;
      const input = procedures.length === 1 ? payload?.json ?? payload?.[0]?.json ?? payload?.["0"]?.json : payload?.[index]?.json ?? payload?.[String(index)]?.json;
      events[currentSlug].push({ type: input?.type, status: response.status() });
    });
  });
  page.setDefaultTimeout(25000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const sessionIds = {};
  for (const slug of slugs) {
    const response = await page.request.get(`${base}/api/trpc/catalog.detail?input=${encodeURIComponent(JSON.stringify({ json: { slug } }))}`);
    const body = await response.json();
    const id = body?.result?.data?.json?.game?.id;
    assert(response.status() === 200 && Number.isInteger(id), `cannot resolve ${slug} id`);
    sessionIds[id] = `${run}${slug.replaceAll("-", "")}`;
  }
  await page.addInitScript(({ sessionIds }) => {
    if (window !== window.top) return;
    for (const [gameId, sessionId] of Object.entries(sessionIds)) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { sessionIds });
  const waitEvent = async (slug, type) => {
    const until = Date.now() + 15000;
    while (Date.now() < until) {
      if (events[slug].some(item => item.type === type && item.status === 200)) return;
      await page.waitForTimeout(100);
    }
    throw new Error(`${slug} missing real ${type} event: ${JSON.stringify(events[slug])}`);
  };
  const results = [];
  for (const slug of slugs) {
    currentSlug = slug;
    await page.goto(`${base}/play/${slug}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "开始游戏", exact: true }).click();
    const frame = page.locator("iframe").contentFrame();
    const sandbox = await page.locator("iframe").getAttribute("sandbox");
    assert(sandbox?.includes("allow-scripts") && !sandbox.includes("allow-same-origin"), `${slug} unsafe sandbox`);
    await page.getByText("已计为有效体验", { exact: true }).waitFor({ timeout: 45000 });

    if (slug === "weekly-escape") {
      await frame.locator("#start").click();
      await frame.locator("#panel").waitFor({ state: "hidden" });
      await frame.getByText("今日已打烊", { exact: true }).waitFor({ timeout: 40000 });
      await waitEvent(slug, "complete");
      await frame.locator("#start").click();
      await frame.locator("#panel").waitFor({ state: "hidden" });
      await waitEvent(slug, "replay");
    } else if (slug === "client-sorter") {
      await frame.locator("#ok").waitFor();
      for (let index = 0; index < 8; index++) {
        await frame.locator("#ok").click();
        await page.waitForTimeout(520);
      }
      await frame.locator("#again").waitFor();
      await waitEvent(slug, "complete");
      await frame.locator("#again").click();
      await frame.locator("#ok").waitFor();
      await waitEvent(slug, "replay");
    } else if (slug === "rooftop-garden") {
      for (let day = 0; day < 6; day++) {
        await frame.locator('[data-action="water"]').click();
        await frame.locator("#next").click();
        await page.waitForTimeout(120);
      }
      await frame.locator("#next").filter({ hasText: "重新种一盆" }).waitFor();
      await waitEvent(slug, "complete");
      await frame.locator("#next").click();
      await frame.locator("#day").waitFor();
      await waitEvent(slug, "replay");
    } else {
      await frame.locator("#start").click();
      for (let guest = 0; guest < 5; guest++) {
        await frame.locator("#choices button").first().click();
        await page.waitForTimeout(800);
      }
      await frame.locator("#again").waitFor();
      await waitEvent(slug, "complete");
      await frame.locator("#again").click();
      await frame.locator("#start").waitFor();
      await waitEvent(slug, "replay");
    }
    await page.screenshot({ path: `/mnt/agents/output/app/verifier/runs/v6-production-original-${slug}.png` });
    const types = events[slug].map(item => item.type);
    assert(types.filter(type => type === "complete").length === 1, `${slug} complete count is not one`);
    assert(types.filter(type => type === "replay").length === 1, `${slug} replay count is not one`);
    results.push({ slug, sessionId: Object.values(sessionIds)[slugs.indexOf(slug)], sandbox, events: events[slug], passed: true });
  }
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(badResponses.length === 0, `failed responses: ${badResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return { results, errors, badResponses, failedRequests, intentionalAborts: abortedRequests, allPassed: true };
}
