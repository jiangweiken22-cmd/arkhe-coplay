async page => {
  const base = "http://localhost:3000";
  const output = "/mnt/agents/output/app/verifier/runs";
  const run = `v5public${Date.now().toString(36)}`;
  const games = [
    { id: 180001, slug: "open-2048", title: "2048", author: "Gabriele Cirulli", license: "MIT", commit: "478b6ec346e3787f589e4af751378d06ded4cbbc", url: "https://github.com/gabrielecirulli/2048" },
    { id: 180002, slug: "open-hextris", title: "Hextris", author: "Logan Engstrom、Garrett Finucane、Noah Moroze、Michael Yang", license: "GPL-3.0-or-later", commit: "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396", url: "https://github.com/Hextris/hextris" },
    { id: 180003, slug: "open-clumsy-bird", title: "Clumsy Bird", author: "Ellison Leão 与 Clumsy Bird 贡献者", license: "GPL-3.0", commit: "fae3d487d5102af29fb3f78431cbd45e9b83aed3", url: "https://github.com/ellisonleao/clumsy-bird" },
    { id: 180004, slug: "open-tower-game", title: "Tower Game", author: "BMQB, Inc. / iamkun 与 Tower Game 贡献者", license: "MIT", commit: "c6fa84afe179b661fa71cf7cc8788d0c47ca2875", url: "https://github.com/iamkun/tower_game" },
  ];
  const checks = {};
  const screenshots = [];
  const widths = {};
  const errors = [];
  const failedResponses = [];
  const failedRequests = [];
  const requests = [];
  const sessionIds = Object.fromEntries(games.map(game => [game.id, `${run}g${game.id}`]));
  const assert = (condition, name, detail) => {
    checks[name] = Boolean(condition);
    if (!condition) throw new Error(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  };
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => requests.push(request.url()));
  page.on("requestfailed", request => failedRequests.push(`${request.failure()?.errorText} ${request.url()}`));
  page.on("response", response => { if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`); });
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(45000);
  await page.addInitScript(({ sessionIds }) => {
    if (window !== window.top) return;
    for (const [gameId, sessionId] of Object.entries(sessionIds)) sessionStorage.setItem(`playseed:session:${gameId}`, sessionId);
  }, { sessionIds });
  const shot = async name => {
    const path = `${output}/v5-public-${name}.png`;
    await page.screenshot({ path, fullPage: true });
    screenshots.push(path);
  };
  const noOverflow = async name => {
    const value = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    widths[name] = value;
    assert(value.document <= value.viewport + 1 && value.body <= value.viewport + 1, `${name}NoHorizontalOverflow`, value);
  };
  const noDeadLinks = async name => {
    const bad = await page.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href")).filter(href => !href || href === "#"));
    assert(bad.length === 0, `${name}NoDeadLinks`, bad);
  };

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /玩点新的。\s*做点真的。/ }).waitFor();
  assert((await page.locator("body").innerText()).includes("8") && (await page.locator("body").innerText()).includes("可玩游戏"), "homeShowsEightGameStat");
  await page.getByRole("button", { name: "查看2048", exact: true }).click();
  await page.getByRole("heading", { name: "2048", exact: true }).first().waitFor();
  assert(await page.getByRole("link", { name: "立即开局", exact: true }).getAttribute("href") === "/play/open-2048", "homeOpenGameHeroHasRealPlayLink");
  await noDeadLinks("homeDesktop");
  await noOverflow("homeDesktop");
  await shot("home-desktop");

  await page.goto(`${base}/discover`, { waitUntil: "networkidle" });
  await page.getByText("8 款可玩作品", { exact: true }).waitFor();
  assert(await page.locator("article").count() === 8, "discoverShowsEightGames", await page.locator("article").count());
  assert(await page.getByText("开源精选", { exact: true }).count() === 4, "discoverShowsFourOpenSourceBadges");
  await noDeadLinks("discoverDesktop");
  await shot("discover-desktop");
  await page.getByPlaceholder("搜索游戏、创作者或标签……").fill("开源");
  await page.getByText("4 款可玩作品", { exact: true }).waitFor();
  assert(await page.locator("article").count() === 4, "discoverSearchFindsFourOpenGames");
  await page.getByRole("button", { name: /重置筛选/ }).click();
  await page.getByText("8 款可玩作品", { exact: true }).waitFor();
  assert(await page.locator("article").count() === 8, "discoverResetRestoresEightGames");

  await page.goto(`${base}/series`, { waitUntil: "networkidle" });
  const openSeries = page.locator("section").filter({ has: page.getByRole("heading", { name: "GitHub 开源游戏馆", exact: true }) });
  await openSeries.waitFor();
  assert(await openSeries.locator('a[href^="/game/open-"]').count() === 4, "seriesContainsFourRealOpenGameLinks");
  assert((await openSeries.innerText()).includes("4 集已开放"), "seriesShowsFourEpisodes");
  await noDeadLinks("seriesDesktop");
  await shot("series-desktop");

  for (const game of games) {
    await page.goto(`${base}/game/${game.slug}`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: game.title, exact: true }).first().waitFor();
    const source = page.locator('section[aria-label="开源原作与许可证"]');
    await source.waitFor();
    const text = await source.innerText();
    assert(text.includes(game.author), `${game.slug}OriginalAuthorVisible`);
    assert(text.includes(game.license), `${game.slug}LicenseVisible`);
    assert(text.includes(game.commit), `${game.slug}PinnedCommitVisible`);
    assert(text.includes("负责发行策展与运行适配，不是原作作者"), `${game.slug}CuratorNotMisrepresented`);
    assert(await source.getByRole("link", { name: /查看 GitHub 源仓库/ }).getAttribute("href") === game.url, `${game.slug}RepositoryLinkExact`);
    assert(await page.getByRole("link", { name: "立即免费试玩", exact: true }).getAttribute("href") === `/play/${game.slug}`, `${game.slug}RealPlayLink`);
    assert((await page.locator("body").innerText()).includes("开源发行策展方"), `${game.slug}CuratorIdentityVisible`);
    await noDeadLinks(`${game.slug}Desktop`);
    await noOverflow(`${game.slug}Desktop`);
    await shot(`${game.slug}-desktop`);
  }

  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ["/", "/discover", "/series", ...games.map(game => `/game/${game.slug}`)]) {
    await page.goto(`${base}${route}`, { waitUntil: "networkidle" });
    const name = route === "/" ? "home375" : route === "/discover" ? "discover375" : route === "/series" ? "series375" : `${route.split("/").pop()}375`;
    await noOverflow(name);
    await noDeadLinks(name);
    if (["home375", "discover375", "series375", "open-2048375"].includes(name)) await shot(name);
  }

  await page.goto(`${base}/play/open-2048`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "开始游戏", exact: true }).waitFor();
  assert(await page.getByRole("link", { name: /开源原作 · MIT/ }).getAttribute("href") === games[0].url, "playPageSourceLicenseLink");
  await noOverflow("play2048Ready375");
  await shot("play-2048-ready-375");
  await page.getByRole("button", { name: "开始游戏", exact: true }).click();
  const iframe = page.locator("iframe");
  await iframe.waitFor();
  assert(await iframe.getAttribute("sandbox") === "allow-scripts allow-pointer-lock", "mobilePlaySandboxExact");
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.locator(".game-container").waitFor({ state: "visible" });
  await page.getByText("LOADING GAME ASSETS…", { exact: true }).waitFor({ state: "hidden" });
  assert(await page.getByText("LOADING GAME ASSETS…", { exact: true }).count() === 0, "mobileRuntimeLoadingOverlayDismissed");
  const frameBox = await iframe.boundingBox();
  assert(frameBox && frameBox.width <= 375 && frameBox.x >= 0 && frameBox.x + frameBox.width <= 376, "mobileRuntimeWithinViewport", frameBox);
  await noOverflow("play2048Running375");
  await shot("play-2048-running-375");
  await page.getByRole("link", { name: "返回作品详情" }).click();
  await page.waitForURL("**/game/open-2048");

  assert(errors.length === 0, "zeroConsoleErrors", errors);
  assert(failedResponses.length === 0, "zeroFailedResponses", failedResponses);
  assert(failedRequests.length === 0, "zeroFailedRequests", failedRequests);
  const result = {
    run,
    sessionIds,
    checks,
    widths,
    screenshots,
    diagnostics: { requests: requests.length, errors, failedResponses, failedRequests },
    allPassed: Object.values(checks).every(Boolean),
  };
  if (!result.allPassed) throw new Error(JSON.stringify(result));
  return result;
}
