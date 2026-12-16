import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { gameEvents, games, playSessions } from "@db/schema";
import { awardPoints } from "./services/points";

const sessionSchema = z.string().regex(/^[a-zA-Z0-9_-]{8,64}$/);
const eventInput = z.object({
  gameId: z.number().int().positive(),
  sessionId: sessionSchema,
  source: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).default("direct"),
});

async function hasEvent(sessionId: string, type: "impression" | "start" | "effective" | "complete" | "replay" | "share" | "end") {
  const rows = await getDb().select({ id: gameEvents.id }).from(gameEvents).where(and(eq(gameEvents.sessionId, sessionId), eq(gameEvents.type, type))).limit(1);
  return rows.length > 0;
}

export const trackingRouter = createRouter({
  impression: publicQuery.input(eventInput).mutation(async ({ ctx, input }) => {
    if (await hasEvent(input.sessionId, "impression")) return { recorded: false };
    await getDb().insert(gameEvents).values({ ...input, userId: ctx.user?.id, type: "impression" });
    return { recorded: true };
  }),
  start: publicQuery.input(eventInput).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [game] = await db.select().from(games).where(and(eq(games.id, input.gameId), eq(games.status, "published"))).limit(1);
    if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "作品尚未开放体验" });
    await db.insert(playSessions).values({ id: input.sessionId, gameId: input.gameId, userId: ctx.user?.id, source: input.source })
      .onConflictDoUpdate({ target: playSessions.id, set: { lastActiveAt: new Date() } });
    if (await hasEvent(input.sessionId, "start")) return { recorded: false };
    await db.insert(gameEvents).values({ ...input, userId: ctx.user?.id, type: "start" });
    return { recorded: true };
  }),
  event: publicQuery.input(eventInput.extend({
    type: z.enum(["effective", "complete", "replay", "share", "end"]),
    durationSeconds: z.number().int().min(0).max(86400).default(0),
  })).mutation(async ({ ctx, input }) => {
    if (input.type === "effective" && input.durationSeconds < 30) throw new TRPCError({ code: "BAD_REQUEST", message: "有效体验至少持续 30 秒" });
    const db = getDb();
    const [session] = await db.select().from(playSessions).where(and(eq(playSessions.id, input.sessionId), eq(playSessions.gameId, input.gameId))).limit(1);
    if (input.type === "share" && !session) {
      if (await hasEvent(input.sessionId, "share")) return { recorded: false };
      await getDb().insert(gameEvents).values({ gameId: input.gameId, sessionId: input.sessionId, userId: ctx.user?.id, type: "share", source: input.source });
      return { recorded: true };
    }
    if (!session) throw new TRPCError({ code: "BAD_REQUEST", message: "请先启动体验" });
    if (await hasEvent(input.sessionId, input.type)) return { recorded: false };
    await db.insert(gameEvents).values({
      gameId: input.gameId, sessionId: input.sessionId, userId: ctx.user?.id ?? session.userId,
      type: input.type, source: input.source, durationSeconds: input.durationSeconds,
    });
    await db.update(playSessions).set({
      durationSeconds: Math.max(session.durationSeconds, input.durationSeconds),
      effective: session.effective || input.type === "effective" || input.durationSeconds >= 30,
      completed: session.completed || input.type === "complete",
      lastActiveAt: new Date(),
    }).where(eq(playSessions.id, input.sessionId));
    const rewardUserId = session.userId ?? ctx.user?.id;
    const rewards: Promise<unknown>[] = [];
    if (input.type === "effective" || input.durationSeconds >= 30) rewards.push(awardPoints({ userId: rewardUserId, sourceKey: "effective_play", sourceId: input.gameId, note: "完成 30 秒有效体验" }));
    if (input.type === "complete") rewards.push(awardPoints({ userId: rewardUserId, sourceKey: "complete", sourceId: input.gameId, note: "首次真实完成一局游戏或一次应用任务" }));
    await Promise.all(rewards);
    return { recorded: true };
  }),
  heartbeat: publicQuery.input(eventInput.extend({
    durationSeconds: z.number().int().min(0).max(86400),
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [session] = await db.select().from(playSessions).where(and(eq(playSessions.id, input.sessionId), eq(playSessions.gameId, input.gameId))).limit(1);
    if (!session) throw new TRPCError({ code: "BAD_REQUEST", message: "体验会话不存在" });
    await db.update(playSessions).set({
      durationSeconds: Math.max(session.durationSeconds, input.durationSeconds),
      effective: session.effective || input.durationSeconds >= 30,
      lastActiveAt: new Date(),
    }).where(eq(playSessions.id, input.sessionId));
    if (input.durationSeconds >= 30) await awardPoints({ userId: session.userId ?? ctx.user?.id, sourceKey: "effective_play", sourceId: input.gameId, note: "完成 30 秒有效体验" });
    return { ok: true };
  }),
});
