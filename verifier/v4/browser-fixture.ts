import "dotenv/config";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { storage } from "../../api/lib/storage";
import {
  auditLogs, creatorOrders, creatorProfiles, favorites, fileAssets, gameEvents, games, gameVersions,
  interactionMessages, interactionThreads, notifications, opcBookmarks, opcEvents, opcMilestones,
  opcProjects, opcScenarios, playSessions, pointAccounts, pointLedger, revenueShareRules, reviews,
  settlementEntries, users,
} from "../../db/schema";

const base = "http://localhost:3000";
const fixturePath = "/tmp/playseed-v4-browser-fixture.json";
const generatedFlowPath = "/tmp/playseed-v4-browser-ui-flow.js";
const mode = process.argv[2] || "prepare";
const run = Date.now().toString(36);
const db = getDb();
const ids = { creator: 0, player: 0, other: 0, admin: 0, opc: 0, game: 0 };
const tokens = { creator: "", player: "", other: "", admin: "" };
const storageKeys = new Set<string>();
let opcSlug = "";
let gameSlug = "";
let legacyBefore: Record<string, number> = {};

type Role = keyof typeof tokens;
type Result = { status: number; body: any };
type FixtureState = {
  run: string;
  ids: typeof ids;
  tokens: typeof tokens;
  storageKeys: string[];
  opcSlug: string;
  gameSlug: string;
  creatorName: string;
  orderTitle: string;
  threadTitle: string;
  legacyBefore: Record<string, number>;
};

