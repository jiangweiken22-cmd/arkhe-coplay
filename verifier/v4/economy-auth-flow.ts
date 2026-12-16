import "dotenv/config";
import { and, asc, eq, inArray } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { awardPoints } from "../../api/services/points";
import { storage } from "../../api/lib/storage";
import {
  auditLogs, creatorOrders, creatorProfiles, favorites, fileAssets, gameEvents, games, gameVersions,
  interactionMessages, interactionThreads, notifications, opcBookmarks, opcEvents, opcMilestones,
  opcProjects, opcScenarios, playSessions, pointAccounts, pointLedger, revenueShareRules, reviews,
  settlementEntries, users,
} from "../../db/schema";

const base = "http://localhost:3000";
const run = Date.now().toString(36);
const db = getDb();
const checks: Record<string, boolean> = {};
const ids = { creator: 0, player: 0, other: 0, admin: 0, opc: 0, game: 0 };
const tokens = { creator: "", player: "", other: "", admin: "" };
const orderIds: number[] = [];
const threadIds: number[] = [];
const storageKeys = new Set<string>();
let mainOrder = 0;
let secondOrder = 0;
let mainThread = 0;
let firstSettlement = 0;

type Role = keyof typeof tokens;
type Result = { status: number; body: any };
function cookie(role: Role) { return { Cookie: `kimi_sid=${tokens[role]}` }; }
async function post(path: string, input: unknown, role?: Role): Promise<Result> {
  const response = await fetch(`${base}/api/trpc/${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(role ? cookie(role) : {}) }, body: JSON.stringify({ json: input }) });
  return { status: response.status, body: await response.json() };
}
async function get(path: string, input?: unknown, role?: Role): Promise<Result> {
  const query = input === undefined ? "" : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
  const response = await fetch(`${base}/api/trpc/${path}${query}`, { headers: role ? cookie(role) : {} });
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
async function ignore(action: () => Promise<unknown>) { try { await action(); } catch { /* cleanup continues */ } }

const projectInput = {
  title: `V4QA-经营验收-${run}`,
  tagline: "验证真实订单、非现金积分和外部凭证，不承诺经营收益",
  description: "这是仅用于 V4 跨账号验收的临时 OPC 项目。订单、互动、外部回款和付款登记均由真实接口产生，验收结束后按编号完整清理。",
  category: "ai_service", stage: "delivery",
  targetCustomer: "需要验证服务交付与结算链路的临时验收用户",
  deliverable: "交付一份可复核的服务样本、验收记录和外部凭证台账，不含任何平台代收或收益承诺。",
  revenueModel: "服务完成后在平台外自行结算，运营仅登记真实凭证",
  tools: "公开话题、订单状态机、外部凭证台账",
  startupCost: 1000, price: 1000, variableCost: 200, monthlyFixedCost: 500, monthlyOrders: 4, hoursPerOrder: 2,
  riskNote: "临时验收项目不面向真实客户，所有验收金额均会在结束后删除，不构成真实商业交易或收益展示。",
  evidenceNote: "仅用于 V4 自动化验收，无实际客户隐私或营收。", rightsDeclared: true,
};

async function cleanup() {
  const userIds = [ids.creator, ids.player, ids.other, ids.admin].filter(Boolean);
  await ignore(() => db.delete(settlementEntries).where(eq(settlementEntries.creatorId, ids.creator)));
  await ignore(() => db.delete(revenueShareRules).where(eq(revenueShareRules.creatorId, ids.creator)));
  if (orderIds.length) await ignore(() => db.delete(creatorOrders).where(inArray(creatorOrders.id, orderIds)));
  await ignore(() => db.delete(creatorOrders).where(eq(creatorOrders.creatorId, ids.creator)));
  if (threadIds.length) {
    await ignore(() => db.delete(interactionMessages).where(inArray(interactionMessages.threadId, threadIds)));
    await ignore(() => db.delete(interactionThreads).where(inArray(interactionThreads.id, threadIds)));
  }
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

async function completeOrder(title: string, budget: number) {
  const created = await post("economy.createOrder", { targetType: "opc", targetId: ids.opc, title, requirement: "需要一份可以逐项验收的服务样本，并明确交付内容、验收节点和平台外真实凭证记录。", budgetAmount: budget, source: "verify" }, "player");
  const id = value(created)?.id ?? 0;
  if (id) orderIds.push(id);
  if (!id) throw new Error(`order creation failed: ${JSON.stringify(created.body)}`);
  const confirmed = await post("economy.updateOrder", { id, status: "confirmed", agreedAmount: budget }, "creator");
  if (confirmed.status !== 200) throw new Error(`order confirmation failed: ${JSON.stringify(confirmed.body)}`);
  if ((await post("economy.updateOrder", { id, status: "in_delivery" }, "creator")).status !== 200) throw new Error("delivery start failed");
  if ((await post("economy.updateOrder", { id, status: "delivered" }, "creator")).status !== 200) throw new Error("acceptance submission failed");
  if ((await post("economy.updateMyOrder", { id, status: "completed" }, "player")).status !== 200) throw new Error("player acceptance failed");
  return id;
}

function ensure(name: string, condition: unknown, detail?: unknown) {
  checks[name] = Boolean(condition);
  if (!condition) throw new Error(`${name} failed${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
async function ok(name: string, result: Result) {
  ensure(name, result.status === 200, result.body);
  return value(result);
}
async function rejected(name: string, result: Result, status: number) {
  ensure(name, result.status === status, { status: result.status, body: result.body });
}
async function tableCount(table: any) {
  return (await db.select({ id: table.id }).from(table)).length;
}
async function remainingCount(table: any, column: any, values: number[]) {
  return values.length ? (await db.select({ id: table.id }).from(table).where(inArray(column, values))).length : 0;
}

let legacyBefore: Record<string, number> = {};
let thrown: unknown = null;
try {
  legacyBefore = {
    users: await tableCount(users),
    games: await tableCount(games),
    opcProjects: await tableCount(opcProjects),
    opcMilestones: await tableCount(opcMilestones),
    playSessions: await tableCount(playSessions),
  };
  for (const role of ["creator", "player", "other", "admin"] as const) {
    const unionId = `verify:economy:${run}:${role}`;
    const inserted = await db.insert(users).values({ unionId, name: `V4验收${role}`, role: role === "admin" ? "admin" : "user" }).$returningId();
    ids[role] = inserted[0].id;
    tokens[role] = await signSessionToken({ unionId, clientId: "verifier" });
  }
  ensure("fourTemporaryIdentities", Object.values(ids).slice(0, 4).every(id => id > 0));
  const publicRules = await ok("publicEconomyRules", await get("economy.rules"));
  ensure("nonCashDisclosure", publicRules.defaultDeveloperBps === 8000 && publicRules.disclosures.some((item: string) => item.includes("不可购买、充值、提现或兑换现金")));
  await rejected("anonymousPointsBlocked", await get("economy.myPoints"), 401);
  await rejected("nonAdminOverviewBlocked", await get("adminEconomy.overview", undefined, "player"), 403);
  await rejected("nonAdminRuleBlocked", await post("adminEconomy.setShareRule", { creatorId: ids.creator, developerBps: 7000, note: "越权修改规则" }, "player"), 403);

  const madeOpc = await post("opc.create", projectInput, "creator");
  ids.opc = value(madeOpc)?.id ?? 0;
  ensure("opcFixtureCreated", madeOpc.status === 200 && ids.opc > 0, madeOpc.body);
  const madeGame = await post("creator.createGame", {
    title: `V4QA-Game-${run}`,
    tagline: "验证真实试玩、积分与经营数据归属",
    description: "这是仅用于 V4 跨账号验收的临时公开游戏 fixture，验收后会按编号完整清理，不作为平台推荐或经营成果展示。",
    genre: "验收", tags: "V4QA", engine: "HTML5", episodeNo: 1, durationMinutes: 2,
    orientation: "any", controls: "触屏 / 鼠标", rightsDeclared: true,
  }, "creator");
  ids.game = value(madeGame)?.id ?? 0;
  ensure("gameFixtureCreated", madeGame.status === 200 && ids.game > 0, madeGame.body);
  const orderInput = {
    targetType: "opc", targetId: ids.opc, title: "V4QA 临时服务意向",
    requirement: "需要一份可以逐项验收的服务样本，并明确交付内容、验收节点和平台外真实凭证记录。",
    budgetAmount: 1000, source: "verify",
  };
  await rejected("draftOrderBlocked", await post("economy.createOrder", orderInput, "player"), 404);
  await rejected("draftThreadBlocked", await post("interaction.create", { targetType: "opc", targetId: ids.opc, title: "未公开项目话题", body: "未公开项目不应允许创建玩家话题。" }, "player"), 404);
  await ok("opcSubmitted", await post("opc.submit", { id: ids.opc }, "creator"));
  await ok("opcPublished", await post("admin.moderateOpc", { id: ids.opc, status: "published", note: "V4 临时验收公开" }, "admin"));
  const cover = await upload("v4qa-cover.png", readFileSync(new URL("../../db/seed-content/covers/weekly-escape.png", import.meta.url)), "image/png", { kind: "cover", gameId: String(ids.game) });
  const coverKey = cover.body?.asset?.key;
  if (coverKey) storageKeys.add(coverKey);
  ensure("realCoverUploaded", cover.status === 201 && Boolean(coverKey), cover.body);
  const html = Buffer.from("<!doctype html><html lang='zh-CN'><meta charset='utf-8'><title>V4QA</title><body><button id='complete'>完成验收试玩</button><script>document.querySelector('#complete').onclick=()=>parent.postMessage({type:'playseed:complete'},'*')</script></body></html>");
  const packageResult = await upload("v4qa-game.html", html, "text/html", { kind: "package", gameId: String(ids.game), version: "1.0.0", changelog: "V4 真实验收版本" });
  const packageKey = packageResult.body?.asset?.key;
  if (packageKey) storageKeys.add(packageKey);
  ensure("realGamePackageUploaded", packageResult.status === 201 && packageResult.body?.asset?.id > 0, packageResult.body);
  const fixtureVersions = await db.select().from(gameVersions).where(eq(gameVersions.gameId, ids.game));
  fixtureVersions.forEach(version => Object.values(version.manifest).forEach(key => storageKeys.add(key)));
  ensure("gameVersionManifestCreated", fixtureVersions.length === 1 && fixtureVersions[0].entryFile === "index.html");
  await ok("gameSubmitted", await post("creator.submitGame", { id: ids.game }, "creator"));
  await ok("gamePublished", await post("admin.moderateGame", { id: ids.game, status: "published", note: "V4 临时验收公开" }, "admin"));

  await rejected("selfGameOrderBlocked", await post("economy.createOrder", { ...orderInput, targetType: "game", targetId: ids.game }, "creator"), 400);
  await rejected("selfOpcOrderBlocked", await post("economy.createOrder", orderInput, "creator"), 400);
  await rejected("selfReviewBlocked", await post("player.review", { gameId: ids.game, rating: 5, comment: "创作者不能自我评价刷分" }, "creator"), 400);
  await rejected("selfGameThreadBlocked", await post("interaction.create", { targetType: "game", targetId: ids.game, title: "自有游戏话题", body: "自有内容不应允许发起玩家奖励话题。" }, "creator"), 400);
  await rejected("selfOpcThreadBlocked", await post("interaction.create", { targetType: "opc", targetId: ids.opc, title: "自有项目话题", body: "自有内容不应允许发起玩家奖励话题。" }, "creator"), 400);
  await rejected("fractionalBudgetBlocked", await post("economy.createOrder", { ...orderInput, budgetAmount: 10.5 }, "player"), 400);

  const anonSession = `v4qa_anon_${run}`;
  await ok("anonymousGameImpression", await post("tracking.impression", { gameId: ids.game, sessionId: anonSession, source: "verify_game" }));
  await ok("anonymousGameStart", await post("tracking.start", { gameId: ids.game, sessionId: anonSession, source: "verify_game" }));
  await ok("anonymousEffectivePlay", await post("tracking.event", { gameId: ids.game, sessionId: anonSession, source: "verify_game", type: "effective", durationSeconds: 30 }));
  await ok("anonymousCompletion", await post("tracking.event", { gameId: ids.game, sessionId: anonSession, source: "verify_game", type: "complete", durationSeconds: 40 }));
  const anonymousAward = await awardPoints({ userId: null, sourceKey: "effective_play", sourceId: ids.game, note: "匿名验收不应入账" });
  const anonymousLedger = await db.select().from(pointLedger).where(eq(pointLedger.sourceId, String(ids.game)));
  ensure("anonymousBehaviorHasNoPoints", !anonymousAward.awarded && anonymousAward.points === 0 && anonymousLedger.length === 0);
  const playerSession = `v4qa_player_${run}`;
  await ok("playerGameStart", await post("tracking.start", { gameId: ids.game, sessionId: playerSession, source: "verify_game" }, "player"));
  await ok("playerEffectivePlay", await post("tracking.event", { gameId: ids.game, sessionId: playerSession, source: "verify_game", type: "effective", durationSeconds: 30 }, "player"));
  await ok("playerHeartbeatIdempotent", await post("tracking.heartbeat", { gameId: ids.game, sessionId: playerSession, source: "verify_game", durationSeconds: 35 }, "player"));
  await ok("playerCompletion", await post("tracking.event", { gameId: ids.game, sessionId: playerSession, source: "verify_game", type: "complete", durationSeconds: 40 }, "player"));
  const concurrentReviews = await Promise.all(Array.from({ length: 6 }, (_, index) => post("player.review", { gameId: ids.game, rating: 5, comment: `真实试玩后的并发验收评价 ${index}` }, "player")));
  ensure("concurrentReviewRequestsSucceed", concurrentReviews.every(result => result.status === 200), concurrentReviews.map(result => result.body));
  ensure("concurrentReviewRewardedOnce", concurrentReviews.map(result => value(result)?.pointsAwarded).sort((a, b) => a - b).join(",") === "0,0,0,0,0,8", concurrentReviews.map(result => value(result)));
  const reviewLedger = await db.select().from(pointLedger).where(and(eq(pointLedger.userId, ids.player), eq(pointLedger.sourceKey, "review"), eq(pointLedger.sourceId, String(ids.game))));
  ensure("reviewUniqueSource", reviewLedger.length === 1 && reviewLedger[0].delta === 8 && reviewLedger[0].balanceAfter === 23);
  await ok("opcImpression", await post("opc.track", { projectId: ids.opc, sessionId: `v4qa_opc_${run}`, source: "verify_opc", type: "impression" }, "player"));

  const createdMain = await post("economy.createOrder", orderInput, "player");
  mainOrder = value(createdMain)?.id ?? 0;
  if (mainOrder) orderIds.push(mainOrder);
  ensure("mainOrderCreated", createdMain.status === 200 && mainOrder > 0, createdMain.body);
  await rejected("unacceptedOrderSettlementBlocked", await post("adminEconomy.recordSettlement", { orderId: mainOrder, grossReceipt: 1000, refundAmount: 0, externalReceiptRef: `V4QA-EARLY-${run}` }, "admin"), 400);
  const otherOrders = await ok("otherPlayerOrdersRead", await get("economy.myOrders", undefined, "other"));
  const otherCreatorOrders = await ok("otherCreatorOrdersRead", await get("economy.orders", undefined, "other"));
  ensure("crossAccountOrderReadsIsolated", !otherOrders.some((item: any) => item.id === mainOrder) && !otherCreatorOrders.some((item: any) => item.id === mainOrder));
  await rejected("crossCreatorUpdateBlocked", await post("economy.updateOrder", { id: mainOrder, status: "confirmed", agreedAmount: 1000 }, "other"), 404);
  await rejected("crossPlayerUpdateBlocked", await post("economy.updateMyOrder", { id: mainOrder, status: "cancelled" }, "other"), 404);
  await rejected("playerCannotCompleteInquiry", await post("economy.updateMyOrder", { id: mainOrder, status: "completed" }, "player"), 400);
  await rejected("creatorCannotSkipDelivery", await post("economy.updateOrder", { id: mainOrder, status: "delivered" }, "creator"), 400);
  await ok("creatorConfirmedAmount", await post("economy.updateOrder", { id: mainOrder, status: "confirmed", agreedAmount: 1000 }, "creator"));
  await rejected("playerCannotCompleteConfirmed", await post("economy.updateMyOrder", { id: mainOrder, status: "completed" }, "player"), 400);
  await rejected("creatorCannotSkipInDelivery", await post("economy.updateOrder", { id: mainOrder, status: "delivered" }, "creator"), 400);
  await ok("creatorStartedDelivery", await post("economy.updateOrder", { id: mainOrder, status: "in_delivery" }, "creator"));
  await rejected("playerCannotCancelInDelivery", await post("economy.updateMyOrder", { id: mainOrder, status: "cancelled" }, "player"), 400);
  await ok("creatorSubmittedAcceptance", await post("economy.updateOrder", { id: mainOrder, status: "delivered" }, "creator"));
  await rejected("otherCannotAcceptOrder", await post("economy.updateMyOrder", { id: mainOrder, status: "completed" }, "other"), 404);
  await ok("playerAcceptedMainOrder", await post("economy.updateMyOrder", { id: mainOrder, status: "completed" }, "player"));
  await rejected("completedOrderIsTerminal", await post("economy.updateOrder", { id: mainOrder, status: "in_delivery" }, "creator"), 400);
  await rejected("repeatedAcceptanceBlocked", await post("economy.updateMyOrder", { id: mainOrder, status: "completed" }, "player"), 400);

  const cancelledGame = await post("economy.createOrder", { ...orderInput, targetType: "game", targetId: ids.game, title: "V4QA 游戏定制取消意向" }, "player");
  const cancelledGameId = value(cancelledGame)?.id ?? 0;
  if (cancelledGameId) orderIds.push(cancelledGameId);
  ensure("gameOrderCreated", cancelledGame.status === 200 && cancelledGameId > 0, cancelledGame.body);
  await ok("earlyInquiryCancelled", await post("economy.updateMyOrder", { id: cancelledGameId, status: "cancelled" }, "player"));
  await rejected("cancelledOrderIsTerminal", await post("economy.updateOrder", { id: cancelledGameId, status: "confirmed", agreedAmount: 1000 }, "creator"), 400);

  const first = await ok("defaultSettlementRecorded", await post("adminEconomy.recordSettlement", {
    orderId: mainOrder, grossReceipt: 1001, refundAmount: 1, externalReceiptRef: `V4QA-RCPT-${run}-A`, period: "2026-12", note: "V4 临时外部回款凭证登记",
  }, "admin"));
  firstSettlement = first?.id ?? 0;
  ensure("defaultIntegerShare", firstSettlement > 0 && first.share.netReceipt === 1000 && first.share.developerBps === 8000 && first.share.developerAmount === 800 && first.share.platformAmount === 200, first);
  await rejected("refundAboveReceiptBlocked", await post("adminEconomy.recordSettlement", { orderId: mainOrder, grossReceipt: 100, refundAmount: 101, externalReceiptRef: `V4QA-BAD-${run}` }, "admin"), 400);
  const changedRule = await ok("shareRuleChanged", await post("adminEconomy.setShareRule", { creatorId: ids.creator, developerBps: 7500, note: "V4 验证之后账单使用 75% 规则" }, "admin"));
  const [firstSnapshot] = await db.select().from(settlementEntries).where(eq(settlementEntries.id, firstSettlement)).limit(1);
  ensure("historicalSnapshotSurvivesRuleChange", firstSnapshot?.developerBps === 8000 && firstSnapshot.developerAmount === 800 && firstSnapshot.platformAmount === 200 && firstSnapshot.ruleId === null);
  await ok("externalPayoutRegistered", await post("adminEconomy.markPaid", { id: firstSettlement, externalPayoutRef: `V4QA-PAYOUT-${run}-A` }, "admin"));
  await rejected("paidSettlementRewriteBlocked", await post("adminEconomy.recordSettlement", { orderId: mainOrder, grossReceipt: 2000, refundAmount: 0, externalReceiptRef: `V4QA-REWRITE-${run}` }, "admin"), 400);
  await rejected("paidSettlementVoidBlocked", await post("adminEconomy.voidSettlement", { id: firstSettlement, note: "已付款账单不能作废" }, "admin"), 400);
  await rejected("paidSettlementRepeatedPayoutBlocked", await post("adminEconomy.markPaid", { id: firstSettlement, externalPayoutRef: `V4QA-PAYOUT-${run}-B` }, "admin"), 400);

  secondOrder = await completeOrder("V4QA 第二笔真实交付验收", 2000);
  ensure("secondOrderCompleted", secondOrder > 0);
  const second = await ok("customRuleSettlementRecorded", await post("adminEconomy.recordSettlement", {
    orderId: secondOrder, grossReceipt: 1200, refundAmount: 200, externalReceiptRef: `V4QA-RCPT-${run}-B1`, period: "2026-12", note: "待作废的临时账单",
  }, "admin"));
  const secondSettlement = second?.id ?? 0;
  ensure("customIntegerShare", second.share.netReceipt === 1000 && second.share.developerBps === 7500 && second.share.developerAmount === 750 && second.share.platformAmount === 250, second);
  await ok("unpaidSettlementVoided", await post("adminEconomy.voidSettlement", { id: secondSettlement, note: "V4 验证外部凭证更正作废" }, "admin"));
  const reconfirmed = await ok("voidSettlementReconfirmed", await post("adminEconomy.recordSettlement", {
    orderId: secondOrder, grossReceipt: 2000, refundAmount: 0, externalReceiptRef: `V4QA-RCPT-${run}-B2`, period: "2026-12", note: "更正后的外部回款凭证",
  }, "admin"));
  ensure("reconfirmationRetainsAuditIdentity", reconfirmed.id === secondSettlement && reconfirmed.settlementNo === second.settlementNo && reconfirmed.share.netReceipt === 2000 && reconfirmed.share.developerAmount === 1500 && reconfirmed.share.platformAmount === 500, reconfirmed);
  const [secondSnapshot] = await db.select().from(settlementEntries).where(eq(settlementEntries.id, secondSettlement)).limit(1);
  ensure("newRuleSnapshotApplied", secondSnapshot?.ruleId === changedRule.id && secondSnapshot.developerBps === 7500 && secondSnapshot.status === "confirmed");

  const earnings = await ok("creatorEarningsReadback", await get("economy.earnings", undefined, "creator"));
  ensure("earningsTotals", earnings.activeRule?.developerBps === 7500 && earnings.totals.netReceipt === 3000 && earnings.totals.accruedDeveloperAmount === 2300 && earnings.totals.platformAmount === 700 && earnings.totals.paidDeveloperAmount === 800 && earnings.totals.unpaidDeveloperAmount === 1500, earnings.totals);
  const earningFirst = earnings.settlements.find((row: any) => row.settlement.id === firstSettlement);
  const earningSecond = earnings.settlements.find((row: any) => row.settlement.id === secondSettlement);
  ensure("creatorSnapshotsAndPaymentStates", earningFirst?.settlement.developerBps === 8000 && earningFirst.settlement.status === "paid" && earningFirst.settlement.externalPayoutRef === `V4QA-PAYOUT-${run}-A` && earningSecond?.settlement.developerBps === 7500 && earningSecond.settlement.status === "confirmed");
  ensure("ruleHistoryReadback", earnings.ruleHistory.length === 1 && earnings.ruleHistory[0].id === changedRule.id && earnings.ruleHistory[0].active === true);
  const adminOverview = await ok("adminEconomyReadback", await get("adminEconomy.overview", undefined, "admin"));
  ensure("adminOwnFixturesVisible", [mainOrder, secondOrder, cancelledGameId].every(id => adminOverview.orders.some((row: any) => row.id === id)) && [firstSettlement, secondSettlement].every(id => adminOverview.settlements.some((row: any) => row.settlement.id === id)));

  const createdThread = await post("interaction.create", { targetType: "opc", targetId: ids.opc, title: "V4QA 如何核对交付样本", body: "请问交付样本会包含哪些可逐项核对的内容，以及后续如何补充验收记录？" }, "player");
  mainThread = value(createdThread)?.id ?? 0;
  if (mainThread) threadIds.push(mainThread);
  ensure("playerThreadCreated", createdThread.status === 200 && mainThread > 0, createdThread.body);
  await rejected("anonymousReplyBlocked", await post("interaction.reply", { threadId: mainThread, body: "匿名回复不应通过" }), 401);
  await rejected("thirdPartyReplyBlocked", await post("interaction.reply", { threadId: mainThread, body: "第三者不能写入对话" }, "other"), 404);
  await rejected("thirdPartyResolveBlocked", await post("interaction.resolve", { threadId: mainThread }, "other"), 404);
  const visitorDetail = await ok("publicConversationRead", await get("interaction.detail", { id: mainThread }));
  ensure("visitorReadOnlyRole", visitorDetail.viewerRole === "visitor" && visitorDetail.messages.length === 1);
  await ok("creatorFirstReply", await post("interaction.reply", { threadId: mainThread, body: "会包含样本文件、逐项验收清单和交付记录，请按清单逐项核对。" }, "creator"));
  let detail = await ok("answeredStatusReadback", await get("interaction.detail", { id: mainThread }, "player"));
  ensure("creatorReplyChangedStatus", detail.thread.status === "answered" && detail.messages.length === 2);
  await ok("creatorSecondReply", await post("interaction.reply", { threadId: mainThread, body: "如有缺项，请直接指出对应条目；重复回复不会重复奖励积分。" }, "creator"));
  await ok("playerFollowupReply", await post("interaction.reply", { threadId: mainThread, body: "我会按样本、清单和记录三个部分逐项验收。" }, "player"));
  detail = await ok("playerReplyReopens", await get("interaction.detail", { id: mainThread }, "creator"));
  ensure("playerReplyChangedStatus", detail.thread.status === "open" && detail.messages.length === 4);
  await ok("participantResolved", await post("interaction.resolve", { threadId: mainThread }, "player"));
  detail = await ok("resolvedStatusReadback", await get("interaction.detail", { id: mainThread }));
  ensure("resolvedStatus", detail.thread.status === "resolved");
  await ok("replyAfterResolved", await post("interaction.reply", { threadId: mainThread, body: "补充说明：验收记录会保留具体版本和确认时间，便于后续复核。" }, "creator"));
  detail = await ok("resolvedConversationReopened", await get("interaction.detail", { id: mainThread }, "other"));
  ensure("reopenedAndFiveMessages", detail.thread.status === "answered" && detail.messages.length === 5 && detail.viewerRole === "visitor");
  const publicList = await ok("publicThreadList", await get("interaction.list", { targetType: "opc", targetId: ids.opc }));
  const playerThreads = await ok("playerThreadReadback", await get("interaction.mine", undefined, "player"));
  const inbox = await ok("creatorInboxReadback", await get("interaction.creatorInbox", undefined, "creator"));
  ensure("threadListsSynchronized", [publicList.threads, playerThreads, inbox].every(rows => rows.some((row: any) => row.id === mainThread && row.messageCount === 5 && row.status === "answered")));
  const replyRewards = await db.select().from(pointLedger).where(and(eq(pointLedger.userId, ids.creator), eq(pointLedger.sourceKey, "creator_reply"), eq(pointLedger.sourceId, String(mainThread))));
  ensure("firstCreatorReplyRewardedOnce", replyRewards.length === 1 && replyRewards[0].delta === 4);

  const playerPoints = await db.select().from(pointAccounts).where(eq(pointAccounts.userId, ids.player)).limit(1);
  const creatorPoints = await db.select().from(pointAccounts).where(eq(pointAccounts.userId, ids.creator)).limit(1);
  const playerLedger = await db.select().from(pointLedger).where(eq(pointLedger.userId, ids.player)).orderBy(asc(pointLedger.id));
  const creatorLedger = await db.select().from(pointLedger).where(eq(pointLedger.userId, ids.creator)).orderBy(asc(pointLedger.id));
  const consistent = (account: any, ledger: any[], expected: number) => account?.balance === expected && account.lifetimeEarned === expected && ledger.reduce((sum, row) => sum + row.delta, 0) === expected && ledger.at(-1)?.balanceAfter === expected;
  ensure("playerPointLedgerConsistent", consistent(playerPoints[0], playerLedger, 66), { account: playerPoints[0], ledger: playerLedger });
  ensure("creatorPointLedgerConsistent", consistent(creatorPoints[0], creatorLedger, 64), { account: creatorPoints[0], ledger: creatorLedger });
  const playerPointsApi = await ok("playerPointsApiReadback", await get("economy.myPoints", undefined, "player"));
  const creatorPointsApi = await ok("creatorPointsApiReadback", await get("economy.myPoints", undefined, "creator"));
  ensure("pointsApiMatchesDatabase", playerPointsApi.account.balance === 66 && playerPointsApi.account.lifetimeEarned === 66 && creatorPointsApi.account.balance === 64 && creatorPointsApi.account.lifetimeEarned === 64);
  ensure("orderRewardUniquePerSide", playerLedger.filter(row => row.sourceKey === "order_player").length === 2 && creatorLedger.filter(row => row.sourceKey === "order_creator").length === 2);

  const gameAnalytics = await ok("gameAnalyticsReadback", await get("economy.analytics", { days: 7, targetType: "game", targetId: ids.game }, "creator"));
  ensure("gameAnalyticsFacts", gameAnalytics.totals.clicks === 1 && gameAnalytics.totals.starts === 2 && gameAnalytics.totals.effective === 2 && gameAnalytics.totals.completions === 2 && gameAnalytics.totals.orders === 1 && gameAnalytics.totals.completedOrders === 0 && gameAnalytics.totals.interactions === 0 && gameAnalytics.totals.developerAmount === 0, gameAnalytics.totals);
  const today = new Date().toISOString().slice(0, 10);
  ensure("gameDailyAndSources", gameAnalytics.daily.length === 7 && gameAnalytics.daily.find((row: any) => row.date === today)?.starts === 2 && gameAnalytics.sources.some((row: any) => row.source === "verify_game" && row.clicks === 1 && row.starts === 2));
  const opcAnalytics = await ok("opcAnalyticsReadback", await get("economy.analytics", { days: 7, targetType: "opc", targetId: ids.opc }, "creator"));
  ensure("opcAnalyticsFacts", opcAnalytics.totals.clicks === 1 && opcAnalytics.totals.orders === 2 && opcAnalytics.totals.completedOrders === 2 && opcAnalytics.totals.interactions === 5 && opcAnalytics.totals.pendingReplies === 0 && opcAnalytics.totals.netReceipt === 3000 && opcAnalytics.totals.developerAmount === 2300 && opcAnalytics.totals.pointsEarned === 64, opcAnalytics.totals);
  ensure("opcDailyAndSources", opcAnalytics.daily.find((row: any) => row.date === today)?.interactions === 5 && opcAnalytics.sources.some((row: any) => row.source === "verify_opc" && row.clicks === 1));
  const allAnalytics = await ok("combinedAnalyticsReadback", await get("economy.analytics", { days: 30, targetType: "all" }, "creator"));
  ensure("combinedAnalyticsFacts", allAnalytics.totals.clicks === 2 && allAnalytics.totals.starts === 2 && allAnalytics.totals.orders === 3 && allAnalytics.totals.completedOrders === 2 && allAnalytics.totals.interactions === 5 && allAnalytics.totals.netReceipt === 3000 && allAnalytics.totals.developerAmount === 2300 && allAnalytics.byContent.length === 2, allAnalytics.totals);
  await rejected("crossOwnerAnalyticsBlocked", await get("economy.analytics", { days: 30, targetType: "opc", targetId: ids.opc }, "other"), 403);
  const emptyAnalytics = await ok("otherAnalyticsIsolated", await get("economy.analytics", { days: 30, targetType: "all" }, "other"));
  ensure("emptyAnalyticsHasNoFixtureLeak", emptyAnalytics.contents.length === 0 && Object.values(emptyAnalytics.totals).every(value => value === 0));

  const audits = await db.select().from(auditLogs).where(eq(auditLogs.actorId, ids.admin)).orderBy(asc(auditLogs.id));
  const notices = await db.select().from(notifications).where(inArray(notifications.userId, [ids.creator, ids.player]));
  ensure("settlementAuditTrail", ["share_rule.updated", "settlement.confirmed", "settlement.paid", "settlement.void", "settlement.reconfirmed"].every(action => audits.some(row => row.action === action)), audits.map(row => row.action));
  ensure("orderAndSettlementNotifications", notices.some(row => row.title.includes("已验收完成")) && notices.some(row => row.title.includes("已登记外部付款")) && notices.some(row => row.title.includes("已作废")) && notices.some(row => row.title.includes("分成规则已更新")));
} catch (error) {
  thrown = error;
  console.error(error);
  checks.unhandledFailure = false;
} finally {
  await cleanup();
  const userIds = [ids.creator, ids.player, ids.other, ids.admin].filter(Boolean);
  const remaining = {
    users: await remainingCount(users, users.id, userIds),
    games: ids.game ? (await db.select({ id: games.id }).from(games).where(eq(games.id, ids.game))).length : 0,
    gameVersions: ids.game ? (await db.select({ id: gameVersions.id }).from(gameVersions).where(eq(gameVersions.gameId, ids.game))).length : 0,
    fileAssets: await remainingCount(fileAssets, fileAssets.ownerId, userIds),
    opcProjects: ids.opc ? (await db.select({ id: opcProjects.id }).from(opcProjects).where(eq(opcProjects.id, ids.opc))).length : 0,
    orders: await remainingCount(creatorOrders, creatorOrders.id, orderIds),
    threads: await remainingCount(interactionThreads, interactionThreads.id, threadIds),
    messages: await remainingCount(interactionMessages, interactionMessages.threadId, threadIds),
    settlements: ids.creator ? (await db.select({ id: settlementEntries.id }).from(settlementEntries).where(eq(settlementEntries.creatorId, ids.creator))).length : 0,
    rules: ids.creator ? (await db.select({ id: revenueShareRules.id }).from(revenueShareRules).where(eq(revenueShareRules.creatorId, ids.creator))).length : 0,
    pointAccounts: await remainingCount(pointAccounts, pointAccounts.userId, userIds),
    pointLedger: await remainingCount(pointLedger, pointLedger.userId, userIds),
  };
  checks.testDataCleanup = Object.values(remaining).every(count => count === 0);
  const legacyAfter = {
    users: await tableCount(users), games: await tableCount(games), opcProjects: await tableCount(opcProjects),
    opcMilestones: await tableCount(opcMilestones), playSessions: await tableCount(playSessions),
  };
  checks.legacyDataPreserved = JSON.stringify(legacyBefore) === JSON.stringify(legacyAfter);
  const allPassed = Object.values(checks).every(Boolean) && !thrown;
  console.log(JSON.stringify({ checks, remaining, legacyBefore, legacyAfter, allPassed }, null, 2));
  process.exit(allPassed ? 0 : 1);
}
