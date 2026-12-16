const base = process.env.ARKHE_V6_BASE ?? "http://localhost:3100";
const input = (value: unknown) => encodeURIComponent(JSON.stringify({ json: value }));
const api = (procedure: string, value?: unknown) => `${base}/api/trpc/${procedure}${value === undefined ? "" : `?input=${input(value)}`}`;
const json = async (response: Response) => response.json() as any;
const [
  home, auth, library, admin, rules, allResponse, gamesResponse, applicationsResponse, homeDataResponse,
  seriesResponse, breathingResponse, openGameResponse, originalGameResponse, retiredApi, sw,
] = await Promise.all([
  fetch(`${base}/`),
  fetch(api("auth.me")),
  fetch(api("player.library")),
  fetch(api("admin.overview")),
  fetch(api("economy.rules")),
  fetch(api("catalog.list", { sort: "new" })),
  fetch(api("catalog.list", { sort: "new", kind: "game" })),
  fetch(api("catalog.list", { sort: "new", kind: "application" })),
  fetch(api("catalog.home")),
  fetch(api("catalog.series")),
  fetch(api("catalog.detail", { slug: "breathing-space" })),
  fetch(api("catalog.detail", { slug: "open-2048" })),
  fetch(api("catalog.detail", { slug: "client-sorter" })),
  fetch(api("opc.list", {})),
  fetch(`${base}/sw.js`),
]);
const [homeHtml, authBody, allBody, gamesBody, applicationsBody, homeDataBody, seriesBody, breathingBody, openBody, originalBody, rulesBody, swText] = await Promise.all([
  home.text(), json(auth), json(allResponse), json(gamesResponse), json(applicationsResponse), json(homeDataResponse),
  json(seriesResponse), json(breathingResponse), json(openGameResponse), json(originalGameResponse), json(rules), sw.text(),
]);
const all = allBody.result?.data?.json ?? [];
const games = gamesBody.result?.data?.json ?? [];
const applications = applicationsBody.result?.data?.json ?? [];
const stats = homeDataBody.result?.data?.json?.stats;
const series = seriesBody.result?.data?.json ?? [];
const breathing = breathingBody.result?.data?.json;
const openGame = openBody.result?.data?.json?.game;
const originalGame = originalBody.result?.data?.json?.game;
const ruleData = rulesBody.result?.data?.json;
const runtimeTargets = [breathing?.game, openGame, originalGame].filter(Boolean);
const runtimeResponses = await Promise.all(runtimeTargets.map(game => fetch(`${base}/api/runtime/${game.currentVersionId}/index.html`)));
const runtimeHeaders = runtimeResponses.map(response => ({
  status: response.status,
  contentType: response.headers.get("content-type"),
  csp: response.headers.get("content-security-policy") ?? "",
  cors: response.headers.get("access-control-allow-origin"),
  corp: response.headers.get("cross-origin-resource-policy"),
  nosniff: response.headers.get("x-content-type-options"),
}));
const [openLegal, openSource, manifestResponse] = await Promise.all([
  openGame?.currentVersionId ? fetch(`${base}/api/runtime/${openGame.currentVersionId}/LICENSE.txt`) : null,
  openGame?.currentVersionId ? fetch(`${base}/api/runtime/${openGame.currentVersionId}/source/index.html`) : null,
  fetch(`${base}/manifest.webmanifest`),
]);
const manifest = manifestResponse.ok ? await manifestResponse.json() as any : null;
const assetPath = homeHtml.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
const asset = assetPath ? await fetch(`${base}${assetPath}`) : null;
const assetText = asset ? await asset.text() : "";
const publicThreads = openGame?.id ? await fetch(api("interaction.list", { targetType: "game", targetId: openGame.id })) : null;
const threadBody = publicThreads ? await json(publicThreads) : null;
const appSlugs = applications.map((game: any) => game.slug).sort();
const runtimeSecurity = runtimeHeaders.every(item => item.status === 200
  && item.contentType?.includes("text/html")
  && item.csp.includes("sandbox allow-scripts")
  && !item.csp.includes("allow-same-origin")
  && item.cors === "*"
  && item.corp === "cross-origin"
  && item.nosniff === "nosniff");