function cookie(role: Role) { return { Cookie: `kimi_sid=${tokens[role]}` }; }
async function post(path: string, input: unknown, role?: Role): Promise<Result> {
  const response = await fetch(`${base}/api/trpc/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(role ? cookie(role) : {}) },
    body: JSON.stringify({ json: input }),
  });
  return { status: response.status, body: await response.json() };
}
async function get(path: string, input: unknown, role: Role): Promise<Result> {
  const query = `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  const response = await fetch(`${base}/api/trpc/${path}${query}`, { headers: cookie(role) });
  return { status: response.status, body: await response.json() };
}
async function upload(fileName: string, bytes: Buffer, type: string, fields: Record<string, string>) {
  const form = new FormData();
  form.append("file", new Blob([bytes]), fileName);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  const response = await fetch(`${base}/api/uploads`, { method: "POST", headers: cookie("creator"), body: form });
  return { status: response.status, body: await response.json() };
}
function value(result: Result) { return result.body?.result?.data?.json; }
function ensure(name: string, condition: unknown, detail?: unknown) {
  if (!condition) throw new Error(`${name} failed${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
async function ok(name: string, result: Result) {
  ensure(name, result.status === 200, result.body);
  return value(result);
}
async function ignore(action: () => Promise<unknown>) { try { await action(); } catch { /* cleanup continues */ } }
async function tableCount(table: any) { return (await db.select({ id: table.id }).from(table)).length; }
async function remaining(table: any, column: any, values: number[]) {
  return values.length ? (await db.select({ id: table.id }).from(table).where(inArray(column, values))).length : 0;
}

function state(): FixtureState {
  return {
    run, ids, tokens, storageKeys: [...storageKeys], opcSlug, gameSlug,
    creatorName: `V4UI创作者-${run}`,
    orderTitle: `V4UI 浏览器服务交付 ${run}`,
    threadTitle: `V4UI 如何核对交付样本 ${run}`,
    legacyBefore,
  };
}
function persist() { writeFileSync(fixturePath, JSON.stringify(state()), { mode: 0o600 }); }
function load(): FixtureState | null {
  if (!existsSync(fixturePath)) return null;
  const saved = JSON.parse(readFileSync(fixturePath, "utf8")) as FixtureState;
  Object.assign(ids, saved.ids);
  Object.assign(tokens, saved.tokens);
  saved.storageKeys.forEach(key => storageKeys.add(key));
  opcSlug = saved.opcSlug;
  gameSlug = saved.gameSlug;
  legacyBefore = saved.legacyBefore;
  return saved;
}

async function cleanup() {
  const userIds = [ids.creator, ids.player, ids.other, ids.admin].filter(Boolean);
  await ignore(() => db.delete(settlementEntries).where(eq(settlementEntries.creatorId, ids.creator)));
  await ignore(() => db.delete(revenueShareRules).where(eq(revenueShareRules.creatorId, ids.creator)));
  await ignore(() => db.delete(creatorOrders).where(eq(creatorOrders.creatorId, ids.creator)));
  const threadRows = ids.creator ? await db.select({ id: interactionThreads.id }).from(interactionThreads).where(eq(interactionThreads.creatorId, ids.creator)).catch(() => []) : [];
  const threadIds = threadRows.map(row => row.id);
  if (threadIds.length) await ignore(() => db.delete(interactionMessages).where(inArray(interactionMessages.threadId, threadIds)));
  await ignore(() => db.delete(interactionThreads).where(eq(interactionThreads.creatorId, ids.creator)));
  if (userIds.length) {
    await ignore(() => db.delete(pointLedger).where(inArray(pointLedger.userId, userIds)));
    await ignore(() => db.delete(pointAccounts).where(inArray(pointAccounts.userId, userIds)));
    await ignore(() => db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds)));
    await ignore(() => db.delete(notifications).where(inArray(notifications.userId, userIds)));
  }
  if (ids.game) {
    await ignore(() => db.delete(gameEvents).where(eq(gameEvents.gameId, ids.game)));
    await ignore(() => db.delete(playSessions).where(eq(playSessions.gameId, ids.game)));
    await ignore(() => db.delete(reviews).where(eq(reviews.gameId, ids.game)));
    await ignore(() => db.delete(favorites).where(eq(favorites.gameId, ids.game)));
    await ignore(() => db.delete(gameVersions).where(eq(gameVersions.gameId, ids.game)));
    await ignore(() => db.delete(games).where(eq(games.id, ids.game)));
  }
  if (ids.opc) {
    await ignore(() => db.delete(opcEvents).where(eq(opcEvents.projectId, ids.opc)));
    await ignore(() => db.delete(opcScenarios).where(eq(opcScenarios.projectId, ids.opc)));
    await ignore(() => db.delete(opcBookmarks).where(eq(opcBookmarks.projectId, ids.opc)));
    await ignore(() => db.delete(opcMilestones).where(eq(opcMilestones.projectId, ids.opc)));
    await ignore(() => db.delete(opcProjects).where(eq(opcProjects.id, ids.opc)));
  }
  if (userIds.length) {
    await ignore(() => db.delete(fileAssets).where(inArray(fileAssets.ownerId, userIds)));
    await ignore(() => db.delete(creatorProfiles).where(inArray(creatorProfiles.userId, userIds)));
    await ignore(() => db.delete(users).where(inArray(users.id, userIds)));
  }
  for (const key of storageKeys) await ignore(() => storage.deleteFile({ fileKey: key }));
}

async function verifyCleanup() {
  const userIds = [ids.creator, ids.player, ids.other, ids.admin].filter(Boolean);
  const threadRows = ids.creator ? await db.select({ id: interactionThreads.id }).from(interactionThreads).where(eq(interactionThreads.creatorId, ids.creator)) : [];
  const counts = {
    users: await remaining(users, users.id, userIds),
    games: ids.game ? (await db.select({ id: games.id }).from(games).where(eq(games.id, ids.game))).length : 0,
    gameVersions: ids.game ? (await db.select({ id: gameVersions.id }).from(gameVersions).where(eq(gameVersions.gameId, ids.game))).length : 0,
    fileAssets: await remaining(fileAssets, fileAssets.ownerId, userIds),
    opcProjects: ids.opc ? (await db.select({ id: opcProjects.id }).from(opcProjects).where(eq(opcProjects.id, ids.opc))).length : 0,
    orders: ids.creator ? (await db.select({ id: creatorOrders.id }).from(creatorOrders).where(eq(creatorOrders.creatorId, ids.creator))).length : 0,
    threads: threadRows.length,
    settlements: ids.creator ? (await db.select({ id: settlementEntries.id }).from(settlementEntries).where(eq(settlementEntries.creatorId, ids.creator))).length : 0,
    rules: ids.creator ? (await db.select({ id: revenueShareRules.id }).from(revenueShareRules).where(eq(revenueShareRules.creatorId, ids.creator))).length : 0,
    pointAccounts: await remaining(pointAccounts, pointAccounts.userId, userIds),
    pointLedger: await remaining(pointLedger, pointLedger.userId, userIds),
  };
  const legacyAfter = {
    users: await tableCount(users), games: await tableCount(games), opcProjects: await tableCount(opcProjects),
    opcMilestones: await tableCount(opcMilestones), playSessions: await tableCount(playSessions),
  };
  const allPassed = Object.values(counts).every(count => count === 0) && JSON.stringify(legacyBefore) === JSON.stringify(legacyAfter);
  console.log(JSON.stringify({ cleaned: allPassed, counts, legacyBefore, legacyAfter, allPassed }, null, 2));
  return allPassed;
}

if (mode === "cleanup") {
  const saved = load();
  if (!saved) {
    if (existsSync(generatedFlowPath)) unlinkSync(generatedFlowPath);
    console.log(JSON.stringify({ cleaned: true, noFixture: true, allPassed: true }));
    process.exit(0);
  }
  await cleanup();
  const passed = await verifyCleanup();
  if (existsSync(fixturePath)) unlinkSync(fixturePath);
  if (existsSync(generatedFlowPath)) unlinkSync(generatedFlowPath);
  process.exit(passed ? 0 : 1);
}

ensure("mode", mode === "prepare", `unsupported mode: ${mode}`);
ensure("noStaleFixture", !existsSync(fixturePath), "run cleanup before preparing another browser fixture");
try {
  legacyBefore = {
    users: await tableCount(users), games: await tableCount(games), opcProjects: await tableCount(opcProjects),
    opcMilestones: await tableCount(opcMilestones), playSessions: await tableCount(playSessions),
  };
  for (const role of ["creator", "player", "other", "admin"] as const) {
    const unionId = `verify:v4-ui:${run}:${role}`;
    const name = role === "creator" ? `V4UI创作者-${run}` : `V4UI${role}-${run}`;
    const inserted = await db.insert(users).values({ unionId, name, role: role === "admin" ? "admin" : "user" }).$returningId();
    ids[role] = inserted[0].id;
    tokens[role] = await signSessionToken({ unionId, clientId: "verifier" });
  }
  persist();
  const madeOpc = await post("opc.create", {
    title: `V4UI-公开交付项目-${run}`,
    tagline: "在浏览器中验证真实交付、互动、积分和外部凭证，不承诺经营收益",
    description: "这是仅用于 V4 浏览器端到端验收的临时公开 OPC 项目。玩家、创作者和运营分别通过真实页面完成操作，验收结束后全部清理。",
    category: "ai_service", stage: "delivery",
    targetCustomer: "需要明确样本、验收清单和交付记录的临时浏览器验收用户",
    deliverable: "交付一份可复核的服务样本、逐项验收清单和外部凭证记录，不包含平台代收或收益承诺。",
    revenueModel: "真实交付后在平台外自行结算，运营只登记外部凭证",
    tools: "公开互动、意向订单、经营分析、非现金积分",
    startupCost: 1000, price: 1000, variableCost: 200, monthlyFixedCost: 500, monthlyOrders: 4, hoursPerOrder: 2,
    riskNote: "临时验收项目不面向真实客户，金额与凭证只用于自动化验收，结束后删除，不构成商业交易或收益展示。",
    evidenceNote: "仅用于浏览器自动化验收，无真实客户隐私或营收。", rightsDeclared: true,
  }, "creator");
  ids.opc = value(madeOpc)?.id ?? 0;
  ensure("opcFixtureCreated", madeOpc.status === 200 && ids.opc > 0, madeOpc.body);
  persist();
  await ok("opcSubmitted", await post("opc.submit", { id: ids.opc }, "creator"));
  await ok("opcPublished", await post("admin.moderateOpc", { id: ids.opc, status: "published", note: "V4 浏览器验收公开" }, "admin"));
  const mineOpc = await ok("opcMine", await get("opc.mine", undefined, "creator"));
  opcSlug = mineOpc.find((item: any) => item.id === ids.opc)?.slug ?? "";
  ensure("opcSlug", Boolean(opcSlug));

  const madeGame = await post("creator.createGame", {
    title: `V4UI-Game-${run}`,
    tagline: "在真实浏览器中验证点击、30 秒有效试玩、完赛、评价和积分",
    description: "这是仅用于 V4 浏览器验收的临时公开游戏，具有真实上传的封面和单 HTML 版本，验收结束后完整清理。",
    genre: "验收", tags: "V4UI", engine: "HTML5", episodeNo: 1, durationMinutes: 2,
    orientation: "any", controls: "触屏 / 鼠标", rightsDeclared: true,
  }, "creator");
  ids.game = value(madeGame)?.id ?? 0;
  ensure("gameFixtureCreated", madeGame.status === 200 && ids.game > 0, madeGame.body);
  persist();
  const cover = await upload("v4ui-cover.png", readFileSync(new URL("../../db/seed-content/covers/weekly-escape.png", import.meta.url)), "image/png", { kind: "cover", gameId: String(ids.game) });
  if (cover.body?.asset?.key) storageKeys.add(cover.body.asset.key);
  ensure("realCoverUploaded", cover.status === 201 && Boolean(cover.body?.asset?.key), cover.body);
  const html = Buffer.from("<!doctype html><html lang='zh-CN'><meta charset='utf-8'><meta name='viewport' content='width=device-width'><title>V4UI</title><body style='font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#0a0a0a;color:#b7ff2e'><button id='complete' style='padding:20px 28px;font-size:18px'>完成浏览器验收试玩</button><script>document.querySelector('#complete').onclick=()=>parent.postMessage({type:'playseed:complete'},'*')</script></body></html>");
  const packageResult = await upload("v4ui-game.html", html, "text/html", { kind: "package", gameId: String(ids.game), version: "1.0.0", changelog: "V4 浏览器真实验收版本" });
  if (packageResult.body?.asset?.key) storageKeys.add(packageResult.body.asset.key);
  ensure("realGamePackageUploaded", packageResult.status === 201 && packageResult.body?.asset?.id > 0, packageResult.body);
  const versions = await db.select().from(gameVersions).where(eq(gameVersions.gameId, ids.game));
  versions.forEach(version => Object.values(version.manifest).forEach(key => storageKeys.add(key)));
  ensure("gameVersionManifest", versions.length === 1 && versions[0].entryFile === "index.html");
  await ok("gameSubmitted", await post("creator.submitGame", { id: ids.game }, "creator"));
  await ok("gamePublished", await post("admin.moderateGame", { id: ids.game, status: "published", note: "V4 浏览器验收公开" }, "admin"));
  const dashboard = await ok("gameDashboard", await get("creator.dashboard", undefined, "creator"));
  gameSlug = dashboard.games.find((item: any) => item.id === ids.game)?.slug ?? "";
  ensure("gameSlug", Boolean(gameSlug));
  persist();

  const template = readFileSync(new URL("./browser-ui-flow.js", import.meta.url), "utf8");
  const generated = template.replace("__PLAYSEED_V4_FIXTURE__", JSON.stringify(state()));
  writeFileSync(generatedFlowPath, generated, { mode: 0o600 });
  console.log(JSON.stringify({ prepared: true, run, ids, opcSlug, gameSlug, flowPath: generatedFlowPath }, null, 2));
  process.exit(0);
} catch (error) {
  console.error(error);
  await cleanup();
  await verifyCleanup();
  if (existsSync(fixturePath)) unlinkSync(fixturePath);
  if (existsSync(generatedFlowPath)) unlinkSync(generatedFlowPath);
  process.exit(1);
}
