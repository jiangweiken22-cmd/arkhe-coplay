import "dotenv/config";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { auditLogs, creatorProfiles, notifications, opcBookmarks, opcEvents, opcMilestones, opcProjects, opcScenarios, users } from "../../db/schema";

const base = "http://localhost:3000";
const run = Date.now().toString(36);
const db = getDb();
const checks: Record<string, boolean> = {};
const ids = { a: 0, b: 0, admin: 0, project: 0 };
const tokens = { a: "", b: "", admin: "" };
let milestoneId = 0;
const projectInput = {
  title: `验收 OPC ${run}`, tagline: "只验证交付与成本，不承诺任何经营收益", description: "这是一个用于跨账号权限、公开审核、单位经济测算和真实行为回读的临时项目，验收结束后会完整清理。",
  category: "ai_service", stage: "idea", targetCustomer: "需要明确交付边界的临时验收客户", deliverable: "交付一份需求访谈记录、一个样本和一份成本复盘，不包含任何代收款或收益承诺。", revenueModel: "按样本交付批次自行结算，平台不代收", tools: "访谈表单、AI 整理、人工复核",
  startupCost: 3000, price: 1000, variableCost: 250, monthlyFixedCost: 1500, monthlyOrders: 8, hoursPerOrder: 3,
  riskNote: "临时验收项目不面向真实客户；获客、交付与修改成本均可能高于当前假设。", evidenceNote: "仅用于验收的假设数据，无实际订单或营收。", rightsDeclared: true,
};
function cookie(role: keyof typeof tokens) { return { Cookie: `kimi_sid=${tokens[role]}` }; }
async function post(path: string, input: unknown, role?: keyof typeof tokens) {
  const response = await fetch(`${base}/api/trpc/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(role ? cookie(role) : {}) }, body: JSON.stringify({ json: input }) });
  return { status: response.status, body: await response.json() };
}
async function get(path: string, input?: unknown, role?: keyof typeof tokens) {
  const query = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  const response = await fetch(`${base}/api/trpc/${path}${query}`, { headers: role ? cookie(role) : {} });
  return { status: response.status, body: await response.json() };
}
function value(result: { body: any }) { return result.body?.result?.data?.json; }

async function cleanup() {
  if (ids.project) {
    await db.delete(opcEvents).where(eq(opcEvents.projectId, ids.project)).catch(() => undefined);
    await db.delete(opcScenarios).where(eq(opcScenarios.projectId, ids.project)).catch(() => undefined);
    await db.delete(opcBookmarks).where(eq(opcBookmarks.projectId, ids.project)).catch(() => undefined);
    await db.delete(opcMilestones).where(eq(opcMilestones.projectId, ids.project)).catch(() => undefined);
    await db.delete(opcProjects).where(eq(opcProjects.id, ids.project)).catch(() => undefined);
  }
  const userIds = [ids.a, ids.b, ids.admin].filter(Boolean);
  if (userIds.length) {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds)).catch(() => undefined);
    await db.delete(notifications).where(inArray(notifications.userId, userIds)).catch(() => undefined);
    await db.delete(creatorProfiles).where(inArray(creatorProfiles.userId, userIds)).catch(() => undefined);
    await db.delete(users).where(inArray(users.id, userIds)).catch(() => undefined);
  }
}

try {
  for (const role of ["a", "b", "admin"] as const) {
    const unionId = `verify:opc:${run}:${role}`;
    const inserted = await db.insert(users).values({ unionId, name: `OPC验收${role}`, role: role === "admin" ? "admin" : "user" }).$returningId();
    ids[role] = inserted[0].id;
    tokens[role] = await signSessionToken({ unionId, clientId: "verifier" });
  }
  const publicList = await get("opc.list", { sort: "featured" });
  checks.publicSeededList = publicList.status === 200 && value(publicList)?.length >= 4;
  const filtered = await get("opc.list", { sort: "featured", category: "micro_saas", q: "Listing" });
  checks.publicFilters = filtered.status === 200 && value(filtered)?.length === 1 && value(filtered)?.[0].category === "micro_saas";
  checks.publicSeedDetail = (await get("opc.detail", { slug: "local-content-studio" })).status === 200;
  const made = await post("opc.create", projectInput, "a");
  ids.project = value(made)?.id ?? 0;
  checks.ownerCreate = made.status === 200 && ids.project > 0;
  const mineA = await get("opc.mine", undefined, "a");
  const created = value(mineA)?.find((item: any) => item.id === ids.project);
  milestoneId = created?.milestones?.[0]?.id ?? 0;
  checks.defaultMilestones = created?.milestones?.length === 4 && milestoneId > 0;
  const privateDetail = await get("opc.detail", { slug: created?.slug });
  checks.draftAnonymousBlocked = privateDetail.status === 404;
  const mineB = await get("opc.mine", undefined, "b");
  checks.otherCannotReadPrivateInMine = mineB.status === 200 && !value(mineB)?.some((item: any) => item.id === ids.project);
  checks.crossOwnerUpdateBlocked = (await post("opc.update", { ...projectInput, id: ids.project, title: "越权改名" }, "b")).status === 404;
  checks.crossOwnerSubmitBlocked = (await post("opc.submit", { id: ids.project }, "b")).status === 404;
  checks.crossOwnerArchiveBlocked = (await post("opc.archive", { id: ids.project }, "b")).status === 404;
  checks.crossOwnerAnalyticsBlocked = (await get("opc.analytics", { projectId: ids.project }, "b")).status === 404;
  checks.crossOwnerMilestoneBlocked = (await post("opc.updateMilestone", { id: milestoneId, status: "in_progress", evidenceNote: "越权验证" }, "b")).status === 404;
  checks.nonAdminModerationBlocked = (await post("admin.moderateOpc", { id: ids.project, status: "published" }, "b")).status === 403;
  checks.ownerSubmit = (await post("opc.submit", { id: ids.project }, "a")).status === 200;
  checks.pendingAnonymousBlocked = (await get("opc.detail", { slug: created?.slug })).status === 404;
  checks.adminPublish = (await post("admin.moderateOpc", { id: ids.project, status: "published", note: "验收公开" }, "admin")).status === 200;
  checks.adminFlagsAndEvidence = (await post("admin.updateOpcFlags", { id: ids.project, zone: "incubation", featured: true, evidenceStatus: "self_reported" }, "admin")).status === 200;
  const publicDetail = await get("opc.detail", { slug: created?.slug });
  checks.publicAfterReview = publicDetail.status === 200 && value(publicDetail)?.project.zone === "incubation" && value(publicDetail)?.project.evidenceStatus === "self_reported";
  const sessionId = `verify-${run}`;
  const impression1 = await post("opc.track", { projectId: ids.project, sessionId, source: "direct", type: "impression" }, "b");
  const impression2 = await post("opc.track", { projectId: ids.project, sessionId, source: "direct", type: "impression" }, "b");
  checks.impressionDeduplicated = impression1.status === 200 && value(impression2)?.duplicate === true;
  checks.anonymousSaveBlocked = (await post("opc.toggleSave", { projectId: ids.project })).status === 401;
  checks.playerSave = value(await post("opc.toggleSave", { projectId: ids.project }, "b"))?.saved === true;
  checks.trackCalculation = (await post("opc.track", { projectId: ids.project, sessionId, source: "direct", type: "calculate" }, "b")).status === 200;
  checks.trackShare = (await post("opc.track", { projectId: ids.project, sessionId, source: "share", type: "share" }, "b")).status === 200;
  const scenarioInput = { projectId: ids.project, name: "验收方案", price: 1200, variableCost: 300, monthlyFixedCost: 1200, monthlyOrders: 5, startupCost: 2500, hoursPerOrder: 2 };
  checks.saveScenario = (await post("opc.saveScenario", scenarioInput, "b")).status === 200;
  checks.updateSameScenario = (await post("opc.saveScenario", { ...scenarioInput, monthlyOrders: 9 }, "b")).status === 200;
  const scenarioRows = await db.select().from(opcScenarios).where(and(eq(opcScenarios.projectId, ids.project), eq(opcScenarios.userId, ids.b)));
  checks.scenarioUnique = scenarioRows.length === 1 && scenarioRows[0].monthlyOrders === 9;
  const detailB = await get("opc.detail", { slug: created?.slug }, "b");
  checks.privateScenarioReadback = value(detailB)?.scenario?.monthlyOrders === 9 && value(detailB)?.isSaved === true;
  const detailA = await get("opc.detail", { slug: created?.slug }, "a");
  checks.scenarioIsolated = value(detailA)?.scenario === null;
  const library = await get("player.library", undefined, "b");
  checks.libraryOpcAndAchievements = value(library)?.opcFavorites?.some((item: any) => item.id === ids.project) && value(library)?.achievements?.find((item: any) => item.id === "scout")?.unlockedAt && value(library)?.achievements?.find((item: any) => item.id === "accountant")?.unlockedAt;
  checks.libraryActivities = value(library)?.activities?.some((item: any) => item.kind === "scenario" && item.title.includes("验收 OPC"));
  const noEvidence = await post("opc.updateMilestone", { id: milestoneId, status: "done", evidenceNote: "" }, "a");
  checks.milestoneEvidenceRequired = noEvidence.status === 400;
  checks.ownerMilestoneDone = (await post("opc.updateMilestone", { id: milestoneId, status: "done", evidenceNote: "完成 5 次临时访谈并记录继续验证的理由。" }, "a")).status === 200;
  const afterMilestone = await get("opc.detail", { slug: created?.slug });
  checks.evidenceStatusNotAutoUpgraded = value(afterMilestone)?.milestones?.[0]?.status === "done" && value(afterMilestone)?.project.evidenceStatus === "self_reported";
  const analytics = await get("opc.analytics", { projectId: ids.project }, "a");
  checks.ownerAnalyticsReadback = value(analytics)?.totals?.views === 1 && value(analytics)?.totals?.calculations === 1 && value(analytics)?.totals?.saves === 1 && value(analytics)?.totals?.scenarios === 1 && value(analytics)?.totals?.shares === 1;
  checks.shareRecentEventReadback = value(analytics)?.recent?.some((event: any) => event.type === "share" && event.source === "share" && event.sessionId === sessionId);
  const adminOverview = await get("admin.overview", undefined, "admin");
  checks.adminOverviewContainsOpc = value(adminOverview)?.opcProjects?.some((item: any) => item.id === ids.project && item.milestones.length === 4);
  const noticeRows = await db.select().from(notifications).where(and(eq(notifications.userId, ids.a), eq(notifications.entityType, "opc_project"))).catch(() => []);
  const allNotices = await db.select().from(notifications).where(eq(notifications.userId, ids.a));
  const auditRows = await db.select().from(auditLogs).where(and(eq(auditLogs.actorId, ids.admin), eq(auditLogs.entityType, "opc_project"), eq(auditLogs.entityId, String(ids.project))));
  checks.notificationsAndAudit = allNotices.length >= 2 && auditRows.length >= 2 && noticeRows.length === 0;
  checks.ownerArchive = (await post("opc.archive", { id: ids.project }, "a")).status === 200;
  checks.archivedPublicBlocked = (await get("opc.detail", { slug: created?.slug })).status === 404;
} catch (error) {
  console.error(error);
  checks.unhandledFailure = false;
} finally {
  await cleanup();
  const userIds = [ids.a, ids.b, ids.admin].filter(Boolean);
  const remainingUsers = userIds.length ? await db.select({ id: users.id }).from(users).where(inArray(users.id, userIds)) : [];
  const remainingProjects = ids.project ? await db.select({ id: opcProjects.id }).from(opcProjects).where(eq(opcProjects.id, ids.project)) : [];
  checks.testDataCleanup = remainingUsers.length === 0 && remainingProjects.length === 0;
  const allPassed = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, allPassed }, null, 2));
  process.exit(allPassed ? 0 : 1);
}
