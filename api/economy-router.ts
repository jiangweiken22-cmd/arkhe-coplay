import { z } from "zod";
import { and, desc, eq, gte, inArray, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { createRouter, authedQuery, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  auditLogs,
  creatorOrders,
  creatorProfiles,
  gameEvents,
  games,
  interactionMessages,
  interactionThreads,
  notifications,
  playSessions,
  pointAccounts,
  pointLedger,
  revenueShareRules,
  settlementEntries,
  users,
} from "@db/schema";
import {
  canTransitionOrder,
  DEFAULT_DEVELOPER_BPS,
  pointRuleDefinitions,
} from "@contracts/economy";
import { awardPoints } from "./services/points";

const targetTypeSchema = z.literal("game");
const orderStatusSchema = z.enum(["inquiry", "confirmed", "in_delivery", "delivered", "completed", "cancelled"]);

async function publishedTarget(targetId: number) {
  const [game] = await getDb().select().from(games).where(and(eq(games.id, targetId), eq(games.status, "published"))).limit(1);
  if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "作品不存在或尚未公开" });
  return { creatorId: game.creatorId, title: game.title, gameId: game.id };
}

async function orderRows(where?: SQL) {
  const rows = await getDb().select({
    order: creatorOrders,
    buyerName: users.name,
    creatorName: creatorProfiles.displayName,
    gameTitle: games.title,
    gameSlug: games.slug,
  }).from(creatorOrders)
    .leftJoin(users, eq(creatorOrders.buyerId, users.id))
    .leftJoin(creatorProfiles, eq(creatorOrders.creatorId, creatorProfiles.userId))
    .leftJoin(games, eq(creatorOrders.gameId, games.id))
    .where(where)
    .orderBy(desc(creatorOrders.updatedAt));
  return rows.map(row => ({
    ...row.order,
    buyerName: row.buyerName ?? `玩家 ${row.order.buyerId}`,
    creatorName: row.creatorName ?? `创作者 ${row.order.creatorId}`,
    targetType: "game" as const,
    targetTitle: row.gameTitle ?? "作品已下架",
    targetSlug: row.gameSlug ?? null,
  }));
}

async function recordAudit(actorId: number, action: string, entityId: number | string, detail?: string) {
  await getDb().insert(auditLogs).values({ actorId, action, entityType: "creator_economy", entityId: String(entityId), detail });
}

async function completeOrderRewards(order: typeof creatorOrders.$inferSelect, actorId: number) {
  await getDb().update(creatorOrders).set({ status: "completed", completedAt: new Date() }).where(eq(creatorOrders.id, order.id));
  await Promise.all([
    awardPoints({ userId: order.buyerId, sourceKey: "order_player", sourceId: order.id, note: `完成订单 ${order.orderNo} 的服务验收` }),
    awardPoints({ userId: order.creatorId, sourceKey: "order_creator", sourceId: order.id, note: `完成订单 ${order.orderNo} 的真实交付` }),
    getDb().insert(notifications).values({ userId: order.creatorId, title: `订单 ${order.orderNo} 已验收完成`, content: "玩家已确认交付结果。积分已按唯一订单来源入账；外部回款与分成仍由运营凭证登记为准。", link: "/studio/revenue" }),
    recordAudit(actorId, "order.completed", order.id, order.orderNo),
  ]);
}

