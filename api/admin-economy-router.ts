import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { createRouter, adminQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  auditLogs,
  creatorOrders,
  creatorProfiles,
  games,
  notifications,
  revenueShareRules,
  settlementEntries,
  users,
} from "@db/schema";
import { calculateRevenueShare, DEFAULT_DEVELOPER_BPS } from "@contracts/economy";

async function audit(actorId: number, action: string, entityId: number | string, detail?: string) {
  await getDb().insert(auditLogs).values({ actorId, action, entityType: "creator_economy", entityId: String(entityId), detail });
}

export const adminEconomyRouter = createRouter({
  overview: adminQuery.query(async () => {
    const db = getDb();
    const [orderData, settlementData, rules, creators] = await Promise.all([
      db.select({ order: creatorOrders, buyerName: users.name, creatorName: creatorProfiles.displayName, gameTitle: games.title }).from(creatorOrders)
        .leftJoin(users, eq(creatorOrders.buyerId, users.id))
        .leftJoin(creatorProfiles, eq(creatorOrders.creatorId, creatorProfiles.userId))
        .leftJoin(games, eq(creatorOrders.gameId, games.id))
        .orderBy(desc(creatorOrders.updatedAt)).limit(200),
      db.select({ settlement: settlementEntries, orderNo: creatorOrders.orderNo, orderTitle: creatorOrders.title, creatorName: creatorProfiles.displayName }).from(settlementEntries)
        .innerJoin(creatorOrders, eq(settlementEntries.orderId, creatorOrders.id))
        .leftJoin(creatorProfiles, eq(settlementEntries.creatorId, creatorProfiles.userId))
        .orderBy(desc(settlementEntries.updatedAt)).limit(200),
      db.select().from(revenueShareRules).orderBy(desc(revenueShareRules.createdAt)).limit(200),
      db.select({ id: creatorProfiles.userId, displayName: creatorProfiles.displayName, handle: creatorProfiles.handle }).from(creatorProfiles).orderBy(creatorProfiles.displayName),
    ]);
    return {
      orders: orderData.map(row => ({ ...row.order, buyerName: row.buyerName ?? `玩家 ${row.order.buyerId}`, creatorName: row.creatorName ?? `创作者 ${row.order.creatorId}`, targetTitle: row.gameTitle ?? "作品已下架" })),
      settlements: settlementData,
      rules,
      creators,
      totals: {
        activeOrders: orderData.filter(row => !["completed", "cancelled"].includes(row.order.status)).length,
        completedWithoutSettlement: orderData.filter(row => row.order.status === "completed" && !settlementData.some(item => item.settlement.orderId === row.order.id && item.settlement.status !== "void")).length,
        unpaidDeveloperAmount: settlementData.filter(row => row.settlement.status === "confirmed").reduce((sum, row) => sum + row.settlement.developerAmount, 0),
        paidDeveloperAmount: settlementData.filter(row => row.settlement.status === "paid").reduce((sum, row) => sum + row.settlement.developerAmount, 0),
      },
    };
  }),

  setShareRule: adminQuery.input(z.object({
    creatorId: z.number().int().positive(),
    developerBps: z.number().int().min(0).max(10000),
    note: z.string().trim().min(4).max(500),
  })).mutation(async ({ ctx, input }) => {
    const [creator] = await getDb().select().from(creatorProfiles).where(eq(creatorProfiles.userId, input.creatorId)).limit(1);
    if (!creator) throw new TRPCError({ code: "NOT_FOUND", message: "创作者档案不存在" });
    const [{ id }] = getDb().transaction((tx) => {
      tx.update(revenueShareRules).set({ active: false }).where(eq(revenueShareRules.creatorId, input.creatorId)).run();
      return tx.insert(revenueShareRules).values({ creatorId: input.creatorId, developerBps: input.developerBps, platformBps: 10000 - input.developerBps, active: true, note: input.note, createdBy: ctx.user.id }).returning({ id: revenueShareRules.id }).all();
    });
    await getDb().insert(notifications).values({ userId: input.creatorId, title: "你的开发者分成规则已更新", content: `新规则：开发者 ${(input.developerBps / 100).toFixed(2)}%，平台 ${(100 - input.developerBps / 100).toFixed(2)}%。${input.note}。只适用于之后登记的分成账单，历史规则快照不变。`, link: "/studio/revenue" });
    await audit(ctx.user.id, "share_rule.updated", id, `${input.creatorId} / ${input.developerBps}`);
    return { id };
  }),

  recordSettlement: adminQuery.input(z.object({
    orderId: z.number().int().positive(),
    grossReceipt: z.number().int().min(0).max(100000000),
    refundAmount: z.number().int().min(0).max(100000000).default(0),
    externalReceiptRef: z.string().trim().min(2).max(160),
    period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    note: z.string().trim().max(2000).optional(),
  }).refine(input => input.refundAmount <= input.grossReceipt, {
    message: "退款不能超过外部回款",
    path: ["refundAmount"],
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [order] = await db.select().from(creatorOrders).where(eq(creatorOrders.id, input.orderId)).limit(1);
    if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
    if (order.status !== "completed") throw new TRPCError({ code: "BAD_REQUEST", message: "只有玩家已验收完成的订单才能登记分成" });
    const [existing] = await db.select().from(settlementEntries).where(eq(settlementEntries.orderId, order.id)).limit(1);
    if (existing?.status === "paid") throw new TRPCError({ code: "BAD_REQUEST", message: "已登记外部付款的账单不能直接改写，请先核查原始凭证" });
    const [rule] = await db.select().from(revenueShareRules).where(and(eq(revenueShareRules.creatorId, order.creatorId), eq(revenueShareRules.active, true))).orderBy(desc(revenueShareRules.createdAt)).limit(1);
    const share = calculateRevenueShare({ grossReceipt: input.grossReceipt, refundAmount: input.refundAmount, developerBps: rule?.developerBps ?? DEFAULT_DEVELOPER_BPS });
    const values = {
      creatorId: order.creatorId,
      ruleId: rule?.id ?? null,
      period: input.period ?? new Date().toISOString().slice(0, 7),
      grossReceipt: input.grossReceipt,
      refundAmount: input.refundAmount,
      netReceipt: share.netReceipt,
      developerBps: share.developerBps,
      developerAmount: share.developerAmount,
      platformAmount: share.platformAmount,
      status: "confirmed" as const,
      externalReceiptRef: input.externalReceiptRef,
      note: input.note,
      confirmedBy: ctx.user.id,
      confirmedAt: new Date(),
      paidAt: null,
      externalPayoutRef: null,
    };
    let settlementId = existing?.id;
    let settlementNo = existing?.settlementNo;
    if (existing) {
      await db.update(settlementEntries).set(values).where(eq(settlementEntries.id, existing.id));
    } else {
      settlementNo = `ST${Date.now().toString(36).toUpperCase()}${nanoid(5).toUpperCase()}`;
      const [{ id }] = await db.insert(settlementEntries).values({ ...values, settlementNo, orderId: order.id }).returning({ id: settlementEntries.id });
      settlementId = id;
    }
    await db.insert(notifications).values({ userId: order.creatorId, title: `订单 ${order.orderNo} 的分成账单已登记`, content: `外部净回款 ¥${share.netReceipt}，开发者分成 ¥${share.developerAmount}，平台分成 ¥${share.platformAmount}。当前为待外部付款状态，不代表平台已代收或已打款。`, link: "/studio/revenue" });
    await audit(ctx.user.id, existing ? "settlement.reconfirmed" : "settlement.confirmed", settlementId!, `${settlementNo} / ${input.externalReceiptRef}`);
    return { id: settlementId!, settlementNo: settlementNo!, share };
  }),

  markPaid: adminQuery.input(z.object({
    id: z.number().int().positive(),
    externalPayoutRef: z.string().trim().min(2).max(160),
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [settlement] = await db.select().from(settlementEntries).where(eq(settlementEntries.id, input.id)).limit(1);
    if (!settlement) throw new TRPCError({ code: "NOT_FOUND", message: "分成账单不存在" });
    if (settlement.status !== "confirmed") throw new TRPCError({ code: "BAD_REQUEST", message: "只有待外部付款的账单可以登记付款" });
    await db.update(settlementEntries).set({ status: "paid", externalPayoutRef: input.externalPayoutRef, paidAt: new Date() }).where(eq(settlementEntries.id, settlement.id));
    await db.insert(notifications).values({ userId: settlement.creatorId, title: `账单 ${settlement.settlementNo} 已登记外部付款`, content: `开发者分成 ¥${settlement.developerAmount} 的外部付款凭证已登记，凭证号：${input.externalPayoutRef}。平台未在站内划转资金。`, link: "/studio/revenue" });
    await audit(ctx.user.id, "settlement.paid", settlement.id, input.externalPayoutRef);
    return { ok: true };
  }),

  voidSettlement: adminQuery.input(z.object({ id: z.number().int().positive(), note: z.string().trim().min(4).max(2000) })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [settlement] = await db.select().from(settlementEntries).where(eq(settlementEntries.id, input.id)).limit(1);
    if (!settlement) throw new TRPCError({ code: "NOT_FOUND" });
    if (!["pending", "confirmed"].includes(settlement.status)) throw new TRPCError({ code: "BAD_REQUEST", message: "已付款或已作废账单不能再次作废" });
    await db.update(settlementEntries).set({ status: "void", note: input.note }).where(eq(settlementEntries.id, settlement.id));
    await db.insert(notifications).values({ userId: settlement.creatorId, title: `账单 ${settlement.settlementNo} 已作废`, content: `${input.note}。可依据更正后的外部凭证重新确认，历史审计记录保留。`, link: "/studio/revenue" });
    await audit(ctx.user.id, "settlement.void", settlement.id, input.note);
    return { ok: true };
  }),
});
