async page => {
  const base = "http://localhost:3100";
  const slugs = ["small-steps", "palette-lab", "breathing-space"];
  const run = `v6apps${Date.now().toString(36)}`;
  const errors = [];
  const badResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const events = Object.fromEntries(slugs.map(slug => [slug, []]));
  const heartbeats = Object.fromEntries(slugs.map(slug => [slug, []]));
  const starts = Object.fromEntries(slugs.map(slug => [slug, 0]));
  const sessionToSlug = {};
  const slugToSession = {};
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
    if (!url.pathname.includes(marker)) return;
    const procedures = url.pathname.slice(url.pathname.indexOf(marker) + marker.length).split(",");
    let payload = {};
    try { payload = JSON.parse(response.request().postData() || "{}"); } catch { /* query */ }
    procedures.forEach((procedure, index) => {
      const input = procedures.length === 1 ? payload?.json ?? payload?.[0]?.json ?? payload?.["0"]?.json : payload?.[index]?.json ?? payload?.[String(index)]?.json;
      const slug = sessionToSlug[input?.sessionId];
      if (!slug) return;
      if (procedure === "tracking.event") events[slug].push({ type: input?.type, status: response.status(), duration: input?.durationSeconds });
      if (procedure === "tracking.heartbeat") heartbeats[slug].push({ status: response.status(), duration: input?.durationSeconds });
      if (procedure === "tracking.start") starts[slug]++;
    });
  });
  const waitFor = async (predicate, label, timeout = 20000) => {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await predicate()) return;
      await page.waitForTimeout(100);
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  const waitEvent = (slug, type) => waitFor(() => events[slug].some(item => item.type === type && item.status === 200), `${slug} ${type}`);
  page.setDefaultTimeout(25000);
  const sessionIds = {};
  for (const slug of slugs) {
    const response = await page.request.get(`${base}/api/trpc/catalog.detail?input=${encodeURIComponent(JSON.stringify({ json: { slug } }))}`);
    const body = await response.json();
    const game = body?.result?.data?.json?.game;
    assert(response.status() === 200 && game?.contentKind === "application", `cannot resolve application ${slug}`);
    const sessionId = `${run}${slug.replaceAll("-", "")}`;
    sessionIds[game.id] = sessionId;
    sessionToSlug[sessionId] = slug;
    slugToSession[slug] = sessionId;
  }
  await page.addInitScript(({ sessionIds }) => {
    if (window !== window.top) return;
    for (const [gameId, sessionId] of Object.entries(sessionIds)) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { sessionIds });
  await page.setViewportSize({ width: 375, height: 812 });
  const results = [];
  for (const slug of slugs) {
    await page.goto(`${base}/?kind=application&project=${slug}`, { waitUntil: "domcontentloaded" });
    const active = page.locator(`[data-project="${slug}"].is-active`);
    await active.waitFor();
    await active.locator(".discovery-mobile-start").click();
    const iframe = active.locator("iframe");
    await iframe.waitFor();
    const sandbox = await iframe.getAttribute("sandbox");
    assert(sandbox === "allow-scripts allow-pointer-lock", `${slug} unsafe sandbox ${sandbox}`);
    const frameElement = await iframe.elementHandle();
    const frame = await frameElement?.contentFrame();
    assert(frame, `${slug} runtime frame is unavailable`);
    await active.locator(".discovery-runtime-status .is-effective").waitFor({ timeout: 45000 });
    await waitEvent(slug, "effective");
    await waitFor(() => starts[slug] === 1 && heartbeats[slug].filter(item => item.status === 200).length >= 2, `${slug} start and two heartbeats`);

    if (slug === "small-steps") {
      await frame.locator("#goal").fill("整理周末分享提纲");
      await frame.locator('[data-minutes="15"]').click();
      await frame.locator("#generate").click();
      await frame.locator(".step-input").first().fill("确认听众最需要带走的一个结论");
      await frame.locator("#add").click();
      await frame.locator(".step-input").last().fill("核对分享文件与链接");
      const count = await frame.locator(".check").count();
      for (let index = 0; index < count; index++) await frame.locator(".check").nth(index).click();
      assert(await frame.locator("#finish").isEnabled(), "checklist finish did not unlock inside production iframe");
      await frame.locator("#finish").click();
      await frame.locator("#complete.show").waitFor();
    } else if (slug === "palette-lab") {
      await frame.locator("#hex-text").fill("#000000");
      await frame.locator("#hex-text").press("Tab");
      await frame.locator("#hex-background").fill("#FFFFFF");
      await frame.locator("#hex-background").press("Tab");
      assert((await frame.locator(".ratio strong").allTextContents())[0] === "21.00:1", "palette contrast mismatch inside production iframe");
      await frame.locator("#export").click();
      await frame.locator("#output.show").waitFor();
      const svg = await frame.locator("#svg-output").inputValue();
      assert(svg.includes("#000000") && svg.includes("#FFFFFF") && svg.includes("21.00:1"), "production palette export lacks real values");
    } else {
      await frame.locator("#start").click();
      await page.waitForTimeout(1200);
      await frame.locator("#pause").click();
      const pausedAt = await frame.locator("#countdown").textContent();
      await page.waitForTimeout(1100);
      assert(await frame.locator("#countdown").textContent() === pausedAt, "production breathing timer advanced while paused");
      await frame.locator("#pause").click();
      await frame.locator("#complete.show").waitFor({ timeout: 45000 });
    }
    await waitEvent(slug, "complete");
    await active.locator(".discovery-complete").waitFor();
    await page.screenshot({ path: `/mnt/agents/output/app/verifier/runs/v6-production-${slug}-complete-375.png` });
    const frameWidths = await frame.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    assert(frameWidths.document <= frameWidths.viewport && frameWidths.body <= frameWidths.viewport, `${slug} frame overflow ${JSON.stringify(frameWidths)}`);

    if (slug === "small-steps") {
      await frame.locator("#again").click();
      await frame.locator("#goal").waitFor();
      assert(await frame.locator("#goal").inputValue() === "", "checklist replay did not reset");
    } else if (slug === "palette-lab") {
      await frame.locator("#again").click();
      await frame.locator("#output").waitFor({ state: "hidden" });
    } else {
      assert(await frame.locator("#start").isEnabled(), "breathing replay button stayed disabled in production");
      await frame.locator("#start").click();
      await page.waitForTimeout(150);
      assert(await frame.locator("#start").isDisabled(), "breathing replay did not begin another real round");
    }
    await waitEvent(slug, "replay");
    await active.locator('[aria-label="结束体验"]').click();
    await page.waitForFunction(() => document.querySelectorAll("iframe").length === 0);
    await waitEvent(slug, "end");
    const types = events[slug].map(item => item.type);
    assert(types.filter(type => type === "complete").length === 1, `${slug} complete count ${types}`);
    assert(types.filter(type => type === "replay").length === 1, `${slug} replay count ${types}`);
    assert(types.includes("effective") && types.includes("end"), `${slug} event chain incomplete ${types}`);
    results.push({ slug, sessionId: slugToSession[slug], sandbox, starts: starts[slug], heartbeats: heartbeats[slug], events: events[slug], frameWidths, passed: true });
  }
  assert(errors.length === 0, `browser errors: ${errors.join(" | ")}`);
  assert(badResponses.length === 0, `failed responses: ${badResponses.join(" | ")}`);
  assert(failedRequests.length === 0, `failed requests: ${failedRequests.join(" | ")}`);
  return { results, errors, badResponses, failedRequests, intentionalAborts: abortedRequests, allPassed: true };
}
