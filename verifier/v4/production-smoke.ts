const base = "http://localhost:3100";
const input = (value: unknown) => encodeURIComponent(JSON.stringify({ json: value }));
const [
  home, auth, library, admin, myPoints, myOrders, creatorOrders, creatorInbox, adminEconomy,
  rules, opc, game, sw,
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
  fetch(`${base}/api/trpc/catalog.detail?input=${input({ slug: "client-sorter" })}`),
  fetch(`${base}/sw.js`),
]);
const homeHtml = await home.text();
const authBody = await auth.json() as { result?: { data?: { json?: unknown } } };
const opcBody = await opc.json() as { result?: { data?: { json?: unknown[] } } };
const gameBody = await game.json() as { result?: { data?: { json?: { game?: { id?: number; currentVersionId?: number } } } } };
const rulesBody = await rules.json() as { result?: { data?: { json?: { defaultDeveloperBps?: number; pointRules?: unknown[]; disclosures?: string[] } } } };
const swText = await sw.text();
const gameData = gameBody.result?.data?.json?.game;
const versionId = gameData?.currentVersionId;
const runtime = versionId ? await fetch(`${base}/api/runtime/${versionId}/index.html`) : null;
const publicThreads = gameData?.id ? await fetch(`${base}/api/trpc/interaction.list?input=${input({ targetType: "game", targetId: gameData.id })}`) : null;
const threadBody = publicThreads ? await publicThreads.json() as { result?: { data?: { json?: { threads?: unknown[] } } } } : null;
const assetPath = homeHtml.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
const asset = assetPath ? await fetch(`${base}${assetPath}`) : null;
const sandbox = runtime?.headers.get("content-security-policy") ?? "";
const ruleData = rulesBody.result?.data?.json;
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
  gameDetail: game.status === 200 && Boolean(versionId),
  publicInteractionList: publicThreads?.status === 200 && Array.isArray(threadBody?.result?.data?.json?.threads),
  runtime: runtime?.status === 200,
  runtimeSandbox: sandbox.includes("sandbox allow-scripts") && !sandbox.includes("allow-same-origin"),
  serviceWorker: sw.status === 200 && (swText.match(/NetworkOnly/g) ?? []).length >= 2 && !swText.includes("navigateFallback"),
  mainAsset: asset?.status === 200,
};
const statuses = {
  home: home.status, auth: auth.status, library: library.status, admin: admin.status,
  myPoints: myPoints.status, myOrders: myOrders.status, creatorOrders: creatorOrders.status,
  creatorInbox: creatorInbox.status, adminEconomy: adminEconomy.status, rules: rules.status,
  opc: opc.status, game: game.status, publicThreads: publicThreads?.status,
  runtime: runtime?.status, serviceWorker: sw.status, asset: asset?.status,
};
console.log(JSON.stringify({
  checks,
  statuses,
  counts: {
    opc: opcBody.result?.data?.json?.length,
    pointRules: ruleData?.pointRules?.length,
    networkOnly: (swText.match(/NetworkOnly/g) ?? []).length,
    navigateFallbackReferences: (swText.match(/navigateFallback/g) ?? []).length,
    allowSameOrigin: (sandbox.match(/allow-same-origin/g) ?? []).length,
  },
  allPassed: Object.values(checks).every(Boolean),
}, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