const checks = {
  homeBrand: home.status === 200 && homeHtml.includes("Arkhe Coplay") && !homeHtml.includes("玩芽") && !homeHtml.includes("OPC"),
  mainBundleBrand: !assetText.includes("玩芽") && !assetText.includes("OPC"),
  anonymousAuthNull: auth.status === 200 && authBody.result?.data?.json === null,
  playerLibraryProtected: library.status === 401,
  adminProtected: admin.status === 401,
  publicEconomyRules: rules.status === 200 && ruleData?.defaultDeveloperBps === 8000 && ruleData.pointRules?.length === 7 && ruleData.disclosures?.length === 3,
  elevenRunnableWorks: allResponse.status === 200 && all.length === 11 && all.every((game: any) => game.currentVersionId),
  eightGames: gamesResponse.status === 200 && games.length === 8 && games.every((game: any) => game.contentKind === "game"),
  threeApplications: applicationsResponse.status === 200 && applications.length === 3 && applications.every((game: any) => game.contentKind === "application"),
  exactApplicationSlugs: JSON.stringify(appSlugs) === JSON.stringify(["breathing-space", "palette-lab", "small-steps"]),
  liveHomeStats: stats?.games === 8 && stats?.applications === 3 && stats?.total === 11,
  applicationDetailAndDevlog: breathing?.game?.contentKind === "application" && breathing?.devlogs?.length >= 1,
  openAttribution: openGame?.sourceAuthor === "Gabriele Cirulli" && openGame?.sourceLicense === "MIT"
    && openGame?.sourceCommit === "478b6ec346e3787f589e4af751378d06ded4cbbc"
    && openGame?.sourceUrl === "https://github.com/gabrielecirulli/2048",
  originalAttributionUnchanged: originalGame?.sourceType === "original" && originalGame?.contentKind === "game" && !originalGame?.sourceUrl && !originalGame?.sourceLicense,
  seriesCoverage: series.find((item: any) => item.slug === "daily-tools")?.games?.length === 3 && series.find((item: any) => item.slug === "github-open-games")?.games?.length === 4,
  retiredPublicApi: retiredApi.status === 404,
  publicInteractionList: publicThreads?.status === 200 && Array.isArray(threadBody?.result?.data?.json?.threads),
  runtimes: runtimeResponses.length === 3 && runtimeSecurity,
  openLegal: openLegal?.status === 200,
  openSource: openSource?.status === 200,
  manifest: manifestResponse.status === 200 && manifest?.name === "Arkhe Coplay" && manifest?.short_name === "Arkhe" && manifest?.icons?.length === 3,
  serviceWorker: sw.status === 200 && (swText.match(/NetworkOnly/g) ?? []).length >= 2 && !swText.includes("navigateFallback"),
  mainAsset: asset?.status === 200,
  lazyChunks: ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"].every(name => assetText.includes(name)),
};
console.log(JSON.stringify({
  checks,
  statuses: {
    home: home.status, auth: auth.status, library: library.status, admin: admin.status,
    rules: rules.status, all: allResponse.status, games: gamesResponse.status, applications: applicationsResponse.status,
    series: seriesResponse.status, breathing: breathingResponse.status, openGame: openGameResponse.status,
    originalGame: originalGameResponse.status, retiredApi: retiredApi.status, publicThreads: publicThreads?.status,
    openLegal: openLegal?.status, openSource: openSource?.status, serviceWorker: sw.status, manifest: manifestResponse.status, asset: asset?.status,
  },
  counts: { total: all.length, games: games.length, applications: applications.length, series: series.length, stats },
  appSlugs,
  runtimeHeaders,
  allPassed: Object.values(checks).every(Boolean),
}, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
