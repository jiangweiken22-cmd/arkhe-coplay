import { eq } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { brandBriefs, gameEvents, playSessions } from "../../db/schema";

const base = "http://localhost:3000";
const checks: Record<string, boolean> = {};
const sessionId = `verify${Date.now()}`;
let brandId = 0;

async function trpcGet(path: string, input?: unknown) {
  const url = `${base}/api/trpc/${path}${input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`}`;
  const response = await fetch(url);
  return { response, body: await response.json() };
}
async function trpcPost(path: string, input: unknown) {
  const response = await fetch(`${base}/api/trpc/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ json: input }) });
  return { response, body: await response.json() };
}

try {
  const home = await trpcGet("catalog.home");
  const homeData = home.body.result?.data?.json;
  checks.homeReadsDatabase = home.response.ok && homeData?.latest?.length === 4 && homeData?.series?.length === 3;
  const detail = await trpcGet("catalog.detail", { slug: "weekly-escape" });
  const detailData = detail.body.result?.data?.json;
  const game = detailData?.game;
  checks.detailHasOriginalContent = detail.response.ok && game?.title === "周报逃离计划" && Boolean(game?.currentVersionId);
  const runtime = await fetch(`${base}/api/runtime/${game.currentVersionId}/index.html`);
  const html = await runtime.text();
  checks.runtimeServesPlayableHtml = runtime.ok && html.includes("周报逃离计划") && (runtime.headers.get("content-security-policy") || "").includes("sandbox allow-scripts");
  const impression = await trpcPost("tracking.impression", { gameId: game.id, sessionId, source: "douyin" });
  checks.impressionRecorded = impression.response.ok && impression.body.result?.data?.json?.recorded === true;
  const start = await trpcPost("tracking.start", { gameId: game.id, sessionId, source: "douyin" });
  checks.startRecorded = start.response.ok && start.body.result?.data?.json?.recorded === true;
  for (const [type, durationSeconds] of [["effective", 32], ["complete", 45], ["replay", 45], ["share", 45]] as const) {
    const result = await trpcPost("tracking.event", { gameId: game.id, sessionId, source: "douyin", type, durationSeconds });
    checks[`event_${type}`] = result.response.ok && result.body.result?.data?.json?.recorded === true;
  }
  const heartbeat = await trpcPost("tracking.heartbeat", { gameId: game.id, sessionId, source: "douyin", durationSeconds: 50 });
  checks.heartbeatUpdatesDuration = heartbeat.response.ok && heartbeat.body.result?.data?.json?.ok === true;
  const end = await trpcPost("tracking.event", { gameId: game.id, sessionId, source: "douyin", type: "end", durationSeconds: 50 });
  checks.event_end = end.response.ok && end.body.result?.data?.json?.recorded === true;
  const duplicate = await trpcPost("tracking.event", { gameId: game.id, sessionId, source: "douyin", type: "effective", durationSeconds: 46 });
  checks.duplicateRejected = duplicate.body.result?.data?.json?.recorded === false;
  const db = getDb();
  const [session] = await db.select().from(playSessions).where(eq(playSessions.id, sessionId)).limit(1);
  const events = await db.select().from(gameEvents).where(eq(gameEvents.sessionId, sessionId));
  checks.databaseReadback = Boolean(session?.effective && session?.completed && session?.durationSeconds === 50 && events.length === 7);
  const player = await trpcGet("player.library");
  const admin = await trpcGet("admin.overview");
  checks.anonymousPlayerBlocked = player.response.status === 401;
  checks.anonymousAdminBlocked = admin.response.status === 401;
  const upload = await fetch(`${base}/api/uploads`, { method: "POST" });
  checks.anonymousUploadBlocked = upload.status === 401;
  const brand = await trpcPost("brand.submit", { brandName: "验收测试品牌", contactName: "验收员", contactInfo: "verify@playseed.local", title: "互动内容验收测试需求", brief: "这是一条用于验证品牌需求真实写入数据库的验收数据，完成后会立即清理。", targetAudience: "验收人员", budgetRange: "仅测试" });
  brandId = brand.body.result?.data?.json?.id ?? 0;
  const [brandRow] = brandId ? await db.select().from(brandBriefs).where(eq(brandBriefs.id, brandId)).limit(1) : [];
  checks.brandSubmissionReadback = brand.response.ok && brandRow?.brandName === "验收测试品牌";
  await db.delete(gameEvents).where(eq(gameEvents.sessionId, sessionId));
  await db.delete(playSessions).where(eq(playSessions.id, sessionId));
  if (brandId) await db.delete(brandBriefs).where(eq(brandBriefs.id, brandId));
  checks.testDataCleanup = true;
  console.log(JSON.stringify({ checks, values: { games: homeData?.latest?.length, series: homeData?.series?.length, runtimeBytes: html.length, eventRows: events.length, sessionDuration: session?.durationSeconds }, allPassed: Object.values(checks).every(Boolean) }, null, 2));
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
} catch (error) {
  console.error(error);
  const db = getDb();
  await db.delete(gameEvents).where(eq(gameEvents.sessionId, sessionId)).catch(() => undefined);
  await db.delete(playSessions).where(eq(playSessions.id, sessionId)).catch(() => undefined);
  if (brandId) await db.delete(brandBriefs).where(eq(brandBriefs.id, brandId)).catch(() => undefined);
  process.exitCode = 1;
} finally {
  process.exit(process.exitCode ?? 0);
}
