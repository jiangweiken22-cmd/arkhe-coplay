const base = "http://localhost:3100";
const input = (value: unknown) => encodeURIComponent(JSON.stringify({ json: value }));
const [
  home, auth, library, admin, myPoints, myOrders, creatorOrders, creatorInbox, adminEconomy,
  rules, opc, gamesResponse, seriesResponse, openGameResponse, originalGameResponse, sw,
] = await Promise.all([
  fetch(`${base}/`),
  fetch(`${base}/api/trpc/auth.me`),
  fetch(`${base}/api/trpc/player.library`),
  fetch(`${base}/api/trpc/admin.overview`),
  fetch(`${base}/api/trpc/economy.myPoints`),
  fetch(`${base}/api/trpc/economy.myOrders`),
  fetch(`${base}/api/trpc/economy.orders`),
  fetch(`${base}/api/trpc/interaction.creatorInbox`),
  fetch(`${base}/api/trpc/adminEconomy.overview`),
  fetch(`${base}/api/trpc/economy.rules`),
  fetch(`${base}/api/trpc/opc.list?input=${input({})}`),
  fetch(`${base}/api/trpc/catalog.list?input=${input({ sort: "new" })}`),
  fetch(`${base}/api/trpc/catalog.series`),
  fetch(`${base}/api/trpc/catalog.detail?input=${input({ slug: "open-2048" })}`),
  fetch(`${base}/api/trpc/catalog.detail?input=${input({ slug: "client-sorter" })}`),
  fetch(`${base}/sw.js`),
]);
const homeHtml = await home.text();
const authBody = await auth.json() as { result?: { data?: { json?: unknown } } };
const opcBody = await opc.json() as { result?: { data?: { json?: unknown[] } } };
const gamesBody = await gamesResponse.json() as { result?: { data?: { json?: Array<{ slug?: string; sourceType?: string }> } } };
const seriesBody = await seriesResponse.json() as { result?: { data?: { json?: Array<{ slug?: string; games?: unknown[] }> } } };
const openBody = await openGameResponse.json() as { result?: { data?: { json?: { game?: Record<string, any> } } } };
const originalBody = await originalGameResponse.json() as { result?: { data?: { json?: { game?: Record<string, any> } } } };
const rulesBody = await rules.json() as { result?: { data?: { json?: { defaultDeveloperBps?: number; pointRules?: unknown[]; disclosures?: string[] } } } };
const swText = await sw.text();
const openGame = openBody.result?.data?.json?.game;
const originalGame = originalBody.result?.data?.json?.game;
const [openRuntime, originalRuntime] = await Promise.all([
  openGame?.currentVersionId ? fetch(`${base}/api/runtime/${openGame.currentVersionId}/index.html`) : null,
  originalGame?.currentVersionId ? fetch(`${base}/api/runtime/${originalGame.currentVersionId}/index.html`) : null,
]);
const [openLegal, openSource] = await Promise.all([
  openGame?.currentVersionId ? fetch(`${base}/api/runtime/${openGame.currentVersionId}/LICENSE.txt`) : null,
  openGame?.currentVersionId ? fetch(`${base}/api/runtime/${openGame.currentVersionId}/source/index.html`) : null,
]);
const publicThreads = openGame?.id ? await fetch(`${base}/api/trpc/interaction.list?input=${input({ targetType: "game", targetId: openGame.id })}`) : null;
const threadBody = publicThreads ? await publicThreads.json() as { result?: { data?: { json?: { threads?: unknown[] } } } } : null;
const assetPath = homeHtml.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
const asset = assetPath ? await fetch(`${base}${assetPath}`) : null;
const assetText = asset ? await asset.text() : "";
const sandbox = openRuntime?.headers.get("content-security-policy") ?? "";
const ruleData = rulesBody.result?.data?.json;
const gamesData = gamesBody.result?.data?.json ?? [];
const seriesData = seriesBody.result?.data?.json ?? [];
const openSeries = seriesData.find(item => item.slug === "github-open-games");
const checks = {
  home: home.status === 200,
  anonymousAuthNull: auth.status === 200 && authBody.result?.data?.json === null,
  playerLibraryProtected: library.status === 401,
  adminProtected: admin.status === 401,
  pointsProtected: myPoints.status === 401,
  playerOrdersProtected: myOrders.status === 401,
  creatorOrdersProtected: creatorOrders.status === 401,
  creatorInboxProtected: creatorInbox.status === 401,
  adminEconomyProtected: adminEconomy.status === 401,
  publicEconomyRules: rules.status === 200 && ruleData?.defaultDeveloperBps === 8000 && ruleData.pointRules?.length === 7 && ruleData.disclosures?.length === 3,
  fourOpcProjects: opc.status === 200 && opcBody.result?.data?.json?.length === 4,
  eightGames: gamesResponse.status === 200 && gamesData.length === 8 && gamesData.filter(game => game.sourceType === "open_source").length === 4,
  openSeries: Boolean(openSeries && openSeries.games?.length === 4),
  openAttribution: openGame?.sourceAuthor === "Gabriele Cirulli" && openGame?.sourceLicense === "MIT"
    && openGame?.sourceCommit === "478b6ec346e3787f589e4af751378d06ded4cbbc"
    && openGame?.sourceUrl === "https://github.com/gabrielecirulli/2048",
  originalAttributionUnchanged: originalGame?.sourceType === "original" && !originalGame?.sourceUrl && !originalGame?.sourceLicense,
  publicInteractionList: publicThreads?.status === 200 && Array.isArray(threadBody?.result?.data?.json?.threads),
  openRuntime: openRuntime?.status === 200,
  originalRuntime: originalRuntime?.status === 200,
  openLegal: openLegal?.status === 200,
  openSource: openSource?.status === 200,
  runtimeSandbox: sandbox.includes("sandbox allow-scripts") && !sandbox.includes("allow-same-origin"),
  serviceWorker: sw.status === 200 && (swText.match(/NetworkOnly/g) ?? []).length >= 2 && !swText.includes("navigateFallback"),
  mainAsset: asset?.status === 200,
  lazyChunks: ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"].every(name => assetText.includes(name)),
};
console.log(JSON.stringify({
  checks,
  statuses: {
    home: home.status, auth: auth.status, library: library.status, admin: admin.status,
    myPoints: myPoints.status, myOrders: myOrders.status, creatorOrders: creatorOrders.status,
    creatorInbox: creatorInbox.status, adminEconomy: adminEconomy.status, rules: rules.status,
    opc: opc.status, games: gamesResponse.status, series: seriesResponse.status,
    openGame: openGameResponse.status, originalGame: originalGameResponse.status,
    publicThreads: publicThreads?.status, openRuntime: openRuntime?.status, originalRuntime: originalRuntime?.status,
    openLegal: openLegal?.status, openSource: openSource?.status, serviceWorker: sw.status, asset: asset?.status,
  },
  counts: {
    games: gamesData.length, openSourceGames: gamesData.filter(game => game.sourceType === "open_source").length,
    series: seriesData.length, openSeriesGames: openSeries?.games?.length,
    opc: opcBody.result?.data?.json?.length, pointRules: ruleData?.pointRules?.length,
    networkOnly: (swText.match(/NetworkOnly/g) ?? []).length,
  },
  allPassed: Object.values(checks).every(Boolean),
}, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
