import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { complaints, favorites, gameEvents, games, notifications, playSessions, reviews } from "@db/schema";
import { getCatalogGames } from "./queries/catalog";
import { awardPoints } from "./services/points";

export const playerRouter = createRouter({
  library: authedQuery.query(async ({ ctx }) => {
    const db = getDb();
    const [favoriteRows, historyRows, notificationRows, reviewRows, shareRows] = await Promise.all([
      db.select().from(favorites).where(eq(favorites.userId, ctx.user.id)).orderBy(desc(favorites.createdAt)),
      db.select().from(playSessions).where(eq(playSessions.userId, ctx.user.id)).orderBy(desc(playSessions.lastActiveAt)).limit(50),
      db.select().from(notifications).where(eq(notifications.userId, ctx.user.id)).orderBy(desc(notifications.createdAt)).limit(30),
      db.select().from(reviews).where(eq(reviews.userId, ctx.user.id)).orderBy(desc(reviews.createdAt)),
      db.select().from(gameEvents).where(and(eq(gameEvents.userId, ctx.user.id), eq(gameEvents.type, "share"))).orderBy(desc(gameEvents.createdAt)),
    ]);
    const all = await getCatalogGames({ limit: 200 });
    const firstDate = (dates: Date[]) => dates.length ? new Date(Math.min(...dates.map(date => date.getTime()))) : null;
    const effective = historyRows.filter(item => item.effective);
    const achievements = [
      { id: "effective", title: "第一次认真体验", description: "完成一次至少 30 秒的有效体验", unlockedAt: firstDate(effective.map(item => item.lastActiveAt)) },
      { id: "complete", title: "完整体验官", description: "亲手完成一局游戏或一次应用任务", unlockedAt: firstDate(historyRows.filter(item => item.completed).map(item => item.lastActiveAt)) },
      { id: "explorer", title: "三分钟探险家", description: "有效体验 3 款不同作品", unlockedAt: new Set(effective.map(item => item.gameId)).size >= 3 ? firstDate(effective.map(item => item.lastActiveAt)) : null },
      { id: "curator", title: "选品眼光", description: "收藏 3 款想反复体验的作品", unlockedAt: favoriteRows.length >= 3 ? firstDate(favoriteRows.map(item => item.createdAt)) : null },
      { id: "critic", title: "直言不讳", description: "发布一条真实用户评价", unlockedAt: firstDate(reviewRows.map(item => item.createdAt)) },
      { id: "sharer", title: "好作品传播者", description: "主动分享一款游戏或应用", unlockedAt: firstDate(shareRows.map(item => item.createdAt)) },
    ];
    const activities = [
      ...historyRows.map(item => {
        const game = all.find(candidate => candidate.id === item.gameId);
        const isApplication = game?.contentKind === "application";
        return {
          id: `play-${item.id}`,
          kind: "play",
          title: `${isApplication ? "试用" : "试玩"}《${game?.title ?? "已下架作品"}》`,
          detail: item.completed ? (isApplication ? "完成一次应用任务" : "完成一局游戏") : item.effective ? `有效体验 ${item.durationSeconds} 秒` : `体验了 ${item.durationSeconds} 秒`,
          at: item.lastActiveAt,
          href: game ? `/game/${game.slug}` : null,
        };
      }),
      ...favoriteRows.map(item => ({ id: `favorite-${item.id}`, kind: "favorite", title: `收藏《${all.find(game => game.id === item.gameId)?.title ?? "已下架作品"}》`, detail: "加入作品收藏", at: item.createdAt, href: all.find(game => game.id === item.gameId) ? `/game/${all.find(game => game.id === item.gameId)?.slug}` : null })),
      ...shareRows.map(item => ({ id: `share-${item.id}`, kind: "share", title: `分享《${all.find(game => game.id === item.gameId)?.title ?? "作品"}》`, detail: "把值得体验的作品递给另一个人", at: item.createdAt, href: all.find(game => game.id === item.gameId) ? `/game/${all.find(game => game.id === item.gameId)?.slug}` : null })), 
    ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 20);
    return {
      favorites: all.filter((game) => favoriteRows.some((item) => item.gameId === game.id)),
      history: historyRows.map((session) => ({ ...session, game: all.find((game) => game.id === session.gameId) ?? null })),
      notifications: notificationRows,
      achievements,
      activities,
    };
  }),
  toggleFavorite: authedQuery.input(z.object({ gameId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [existing] = await db.select().from(favorites).where(and(eq(favorites.userId, ctx.user.id), eq(favorites.gameId, input.gameId))).limit(1);
    if (existing) {
      await db.delete(favorites).where(eq(favorites.id, existing.id));
      return { favorite: false };
    }
    const [game] = await db.select().from(games).where(and(eq(games.id, input.gameId), eq(games.status, "published"))).limit(1);
    if (!game) throw new TRPCError({ code: "NOT_FOUND" });
    await db.insert(favorites).values({ userId: ctx.user.id, gameId: input.gameId });
    return { favorite: true };
  }),
  review: authedQuery.input(z.object({
    gameId: z.number().int().positive(), rating: z.number().int().min(1).max(5), comment: z.string().trim().min(2).max(2000),
  })).mutation(async ({ ctx, input }) => {
    const [game] = await getDb().select().from(games).where(and(eq(games.id, input.gameId), eq(games.status, "published"))).limit(1);
    if (!game) throw new TRPCError({ code: "NOT_FOUND" });
    if (game.creatorId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "不能评价自己的作品并获取积分" });
    await getDb().insert(reviews).values({ ...input, userId: ctx.user.id }).onConflictDoUpdate({
      target: [reviews.userId, reviews.gameId],
      set: { rating: input.rating, comment: input.comment, status: "visible", updatedAt: new Date() },
    });
    const points = await awardPoints({ userId: ctx.user.id, sourceKey: "review", sourceId: game.id, note: `评价《${game.title}》` });
    return { ok: true, pointsAwarded: points.points };
  }),
  complain: authedQuery.input(z.object({
    gameId: z.number().int().positive(), reason: z.string().trim().min(2).max(80), detail: z.string().trim().min(10).max(3000),
  })).mutation(async ({ ctx, input }) => {
    const [{ id }] = await getDb().insert(complaints).values({ ...input, reporterId: ctx.user.id }).returning({ id: complaints.id });
    return { id };
  }),
  readNotification: authedQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await getDb().update(notifications).set({ read: true }).where(and(eq(notifications.id, input.id), eq(notifications.userId, ctx.user.id)));
    return { ok: true };
  }),
  readAllNotifications: authedQuery.mutation(async ({ ctx }) => {
    await getDb().update(notifications).set({ read: true }).where(eq(notifications.userId, ctx.user.id));
    return { ok: true };
  }),
  removeHistory: authedQuery.input(z.object({ ids: z.array(z.string().max(64)).min(1).max(50) })).mutation(async ({ ctx, input }) => {
    await getDb().delete(playSessions).where(and(eq(playSessions.userId, ctx.user.id), inArray(playSessions.id, input.ids)));
    return { ok: true };
  }),
});
