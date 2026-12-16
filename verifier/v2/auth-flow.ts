import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { storage } from "../../api/lib/storage";
import { auditLogs, brandBriefs, complaints, contentItems, creatorProfiles, favorites, fileAssets, gameEvents, games, gameVersions, ipProjects, notifications, playSessions, projectMilestones, reviews, series, users } from "../../db/schema";

const base = "http://localhost:3000";
const run = Date.now().toString(36);
const db = getDb();
const checks: Record<string, boolean> = {};
const ids = { a: 0, b: 0, admin: 0, series: 0, game: 0, version: 0, brief: 0, complaint: 0, content: 0 };
const keys = new Set<string>();
let tokens = { a: "", b: "", admin: "" };

function cookie(role: keyof typeof tokens) { return { Cookie: `kimi_sid=${tokens[role]}` }; }
async function post(path: string, input: unknown, role?: keyof typeof tokens) {
  const response = await fetch(`${base}/api/trpc/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(role ? cookie(role) : {}) }, body: JSON.stringify({ json: input }) });
  return { status: response.status, body: await response.json() };
}
async function get(path: string, input: unknown, role?: keyof typeof tokens) {
  const query = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  const response = await fetch(`${base}/api/trpc/${path}${query}`, { headers: role ? cookie(role) : {} });
  return { status: response.status, body: await response.json() };
}
async function upload(fileName: string, bytes: Buffer, type: string, fields: Record<string, string>, role: keyof typeof tokens) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), fileName);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  const response = await fetch(`${base}/api/uploads`, { method: "POST", headers: cookie(role), body: form });
  return { status: response.status, body: await response.json() };
}
function value(result: { body: any }) { return result.body?.result?.data?.json; }

async function cleanup() {
  const storageKeys = [...keys];
  await db.delete(auditLogs).where(eq(auditLogs.actorId, ids.admin)).catch(() => undefined);
  await db.delete(notifications).where(inArray(notifications.userId, [ids.a, ids.b, ids.admin])).catch(() => undefined);
  if (ids.complaint) await db.delete(complaints).where(eq(complaints.id, ids.complaint)).catch(() => undefined);
  if (ids.brief) {
    await db.delete(projectMilestones).where(eq(projectMilestones.briefId, ids.brief)).catch(() => undefined);
    await db.delete(brandBriefs).where(eq(brandBriefs.id, ids.brief)).catch(() => undefined);
  }
  if (ids.content) await db.delete(contentItems).where(eq(contentItems.id, ids.content)).catch(() => undefined);
  if (ids.game) {
    await db.delete(reviews).where(eq(reviews.gameId, ids.game)).catch(() => undefined);
    await db.delete(favorites).where(eq(favorites.gameId, ids.game)).catch(() => undefined);
    await db.delete(gameEvents).where(eq(gameEvents.gameId, ids.game)).catch(() => undefined);
    await db.delete(playSessions).where(eq(playSessions.gameId, ids.game)).catch(() => undefined);
    await db.delete(gameVersions).where(eq(gameVersions.gameId, ids.game)).catch(() => undefined);
    await db.delete(games).where(eq(games.id, ids.game)).catch(() => undefined);
  }
  if (ids.series) {
    await db.delete(ipProjects).where(eq(ipProjects.seriesId, ids.series)).catch(() => undefined);
    await db.delete(series).where(eq(series.id, ids.series)).catch(() => undefined);
  }
  const userIds = [ids.a, ids.b, ids.admin].filter(Boolean);
  if (userIds.length) {
    await db.delete(fileAssets).where(inArray(fileAssets.ownerId, userIds)).catch(() => undefined);
    await db.delete(creatorProfiles).where(inArray(creatorProfiles.userId, userIds)).catch(() => undefined);
    await db.delete(users).where(inArray(users.id, userIds)).catch(() => undefined);
  }
  for (const key of storageKeys) await storage.deleteFile({ fileKey: key }).catch(() => undefined);
}

try {
  for (const role of ["a", "b", "admin"] as const) {
    const unionId = `verify:${run}:${role}`;
    const inserted = await db.insert(users).values({ unionId, name: `验收${role}`, role: role === "admin" ? "admin" : "user" }).$returningId();
    ids[role] = inserted[0].id;
    tokens[role] = await signSessionToken({ unionId, clientId: "verifier" });
  }
  checks.creatorDashboard = (await get("creator.dashboard", undefined, "a")).status === 200;
  checks.nonAdminBlocked = (await get("admin.overview", undefined, "b")).status === 403;
  const madeSeries = await post("creator.createSeries", { title: `验收系列${run}`, characterName: "小验", logline: "验证系列资产的完整创建与归属流程。" }, "a");
  ids.series = value(madeSeries)?.id ?? 0;
  checks.createSeries = madeSeries.status === 200 && ids.series > 0;
  const madeGame = await post("creator.createGame", { title: `验收游戏${run}`, tagline: "完整权限验收作品", description: "这是一款只用于自动化权限与上传验收的临时网页游戏，完成后会清理全部数据。", genre: "脑洞", tags: "验收", engine: "HTML5", seriesId: ids.series, episodeNo: 1, durationMinutes: 2, orientation: "any", controls: "触屏", rightsDeclared: true }, "a");
  ids.game = value(madeGame)?.id ?? 0;
  checks.createGame = madeGame.status === 200 && ids.game > 0;
  const png = readFileSync(new URL("../../db/seed-content/covers/weekly-escape.png", import.meta.url));
  const cover = await upload("cover.png", png, "image/png", { kind: "cover", gameId: String(ids.game) }, "a");
  if (cover.status !== 201) console.error("coverUpload", cover.status, cover.body?.error || "unknown");
  const coverKey = cover.body?.asset?.key;
  if (coverKey) keys.add(coverKey);
  checks.ownerCoverUpload = cover.status === 201 && Boolean(coverKey);
  const beforeDenied = await db.select({ id: fileAssets.id }).from(fileAssets).where(eq(fileAssets.ownerId, ids.b));
  const denied = await upload("cover.png", png, "image/png", { kind: "cover", gameId: String(ids.game) }, "b");
  const afterDenied = await db.select({ id: fileAssets.id }).from(fileAssets).where(eq(fileAssets.ownerId, ids.b));
  checks.crossOwnerUploadBlocked = denied.status === 403 && beforeDenied.length === afterDenied.length;
  checks.crossOwnerEditBlocked = (await post("creator.updateGame", { id: ids.game, title: "越权改名", tagline: "完整权限验收作品", description: "这是一款只用于自动化权限与上传验收的临时网页游戏，完成后会清理全部数据。", genre: "脑洞", tags: "验收", engine: "HTML5", seriesId: ids.series, episodeNo: 1, durationMinutes: 2, orientation: "any", controls: "触屏" }, "b")).status === 403;
  const html = Buffer.from("<!doctype html><html lang='zh-CN'><body><button id='done'>完赛</button><script>document.querySelector('#done').onclick=()=>parent.postMessage({type:'playseed:complete'},'*')</script></body></html>");
  const packageResult = await upload("game.html", html, "text/html", { kind: "package", gameId: String(ids.game), version: "1.0.0", changelog: "验收版本" }, "a");
  const asset = packageResult.body?.asset;
  ids.version = asset?.id ?? 0;
  if (asset?.key) keys.add(asset.key);
  const [versionRow] = ids.version ? await db.select().from(gameVersions).where(eq(gameVersions.id, ids.version)).limit(1) : [];
  if (versionRow) Object.values(versionRow.manifest).forEach(key => keys.add(key));
  checks.ownerPackageUpload = packageResult.status === 201 && Boolean(ids.version && versionRow);
  const draftAnon = await fetch(`${base}/api/runtime/${ids.version}/index.html`);
  const draftOwner = await fetch(`${base}/api/runtime/${ids.version}/index.html`, { headers: cookie("a") });
  const draftOther = await fetch(`${base}/api/runtime/${ids.version}/index.html`, { headers: cookie("b") });
  checks.draftRuntimePermissions = draftAnon.status === 403 && draftOwner.status === 200 && draftOther.status === 403;
  checks.submitReview = (await post("creator.submitGame", { id: ids.game }, "a")).status === 200;
  checks.adminPublish = (await post("admin.moderateGame", { id: ids.game, status: "published", note: "验收通过" }, "admin")).status === 200;
  checks.publicRuntimeAfterPublish = (await fetch(`${base}/api/runtime/${ids.version}/index.html`)).status === 200;
  checks.playerReview = (await post("player.review", { gameId: ids.game, rating: 5, comment: "真实权限验收评价" }, "b")).status === 200;
  checks.playerFavorite = (await post("player.toggleFavorite", { gameId: ids.game }, "b")).status === 200;
  const complaint = await post("player.complain", { gameId: ids.game, reason: "验收投诉", detail: "这是一条用于验证投诉处理流程的临时内容。" }, "b");
  ids.complaint = value(complaint)?.id ?? 0;
  checks.complaintSubmitted = ids.complaint > 0;
  checks.complaintHandled = (await post("admin.handleComplaint", { id: ids.complaint, status: "resolved", resolution: "验收投诉已核查并处理。" }, "admin")).status === 200;
  checks.ipProjectSaved = (await post("admin.saveIpProject", { seriesId: ids.series, stage: "review", potentialScore: 72, rightsNotes: "验收权属核查记录" }, "admin")).status === 200;
  const brief = await post("brand.submit", { brandName: "权限验收品牌", contactName: "验收员", contactInfo: "verify@playseed.local", title: `品牌项目${run}`, brief: "这是用于验证品牌匹配和里程碑权限的临时项目，验收结束后立即清理。" });
  ids.brief = value(brief)?.id ?? 0;
  checks.briefMatched = (await post("admin.updateBrief", { id: ids.brief, status: "in_production", matchedSeriesId: ids.series, deliveryNotes: "验收交付说明" }, "admin")).status === 200;
  checks.milestoneAdded = (await post("admin.addMilestone", { briefId: ids.brief, title: "验收里程碑", detail: "验证项目节点", sortOrder: 0 }, "admin")).status === 200;
  const collaborations = await get("creator.collaborations", undefined, "a");
  checks.creatorReadsCollaboration = collaborations.status === 200 && value(collaborations)?.some((item: any) => item.id === ids.brief && item.milestones.length === 1);
  const ai = await post("ai.contentDraft", { gameId: ids.game, seriesId: ids.series, channel: "douyin", format: "video", brief: "生成一条只展示真实按钮玩法的短视频草稿，不编造数据。" }, "a");
  checks.authenticatedStructuredAi = ai.status === 200 && value(ai)?.title?.length >= 2 && value(ai)?.script?.length >= 20;
  const savedContent = await post("creator.saveContent", { gameId: ids.game, seriesId: ids.series, title: value(ai)?.title || `内容${run}`, format: "video", channel: "douyin", status: "review", script: value(ai)?.script || "真实脚本内容验收，不虚构发布结果。", views: 0, likes: 0, shares: 0 }, "a");
  ids.content = value(savedContent)?.id ?? 0;
  checks.contentSaved = ids.content > 0;
  checks.contentModerated = (await post("admin.moderateContent", { id: ids.content, status: "published" }, "admin")).status === 200;
  const contentFile = await upload("note.txt", Buffer.from("temporary verifier asset"), "text/plain", { kind: "content" }, "a");
  const contentKey = contentFile.body?.asset?.key;
  checks.contentAssetUpload = contentFile.status === 201 && Boolean(contentKey);
  checks.crossOwnerFileReadBlocked = (await get("files.url", { key: coverKey, download: false }, "b")).status === 403;
  const removed = await post("files.remove", { key: contentKey }, "a");
  checks.ownerFileDelete = removed.status === 200 && !(await storage.fileExists({ fileKey: contentKey }));
} catch (error) {
  console.error(error);
  checks.unhandledFailure = false;
} finally {
  await cleanup();
  const userIds = [ids.a, ids.b, ids.admin].filter(Boolean);
  const remaining = userIds.length ? await db.select({ id: users.id }).from(users).where(inArray(users.id, userIds)) : [];
  checks.testDataCleanup = remaining.length === 0;
  const allPassed = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, allPassed }, null, 2));
  process.exit(allPassed ? 0 : 1);
}
