async page => {
  const slug = "__ARKHE_V6_SLUG__";
  const base = "__ARKHE_V6_BASE__";
  const detailResponse = await page.request.get(`${base}/api/trpc/catalog.detail?input=${encodeURIComponent(JSON.stringify({ json: { slug } }))}`);
  const detailBody = await detailResponse.json();
  const gameId = detailBody?.result?.data?.json?.game?.id;
  if (detailResponse.status() !== 200 || !Number.isInteger(gameId)) throw new Error(`cannot resolve current game id for ${slug}`);
  const sessionId = `v6gamesopen${Date.now().toString(36)}${slug.replaceAll("-", "")}`;
  const errors = [];
  const badResponses = [];
  const failedRequests = [];
  const abortedRequests = [];
  const requests = [];
  const trackingEvents = [];
  const heartbeats = [];
  const runtimeDiagnostics = [];
  let starts = 0;
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => requests.push(request));
  page.on("requestfailed", request => {
    const entry = `${request.failure()?.errorText} ${new URL(request.url()).pathname}`;
    if (request.failure()?.errorText === "net::ERR_ABORTED") abortedRequests.push(entry); else failedRequests.push(entry);
  });
  page.on("response", response => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
    const url = new URL(response.url());
    if (/wenxue\.woff|main-modal-bg\.png|keyboard_input_manager\.js|style\/main\.css/.test(url.pathname)) {
      const headers = response.headers();
      runtimeDiagnostics.push({ path: url.pathname, status: response.status(), contentType: headers["content-type"], cors: headers["access-control-allow-origin"], corp: headers["cross-origin-resource-policy"], serviceWorker: response.fromServiceWorker() });
    }
    const marker = "/api/trpc/";
    if (!url.pathname.includes(marker)) return;
    const procedures = url.pathname.slice(url.pathname.indexOf(marker) + marker.length).split(",");
    let payload = {};
    try { payload = JSON.parse(response.request().postData() || "{}"); } catch { /* non-JSON query */ }
    procedures.forEach((procedure, index) => {
      const input = procedures.length === 1
        ? payload?.json ?? payload?.[0]?.json ?? payload?.["0"]?.json
        : payload?.[index]?.json ?? payload?.[String(index)]?.json;
      if (procedure === "tracking.event") trackingEvents.push({ type: input?.type, status: response.status() });
      if (procedure === "tracking.heartbeat") heartbeats.push({ duration: input?.durationSeconds, status: response.status() });
      if (procedure === "tracking.start") starts++;
    });
  });
  const waitFor = async (predicate, label, timeout = 20000) => {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await predicate()) return;
      await page.waitForTimeout(100);
    }
    throw new Error(`timeout waiting for ${label}; tracking=${JSON.stringify(trackingEvents)}`);
  };
  const waitEvent = type => waitFor(() => trackingEvents.some(item => item.type === type && item.status === 200), `tracking ${type}`);
  const localRedirect = request => {
    let current = request.redirectedFrom();
    while (current) {
      if (current.url().startsWith(base)) return true;
      current = current.redirectedFrom();
    }
    return false;
  };
  const platformCoverRequest = request => {
    if (request.resourceType() !== "image") return false;
    const url = new URL(request.url());
    if (url.hostname === "www.kimi.com" && url.pathname.startsWith("/apiv2-files/storage/present/")) return true;
    let current = request.redirectedFrom();
    while (current) {
      if (platformCoverRequest(current)) return true;
      current = current.redirectedFrom();
    }
    return false;
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  page.setDefaultTimeout(25000);
  await page.addInitScript(({ gameId, sessionId }) => {
    if (window === window.top) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { gameId, sessionId });
  try {
    await page.goto(`${base}/play/${slug}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "开始游戏", exact: true }).click();
    await page.locator("iframe").waitFor();
    const frame = await (await page.locator("iframe").elementHandle()).contentFrame();
    assert(frame, "game iframe has no frame");
    const sandbox = await page.locator("iframe").getAttribute("sandbox");
    assert(sandbox?.includes("allow-scripts") && !sandbox.includes("allow-same-origin"), `unsafe sandbox ${sandbox}`);
    await page.getByText("已计为有效体验", { exact: true }).waitFor({ timeout: 60000 });
    await waitFor(() => starts === 1 && heartbeats.filter(item => item.status === 200).length >= 2, "start and two heartbeats", 10000);
    await waitEvent("effective");

    if (slug === "open-2048") {
      await frame.locator(".game-container").waitFor();
      await frame.locator(".game-container").click({ position: { x: 40, y: 40 } });
      const keys = ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"];
      let terminal = false;
      for (let move = 0; move < 2400; move++) {
        await page.keyboard.press(keys[Math.floor(Math.random() * keys.length)]);
        await page.waitForTimeout(32);
        if (move % 8 === 0) {
          const classes = await frame.locator(".game-message").getAttribute("class");
          terminal = /game-(?:over|won)/.test(classes || "");
          if (terminal) break;
        }
      }
      assert(terminal, "2048 did not reach its own won/game-over state through keyboard play");
      await waitEvent("complete");
      await page.screenshot({ path: `${base.includes("3100") ? "/mnt/agents/output/app/verifier/runs/v6-production" : "/mnt/agents/output/app/verifier/runs/v6-dev"}-${slug}-terminal.png` });
      await frame.locator(".retry-button").click();
      await waitFor(async () => !/game-(?:over|won)/.test(await frame.locator(".game-message").getAttribute("class") || ""), "2048 real restart");
      await waitEvent("replay");
    } else if (slug === "open-hextris") {
      await frame.locator("#startBtn").waitFor({ state: "visible" });
      await frame.locator("#startBtn").click();
      await frame.waitForFunction(() => window.gameState === 2, undefined, { timeout: 180000 });
      await frame.locator("#restart").waitFor({ state: "visible" });
      await waitEvent("complete");
      await page.screenshot({ path: `${base.includes("3100") ? "/mnt/agents/output/app/verifier/runs/v6-production" : "/mnt/agents/output/app/verifier/runs/v6-dev"}-${slug}-terminal.png` });
      await frame.locator("#restart").click();
      await frame.waitForFunction(() => window.gameState === 1);
      await frame.locator("#gameoverscreen").waitFor({ state: "hidden" });
      await waitEvent("replay");
    } else if (slug === "open-clumsy-bird") {
      await frame.locator("canvas").waitFor({ state: "visible" });
      await frame.waitForFunction(() => Boolean(window.me && window.game), undefined, { timeout: 30000 });
      await frame.evaluate(() => {
        window.__v6StateTransitions = [];
        const originalChange = window.me.state.change;
        window.me.state.change = function(state) {
          window.__v6StateTransitions.push(state);
          return originalChange.apply(this, arguments);
        };
      });
      await frame.locator("canvas").click();
      await frame.waitForFunction(() => window.__v6StateTransitions.includes(window.me.state.PLAY));
      await frame.waitForFunction(() => window.__v6StateTransitions.includes(window.me.state.GAME_OVER), undefined, { timeout: 30000 });
      await waitEvent("complete");
      await page.screenshot({ path: `${base.includes("3100") ? "/mnt/agents/output/app/verifier/runs/v6-production" : "/mnt/agents/output/app/verifier/runs/v6-dev"}-${slug}-terminal.png` });
      await frame.locator("canvas").click();
      await frame.waitForFunction(() => window.__v6StateTransitions.includes(window.me.state.MENU));
      await page.waitForTimeout(300);
      await frame.locator("canvas").click();
      await frame.waitForFunction(() => window.__v6StateTransitions.filter(state => state === window.me.state.PLAY).length >= 2);
      await waitEvent("replay");
    } else {
      await frame.locator("#start").waitFor({ state: "visible", timeout: 60000 });
      await frame.locator("#start").click();
      await frame.locator(".landing").waitFor({ state: "hidden" });
      let terminal = false;
      for (let drop = 0; drop < 70; drop++) {
        await page.waitForTimeout(1250);
        await frame.locator(".content").click({ position: { x: 30, y: 30 } });
        terminal = await frame.locator("#over-modal").isVisible();
        if (terminal) break;
      }
      assert(terminal, "Tower Game did not reach three real misses through canvas play");
      await waitEvent("complete");
      await page.screenshot({ path: `${base.includes("3100") ? "/mnt/agents/output/app/verifier/runs/v6-production" : "/mnt/agents/output/app/verifier/runs/v6-dev"}-${slug}-terminal.png` });
      await frame.locator("#over-modal .js-reload").click();
      await frame.locator(".landing").waitFor({ state: "visible", timeout: 60000 });
      await waitEvent("replay");
    }

    await page.waitForTimeout(500);
    const irrelevantThirdParty = [...new Set(requests.filter(request => {
      if (!/^https?:/.test(request.url()) || request.url().startsWith(base)) return false;
      return !localRedirect(request) && !platformCoverRequest(request);
    }).map(request => new URL(request.url()).host))];
    const types = trackingEvents.map(item => item.type);
    const completeCount = types.filter(type => type === "complete").length;
    const replayCount = types.filter(type => type === "replay").length;
    const checks = {
      start: starts === 1,
      effective: types.includes("effective"),
      twoHeartbeats: heartbeats.filter(item => item.status === 200).length >= 2,
      complete: completeCount === 1,
      replay: replayCount === 1,
      noConsoleErrors: errors.length === 0,
      noBadResponses: badResponses.length === 0,
      noFailedRequests: failedRequests.length === 0,
      noIrrelevantThirdPartyRequests: irrelevantThirdParty.length === 0,
    };
    const result = { slug, sessionId, sandbox, checks, trackingEvents, heartbeats, errors, badResponses, failedRequests, intentionalAborts: abortedRequests, irrelevantThirdParty, runtimeDiagnostics, allPassed: Object.values(checks).every(Boolean) };
    assert(result.allPassed, JSON.stringify(result));
    return result;
  } catch (error) {
    await page.screenshot({ path: `/mnt/agents/output/app/verifier/runs/v6-${slug}-failure.png`, fullPage: false }).catch(() => undefined);
    throw new Error(JSON.stringify({ slug, sessionId, errors, badResponses, failedRequests, trackingEvents, heartbeats, runtimeDiagnostics, failure: String(error) }));
  }
}