export const economyRouter = createRouter({
  rules: publicQuery.query(() => ({
    defaultDeveloperBps: DEFAULT_DEVELOPER_BPS,
    pointRules: pointRuleDefinitions,
    disclosures: [
      "玩家游戏试玩继续免费；订单是服务或合作意向，不在页面内支付。",
      "分成只根据运营登记的外部真实回款计算，不由点击量或积分换算。",
      "积分是非现金激励，不可购买、充值、提现或兑换现金。",
    ],
  })),

  myPoints: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [account] = await db.select().from(pointAccounts).where(eq(pointAccounts.userId, ctx.user.id)).limit(1);
    const ledger = await db.select().from(pointLedger).where(eq(pointLedger.userId, ctx.user.id)).orderBy(desc(pointLedger.createdAt)).limit(100);
    return {
      account: account ?? { balance: 0, lifetimeEarned: 0, updatedAt: null },
      ledger,
      rules: pointRuleDefinitions,
    };
  }),

  createOrder: authedQuery.input(z.object({
    targetType: targetTypeSchema,
    targetId: z.number().int().positive(),
    title: z.string().trim().min(4).max(140),
    requirement: z.string().trim().min(20).max(5000),
    budgetAmount: z.number().int().min(0).max(100000000),
    source: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).default("detail"),
  })).mutation(async ({ ctx, input }) => {
    const target = await publishedTarget(input.targetId);
    if (target.creatorId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "不能给自己的内容创建订单" });
    const orderNo = `AC${Date.now().toString(36).toUpperCase()}${nanoid(5).toUpperCase()}`;
    const [{ id }] = await getDb().insert(creatorOrders).values({
      orderNo,
      creatorId: target.creatorId,
      buyerId: ctx.user.id,
      gameId: target.gameId,
      title: input.title,
      requirement: input.requirement,
      budgetAmount: input.budgetAmount,
      source: input.source,
    }).returning({ id: creatorOrders.id });
    await getDb().insert(notifications).values({
      userId: target.creatorId,
      title: `《${target.title}》收到新的服务意向`,
      content: `${ctx.user.name || "玩家"}提交了「${input.title}」，预算假设 ¥${input.budgetAmount}。请在线下沟通后确认需求与金额；页面未收取任何款项。`,
      link: "/studio/revenue",
    });
    await recordAudit(ctx.user.id, "order.created", id, orderNo);
    return { id, orderNo };
  }),

  myOrders: authedQuery.query(async ({ ctx }) => orderRows(eq(creatorOrders.buyerId, ctx.user.id))),

  updateMyOrder: authedQuery.input(z.object({
    id: z.number().int().positive(),
    status: z.enum(["completed", "cancelled"]),
  })).mutation(async ({ ctx, input }) => {
    const [order] = await getDb().select().from(creatorOrders).where(and(eq(creatorOrders.id, input.id), eq(creatorOrders.buyerId, ctx.user.id))).limit(1);
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在或不属于你" });
    if (!canTransitionOrder("player", order.status, input.status)) throw new TRPCError({ code: "BAD_REQUEST", message: `当前状态不能变更为 ${input.status}` });
    if (input.status === "completed") {
      await completeOrderRewards(order, ctx.user.id);
      return { ok: true };
    }
    await getDb().update(creatorOrders).set({ status: "cancelled" }).where(eq(creatorOrders.id, order.id));
    await getDb().insert(notifications).values({ userId: order.creatorId, title: `订单 ${order.orderNo} 已取消`, content: "玩家取消了尚未进入交付的服务意向。", link: "/studio/revenue" });
    await recordAudit(ctx.user.id, "order.cancelled", order.id, order.orderNo);
    return { ok: true };
  }),

  orders: authedQuery.query(async ({ ctx }) => orderRows(eq(creatorOrders.creatorId, ctx.user.id))),

  updateOrder: authedQuery.input(z.object({
    id: z.number().int().positive(),
    status: orderStatusSchema,
    agreedAmount: z.number().int().min(1).max(100000000).optional(),
  })).mutation(async ({ ctx, input }) => {
    const [order] = await getDb().select().from(creatorOrders).where(and(eq(creatorOrders.id, input.id), eq(creatorOrders.creatorId, ctx.user.id))).limit(1);
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在或你不拥有该订单" });
    if (!canTransitionOrder("creator", order.status, input.status)) throw new TRPCError({ code: "BAD_REQUEST", message: `当前状态不能变更为 ${input.status}` });
    const agreedAmount = input.status === "confirmed" ? input.agreedAmount ?? order.agreedAmount ?? order.budgetAmount : order.agreedAmount;
    if (input.status === "confirmed" && (!agreedAmount || agreedAmount <= 0)) throw new TRPCError({ code: "BAD_REQUEST", message: "确认需求前必须填写大于 0 的约定金额" });
    await getDb().update(creatorOrders).set({ status: input.status, agreedAmount }).where(eq(creatorOrders.id, order.id));
    await getDb().insert(notifications).values({
      userId: order.buyerId,
      title: `订单 ${order.orderNo} 状态已更新`,
      content: input.status === "confirmed" ? `创作者已确认需求，约定金额 ¥${agreedAmount}。请在线下确认交付与付款安排，平台未代收款项。` : input.status === "delivered" ? "创作者已提交交付，请验收真实结果后确认完成。" : `当前状态：${input.status}。`,
      link: "/interactions?tab=orders",
    });
    await recordAudit(ctx.user.id, `order.${input.status}`, order.id, agreedAmount ? `${order.orderNo} / ¥${agreedAmount}` : order.orderNo);
    return { ok: true };
  }),

  earnings: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [rules, rows] = await Promise.all([
      db.select().from(revenueShareRules).where(eq(revenueShareRules.creatorId, ctx.user.id)).orderBy(desc(revenueShareRules.active), desc(revenueShareRules.createdAt)),
      db.select({ settlement: settlementEntries, orderNo: creatorOrders.orderNo, orderTitle: creatorOrders.title }).from(settlementEntries)
        .innerJoin(creatorOrders, eq(settlementEntries.orderId, creatorOrders.id))
        .where(eq(settlementEntries.creatorId, ctx.user.id)).orderBy(desc(settlementEntries.updatedAt)),
    ]);
    const valid = rows.filter(row => row.settlement.status !== "void");
    const unpaid = valid.filter(row => row.settlement.status === "confirmed");
    const paid = valid.filter(row => row.settlement.status === "paid");
    const sum = (items: typeof valid, key: "netReceipt" | "developerAmount" | "platformAmount") => items.reduce((total, row) => total + row.settlement[key], 0);
    return {
      activeRule: rules.find(rule => rule.active) ?? null,
      defaultDeveloperBps: DEFAULT_DEVELOPER_BPS,
      ruleHistory: rules,
      settlements: rows,
      totals: {
        netReceipt: sum(valid, "netReceipt"),
        accruedDeveloperAmount: sum(valid, "developerAmount"),
        platformAmount: sum(valid, "platformAmount"),
        unpaidDeveloperAmount: sum(unpaid, "developerAmount"),
        paidDeveloperAmount: sum(paid, "developerAmount"),
      },
    };
  }),

  analytics: authedQuery.input(z.object({
    days: z.number().int().min(7).max(90).default(30),
    targetType: z.enum(["all", "game"]).default("all"),
    targetId: z.number().int().positive().optional(),
  })).query(async ({ ctx, input }) => {
    const db = getDb();
    const since = new Date(Date.now() - input.days * 86400000);
    const allGames = await db.select({ id: games.id, title: games.title, slug: games.slug, contentKind: games.contentKind }).from(games).where(eq(games.creatorId, ctx.user.id)).orderBy(desc(games.updatedAt));
    if (input.targetId && !allGames.some(item => item.id === input.targetId)) throw new TRPCError({ code: "FORBIDDEN", message: "不能查看其他创作者的作品数据" });
    const selectedGames = allGames.filter(item => !input.targetId || item.id === input.targetId);
    const gameIds = selectedGames.map(item => item.id);
    const [allOrders, allThreads] = await Promise.all([
      orderRows(eq(creatorOrders.creatorId, ctx.user.id)),
      db.select().from(interactionThreads).where(eq(interactionThreads.creatorId, ctx.user.id)).orderBy(desc(interactionThreads.lastMessageAt)),
    ]);
    const scopedOrdersAll = allOrders.filter(item => item.gameId !== null && gameIds.includes(item.gameId));
    const orders = scopedOrdersAll.filter(item => item.createdAt >= since);
    const scopedThreads = allThreads.filter(item => item.gameId !== null && gameIds.includes(item.gameId));
    const threadIds = scopedThreads.map(item => item.id);
    const [sessions, events, messages, settlementRows, pointRows] = await Promise.all([
      gameIds.length ? db.select().from(playSessions).where(and(inArray(playSessions.gameId, gameIds), gte(playSessions.startedAt, since))) : Promise.resolve([]),
      gameIds.length ? db.select().from(gameEvents).where(and(inArray(gameEvents.gameId, gameIds), gte(gameEvents.createdAt, since))) : Promise.resolve([]),
      threadIds.length ? db.select().from(interactionMessages).where(and(inArray(interactionMessages.threadId, threadIds), gte(interactionMessages.createdAt, since))) : Promise.resolve([]),
      db.select({ settlement: settlementEntries, order: creatorOrders }).from(settlementEntries).innerJoin(creatorOrders, eq(settlementEntries.orderId, creatorOrders.id)).where(and(eq(settlementEntries.creatorId, ctx.user.id), gte(settlementEntries.confirmedAt, since))),
      db.select().from(pointLedger).where(and(eq(pointLedger.userId, ctx.user.id), gte(pointLedger.createdAt, since))),
    ]);
    const scopedSettlements = settlementRows.filter(row => row.order.gameId !== null && gameIds.includes(row.order.gameId) && ["confirmed", "paid"].includes(row.settlement.status));
    const dailyMap = new Map<string, { date: string; clicks: number; starts: number; orders: number; interactions: number }>();
    for (let index = input.days - 1; index >= 0; index--) {
      const date = new Date(Date.now() - index * 86400000).toISOString().slice(0, 10);
      dailyMap.set(date, { date, clicks: 0, starts: 0, orders: 0, interactions: 0 });
    }
    const addDaily = (date: Date, key: "clicks" | "starts" | "orders" | "interactions") => {
      const day = dailyMap.get(date.toISOString().slice(0, 10));
      if (day) day[key]++;
    };
    events.filter(item => item.type === "impression").forEach(item => addDaily(item.createdAt, "clicks"));
    sessions.forEach(item => addDaily(item.startedAt, "starts"));
    orders.forEach(item => addDaily(item.createdAt, "orders"));
    messages.forEach(item => addDaily(item.createdAt, "interactions"));
    const sourceMap = new Map<string, { source: string; clicks: number; starts: number }>();
    const addSource = (source: string, key: "clicks" | "starts") => {
      const current = sourceMap.get(source) ?? { source, clicks: 0, starts: 0 };
      current[key]++;
      sourceMap.set(source, current);
    };
    events.filter(item => item.type === "impression").forEach(item => addSource(item.source, "clicks"));
    sessions.forEach(item => addSource(item.source, "starts"));
    const byContent = selectedGames.map(content => {
      const ownSessions = sessions.filter(item => item.gameId === content.id);
      const ownOrders = orders.filter(item => item.gameId === content.id);
      const ownThreadIds = scopedThreads.filter(item => item.gameId === content.id).map(item => item.id);
      const ownSettlements = scopedSettlements.filter(item => item.order.gameId === content.id);
      return {
        targetType: "game" as const,
        targetId: content.id,
        title: content.title,
        slug: content.slug,
        contentKind: content.contentKind,
        clicks: events.filter(item => item.gameId === content.id && item.type === "impression").length,
        starts: ownSessions.length,
        effective: ownSessions.filter(item => item.effective).length,
        orders: ownOrders.length,
        interactions: messages.filter(item => ownThreadIds.includes(item.threadId)).length,
        developerAmount: ownSettlements.reduce((sum, item) => sum + item.settlement.developerAmount, 0),
      };
    });
    return {
      totals: {
        clicks: events.filter(item => item.type === "impression").length,
        starts: sessions.length,
        effective: sessions.filter(item => item.effective).length,
        completions: sessions.filter(item => item.completed).length,
        orders: orders.length,
        completedOrders: orders.filter(item => item.status === "completed").length,
        interactions: messages.length,
        pendingReplies: scopedThreads.filter(item => item.status === "open").length,
        netReceipt: scopedSettlements.reduce((sum, item) => sum + item.settlement.netReceipt, 0),
        developerAmount: scopedSettlements.reduce((sum, item) => sum + item.settlement.developerAmount, 0),
        pointsEarned: pointRows.reduce((sum, item) => sum + item.delta, 0),
      },
      daily: [...dailyMap.values()],
      sources: [...sourceMap.values()].sort((a, b) => b.clicks + b.starts - a.clicks - a.starts),
      byContent: byContent.sort((a, b) => b.clicks + b.orders + b.interactions - a.clicks - a.orders - a.interactions),
      contents: allGames.map(item => ({ ...item, targetType: "game" as const })),
      recentOrders: orders.slice(0, 6),
    };
  }),
});
