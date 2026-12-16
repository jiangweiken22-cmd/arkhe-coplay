import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { getCatalogGame, getCatalogGames } from "./queries/catalog";
import { brandBriefs, contentItems, devlogs, favorites, playSessions, reviews, series, users } from "@db/schema";
import { signedUrls } from "./services/assets";

export const catalogRouter = createRouter({
  home: publicQuery.query(async () => {
    const db = getDb();
    const [all, seriesRows, sessions, content] = await Promise.all([
      getCatalogGames({ limit: 200 }),
      db.select().from(series).where(eq(series.status, "active")).orderBy(desc(series.updatedAt)).limit(12),
      db.select({ duration: playSessions.durationSeconds }).from(playSessions),
      db.select({ views: contentItems.views }).from(contentItems),
    ]);
    const covers = await signedUrls(seriesRows.map((item) => item.coverKey));
    const featured = all.filter((game) => game.featured);
    return {
      featured: (featured.length ? featured : [...all].sort((a, b) => b.heat - a.heat)).slice(0, 4),
      latest: all.slice(0, 8),
      trending: [...all].sort((a, b) => b.heat - a.heat).slice(0, 8),
      series: seriesRows.map((item) => ({
        ...item,
        coverUrl: item.coverKey ? covers.get(item.coverKey) ?? null : null,
        episodes: all.filter((game) => game.seriesId === item.id).length,
      })),
      stats: {
        games: all.filter((game) => game.contentKind === "game").length,
        applications: all.filter((game) => game.contentKind === "application").length,
        total: all.length,
        creators: new Set(all.map((game) => game.creatorId)).size,
        plays: sessions.length,
        playMinutes: Math.round(sessions.reduce((sum, item) => sum + item.duration, 0) / 60),
        contentViews: content.reduce((sum, item) => sum + item.views, 0),
      },
    };
  }),
  list: publicQuery.input(z.object({
    q: z.string().max(80).optional(),
    genre: z.string().max(50).optional(),
    kind: z.enum(["game", "application"]).optional(),
    sort: z.enum(["hot", "new", "rating"]).default("new"),
  })).query(({ input }) => getCatalogGames(input)),
  detail: publicQuery.input(z.object({ slug: z.string().min(1).max(120) })).query(async ({ ctx, input }) => {
    const game = await getCatalogGame(input.slug);
    if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "作品不存在或尚未上架" });
    const db = getDb();
    const [logRows, reviewRows, favorite] = await Promise.all([
      db.select().from(devlogs).where(and(eq(devlogs.gameId, game.id), eq(devlogs.status, "published"))).orderBy(desc(devlogs.createdAt)),
      db.select({ review: reviews, userName: users.name, avatar: users.avatar }).from(reviews)
        .leftJoin(users, eq(reviews.userId, users.id))
        .where(and(eq(reviews.gameId, game.id), eq(reviews.status, "visible"))).orderBy(desc(reviews.createdAt)).limit(50),
      ctx.user ? db.select().from(favorites).where(and(eq(favorites.gameId, game.id), eq(favorites.userId, ctx.user.id))).limit(1) : [],
    ]);
    const related = (await getCatalogGames({ limit: 200 })).filter((item) => item.id !== game.id && (item.seriesId === game.seriesId || item.genre === game.genre)).slice(0, 4);
    return { game, devlogs: logRows, reviews: reviewRows, related, isFavorite: favorite.length > 0 };
  }),
  series: publicQuery.query(async () => {
    const rows = await getDb().select().from(series).where(eq(series.status, "active")).orderBy(desc(series.updatedAt));
    const urls = await signedUrls(rows.map((item) => item.coverKey));
    const all = await getCatalogGames({ limit: 200 });
    return rows.map((item) => ({ ...item, coverUrl: item.coverKey ? urls.get(item.coverKey) ?? null : null, games: all.filter((game) => game.seriesId === item.id) }));
  }),
});

export const brandRouter = createRouter({
  submit: publicQuery.input(z.object({
    brandName: z.string().trim().min(2).max(100),
    contactName: z.string().trim().min(2).max(60),
    contactInfo: z.string().trim().min(5).max(160),
    title: z.string().trim().min(4).max(140),
    brief: z.string().trim().min(20).max(5000),
    targetAudience: z.string().trim().max(180).optional(),
    budgetRange: z.string().trim().max(60).optional(),
    desiredLaunchAt: z.date().optional(),
  })).mutation(async ({ input }) => {
    const [{ id }] = await getDb().insert(brandBriefs).values(input).returning({ id: brandBriefs.id });
    return { id, message: "需求已进入评审，我们会通过你留下的联系方式沟通。" };
  }),
});
