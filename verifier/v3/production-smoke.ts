const base = "http://localhost:3100";
const input = (value: unknown) => encodeURIComponent(JSON.stringify({ json: value }));
const [home, auth, library, admin, opc, game, sw] = await Promise.all([
  fetch(`${base}/`),
  fetch(`${base}/api/trpc/auth.me`),
  fetch(`${base}/api/trpc/player.library`),
  fetch(`${base}/api/trpc/admin.overview`),
  fetch(`${base}/api/trpc/opc.list?input=${input({})}`),
  fetch(`${base}/api/trpc/catalog.detail?input=${input({ slug: "client-sorter" })}`),
  fetch(`${base}/sw.js`),
]);
const homeHtml = await home.text();
const authBody = await auth.json() as { result?: { data?: { json?: unknown } } };
const opcBody = await opc.json() as { result?: { data?: { json?: unknown[] } } };
const gameBody = await game.json() as { result?: { data?: { json?: { game?: { currentVersionId?: number } } } } };
const swText = await sw.text();
const versionId = gameBody.result?.data?.json?.game?.currentVersionId;
const runtime = versionId ? await fetch(`${base}/api/runtime/${versionId}/index.html`) : null;
const assetPath = homeHtml.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
const asset = assetPath ? await fetch(`${base}${assetPath}`) : null;
const sandbox = runtime?.headers.get("content-security-policy") ?? "";
const checks = {
  home: home.status === 200,
  anonymousAuthNull: auth.status === 200 && authBody.result?.data?.json === null,
  playerLibraryProtected: library.status === 401,
  adminProtected: admin.status === 401,
  fourOpcProjects: opc.status === 200 && opcBody.result?.data?.json?.length === 4,
  gameDetail: game.status === 200 && Boolean(versionId),
  runtime: runtime?.status === 200,
  runtimeSandbox: sandbox.includes("sandbox allow-scripts") && !sandbox.includes("allow-same-origin"),
  serviceWorker: sw.status === 200 && (swText.match(/NetworkOnly/g) ?? []).length >= 2 && !swText.includes("navigateFallback"),
  mainAsset: asset?.status === 200,
};
console.log(JSON.stringify({ checks, statuses: { home: home.status, auth: auth.status, library: library.status, admin: admin.status, opc: opc.status, game: game.status, runtime: runtime?.status, serviceWorker: sw.status, asset: asset?.status }, counts: { opc: opcBody.result?.data?.json?.length, networkOnly: (swText.match(/NetworkOnly/g) ?? []).length, navigateFallbackReferences: (swText.match(/navigateFallback/g) ?? []).length, allowSameOrigin: (sandbox.match(/allow-same-origin/g) ?? []).length }, allPassed: Object.values(checks).every(Boolean) }, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
