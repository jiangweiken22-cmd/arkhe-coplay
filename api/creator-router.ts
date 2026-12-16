import { z } from "zod";
import { and, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { brandBriefs, contentItems, creatorProfiles, devlogs, gameEvents, games, gameVersions, playSessions, projectMilestones, series } from "@db/schema";
import { signedUrls } from "./services/assets";

const gameInput = z.object({
  contentKind: z.enum(["game", "application"]).default("game"),
  title: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(4).max(180),
  description: z.string().trim().min(20).max(8000),
  genre: z.string().trim().min(1).max(50),
  tags: z.string().trim().max(240).default(""),
  engine: z.string().trim().min(2).max(60).default("HTML5"),
  seriesId: z.number().int().positive().nullable().optional(),
  episodeNo: z.number().int().min(1).max(999).default(1),
  durationMinutes: z.number().int().min(1).max(120).default(5),
  orientation: z.enum(["any", "portrait", "landscape"]).default("any"),
  controls: z.string().trim().min(2).max(240).default("触屏 / 鼠标"),
  rightsDeclared: z.boolean().refine((value) => value, "请确认素材与权属声明"),
});

async function ensureProfile(user: { id: number; name: string | null }) {
  const db = getDb();
  const [existing] = await db.select().from(creatorProfiles).where(eq(creatorProfiles.userId, user.id)).limit(1);
  if (existing) return existing;
  await db.insert(creatorProfiles).values({ userId: user.id, handle: `creator-${user.id}`, displayName: user.name || `创作者 ${user.id}` });
  const [created] = await db.select().from(creatorProfiles).where(eq(creatorProfiles.userId, user.id)).limit(1);
  return created;
}

async function assertGameOwner(gameId: number, userId: number) {
  const [game] = await getDb().select().from(games).where(and(eq(games.id, gameId), eq(games.creatorId, userId))).limit(1);
  if (!game) throw new TRPCError({ code: "FORBIDDEN", message: "无权操作该作品" });
  return game;
}

async function assertSeriesOwner(seriesId: number, userId: number) {
  const [item] = await getDb().select().from(series).where(and(eq(series.id, seriesId), eq(series.creatorId, userId))).limit(1);
  if (!item) throw new TRPCError({ code: "FORBIDDEN", message: "无权使用该系列" });
}

function slugify(title: string) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "play";
  return `${base}-${nanoid(7).toLowerCase()}`;
}

export const creatorRouter = createRouter({
  dashboard: authedQuery.query(async ({ ctx }) => {
    await ensureProfile(ctx.user);
    const db = getDb();
    const rows = await db.select().from(games).where(eq(games.creatorId, ctx.user.id)).orderBy(desc(games.updatedAt));
    const ids = rows.map((game) => game.id);
    const sessions = ids.length ? await db.select().from(playSessions).where(inArray(playSessions.gameId, ids)) : [];
    const urls = await signedUrls(rows.map((game) => game.coverKey));
    const gamesWithStats = rows.map((game) => {
      const own = sessions.filter((session) => session.gameId === game.id);
      return { ...game, coverUrl: game.coverKey ? urls.get(game.coverKey) ?? null : null, plays: own.length, effectivePlays: own.filter((item) => item.effective).length, avgDuration: own.length ? Math.round(own.reduce((sum, item) => sum + item.durationSeconds, 0) / own.length) : 0 };
    });
    return {
      profile: await ensureProfile(ctx.user),
      games: gamesWithStats,
      counts: {
        total: rows.length,
        published: rows.filter((game) => game.status === "published").length,
        pending: rows.filter((game) => game.status === "pending").length,
        plays: sessions.length,
        effectiveRate: sessions.length ? Math.round(sessions.filter((item) => item.effective).length / sessions.length * 100) : 0,
      },
    };
  }),
  createGame: authedQuery.input(gameInput).mutation(async ({ ctx, input }) => {
    if (input.seriesId) await assertSeriesOwner(input.seriesId, ctx.user.id);
    await ensureProfile(ctx.user);
    const [{ id }] = await getDb().insert(games).values({ ...input, creatorId: ctx.user.id, slug: slugify(input.title) }).returning({ id: games.id });
    return { id };
  }),
  updateGame: authedQuery.input(gameInput.partial({ rightsDeclared: true }).extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await assertGameOwner(input.id, ctx.user.id);
    if (input.seriesId) await assertSeriesOwner(input.seriesId, ctx.user.id);
    const { id, ...values } = input;
    await getDb().update(games).set(values).where(eq(games.id, id));
    return { ok: true };
  }),
  archiveGame: authedQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    await assertGameOwner(input.id, ctx.user.id);
    await getDb().update(games).set({ status: "archived" }).where(eq(games.id, input.id));
    return { ok: true };
  }),
  submitGame: authedQuery.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const game = await assertGameOwner(input.id, ctx.user.id);
    if (!game.currentVersionId) throw new TRPCError({ code: "BAD_REQUEST", message: `请先上传可运行的${game.contentKind === "application" ? "应用" : "游戏"}包` });
    if (!game.coverKey) throw new TRPCError({ code: "BAD_REQUEST", message: "请先上传作品封面" });
    if (!game.rightsDeclared) throw new TRPCError({ code: "BAD_REQUEST", message: "请完成权属声明" });
    await getDb().update(games).set({ status: "pending", moderationNote: null }).where(eq(games.id, input.id));
    return { ok: true };
  }),
  versions: authedQuery.input(z.object({ gameId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    await assertGameOwner(input.gameId, ctx.user.id);
    return getDb().select({ id: gameVersions.id, version: gameVersions.version, entryFile: gameVersions.entryFile, sizeBytes: gameVersions.sizeBytes, changelog: gameVersions.changelog, createdAt: gameVersions.createdAt }).from(gameVersions).where(eq(gameVersions.gameId, input.gameId)).orderBy(desc(gameVersions.createdAt));
  }),
  mySeries: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb().select().from(series).where(eq(series.creatorId, ctx.user.id)).orderBy(desc(series.updatedAt));
    const urls = await signedUrls(rows.map((item) => item.coverKey));
    return rows.map((item) => ({ ...item, coverUrl: item.coverKey ? urls.get(item.coverKey) ?? null : null }));
  }),
  createSeries: authedQuery.input(z.object({
    title: z.string().trim().min(2).max(100), characterName: z.string().trim().max(80).optional(),
    logline: z.string().trim().min(4).max(240), description: z.string().trim().max(5000).optional(),
  })).mutation(async ({ ctx, input }) => {
    await ensureProfile(ctx.user);
    const [{ id }] = await getDb().insert(series).values({ ...input, creatorId: ctx.user.id, slug: slugify(input.title) }).returning({ id: series.id });
    return { id };
  }),
  updateSeries: authedQuery.input(z.object({
    id: z.number().int().positive(), title: z.string().trim().min(2).max(100).optional(), characterName: z.string().trim().max(80).optional(),
    logline: z.string().trim().min(4).max(240).optional(), description: z.string().trim().max(5000).optional(), coverKey: z.string().max(512).optional(),
  })).mutation(async ({ ctx, input }) => {
    await assertSeriesOwner(input.id, ctx.user.id);
    const { id, ...values } = input;
    await getDb().update(series).set(values).where(eq(series.id, id));
    return { ok: true };
  }),
  createDevlog: authedQuery.input(z.object({
    gameId: z.number().int().positive(), title: z.string().trim().min(2).max(140), content: z.string().trim().min(10).max(12000), status: z.enum(["draft", "published"]).default("draft"),
  })).mutation(async ({ ctx, input }) => {
    await assertGameOwner(input.gameId, ctx.user.id);
    const [{ id }] = await getDb().insert(devlogs).values(input).returning({ id: devlogs.id });
    return { id };
  }),
  myDevlogs: authedQuery.query(async ({ ctx }) => {
    return getDb().select({ devlog: devlogs, gameTitle: games.title }).from(devlogs).innerJoin(games, eq(devlogs.gameId, games.id)).where(eq(games.creatorId, ctx.user.id)).orderBy(desc(devlogs.createdAt));
  }),
  updateDevlog: authedQuery.input(z.object({
    id: z.number().int().positive(), title: z.string().trim().min(2).max(140).optional(), content: z.string().trim().min(10).max(12000).optional(), status: z.enum(["draft", "published"]).optional(),
  })).mutation(async ({ ctx, input }) => {
    const [row] = await getDb().select({ gameId: devlogs.gameId }).from(devlogs).innerJoin(games, eq(devlogs.gameId, games.id)).where(and(eq(devlogs.id, input.id), eq(games.creatorId, ctx.user.id))).limit(1);
    if (!row) throw new TRPCError({ code: "FORBIDDEN" });
    const { id, ...values } = input;
    await getDb().update(devlogs).set(values).where(eq(devlogs.id, id));
    return { ok: true };
  }),
  myContent: authedQuery.query(async ({ ctx }) => {
    return getDb().select({ item: contentItems, gameTitle: games.title, seriesTitle: series.title }).from(contentItems)
      .leftJoin(games, eq(contentItems.gameId, games.id)).leftJoin(series, eq(contentItems.seriesId, series.id))
      .where(eq(contentItems.creatorId, ctx.user.id)).orderBy(desc(contentItems.updatedAt));
  }),
  saveContent: authedQuery.input(z.object({
    id: z.number().int().positive().optional(), gameId: z.number().int().positive().nullable().optional(), seriesId: z.number().int().positive().nullable().optional(),
    title: z.string().trim().min(2).max(140), format: z.enum(["script", "video", "post"]).default("video"), channel: z.enum(["douyin", "bilibili", "xiaohongshu", "other"]),
    status: z.enum(["idea", "script", "editing", "review", "published", "analyzed"]).default("idea"), script: z.string().max(20000).optional(),
    assetKey: z.string().max(512).optional(), publishUrl: z.string().url().max(1000).or(z.literal("")).optional(), publishedAt: z.date().optional(),
    views: z.number().int().min(0).max(2000000000).default(0), likes: z.number().int().min(0).max(2000000000).default(0), shares: z.number().int().min(0).max(2000000000).default(0),
  })).mutation(async ({ ctx, input }) => {
    if (input.gameId) await assertGameOwner(input.gameId, ctx.user.id);
    if (input.seriesId) await assertSeriesOwner(input.seriesId, ctx.user.id);
    const { id, ...values } = input;
    if (id) {
      const [existing] = await getDb().select().from(contentItems).where(and(eq(contentItems.id, id), eq(contentItems.creatorId, ctx.user.id))).limit(1);
      if (!existing) throw new TRPCError({ code: "FORBIDDEN" });
      await getDb().update(contentItems).set(values).where(eq(contentItems.id, id));
      return { id };
    }
    const [{ id: createdId }] = await getDb().insert(contentItems).values({ ...values, creatorId: ctx.user.id }).returning({ id: contentItems.id });
    return { id: createdId };
  }),
  analytics: authedQuery.input(z.object({ gameId: z.number().int().positive().optional(), days: z.number().int().min(7).max(90).default(30) })).query(async ({ ctx, input }) => {
    const owned = await getDb().select({ id: games.id, title: games.title }).from(games).where(eq(games.creatorId, ctx.user.id));
    const ids = input.gameId ? owned.filter((game) => game.id === input.gameId).map((game) => game.id) : owned.map((game) => game.id);
    if (input.gameId && !ids.length) throw new TRPCError({ code: "FORBIDDEN" });
    if (!ids.length) return { totals: { impressions: 0, starts: 0, effective: 0, completions: 0, shares: 0, avgDuration: 0 }, daily: [], sources: [], byGame: [] };
    const since = new Date(Date.now() - input.days * 86400000);
    const [sessions, events] = await Promise.all([
      getDb().select().from(playSessions).where(and(inArray(playSessions.gameId, ids), gte(playSessions.startedAt, since))),
      getDb().select().from(gameEvents).where(and(inArray(gameEvents.gameId, ids), gte(gameEvents.createdAt, since))),
    ]);
    const dayMap = new Map<string, { date: string; starts: number; effective: number; completions: number }>();
    for (let i = input.days - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dayMap.set(date, { date, starts: 0, effective: 0, completions: 0 });
    }
    sessions.forEach((session) => {
      const key = session.startedAt.toISOString().slice(0, 10);
      const day = dayMap.get(key);
      if (day) { day.starts++; if (session.effective) day.effective++; if (session.completed) day.completions++; }
    });
    const sourceMap = new Map<string, number>();
    sessions.forEach((session) => sourceMap.set(session.source, (sourceMap.get(session.source) ?? 0) + 1));
    return {
      totals: { impressions: events.filter((event) => event.type === "impression").length, starts: sessions.length, effective: sessions.filter((item) => item.effective).length, completions: sessions.filter((item) => item.completed).length, shares: events.filter((event) => event.type === "share").length, avgDuration: sessions.length ? Math.round(sessions.reduce((sum, item) => sum + item.durationSeconds, 0) / sessions.length) : 0 },
      daily: [...dayMap.values()],
      sources: [...sourceMap.entries()].map(([source, starts]) => ({ source, starts })).sort((a, b) => b.starts - a.starts),
      byGame: owned.filter((game) => ids.includes(game.id)).map((game) => { const own = sessions.filter((item) => item.gameId === game.id); return { ...game, starts: own.length, effective: own.filter((item) => item.effective).length, completions: own.filter((item) => item.completed).length }; }),
    };
  }),
  collaborations: authedQuery.query(async ({ ctx }) => {
    const rows = await getDb().select({ brief: brandBriefs, seriesTitle: series.title }).from(brandBriefs).innerJoin(series, eq(brandBriefs.matchedSeriesId, series.id)).where(and(eq(series.creatorId, ctx.user.id), ne(brandBriefs.status, "submitted"), ne(brandBriefs.status, "review"))).orderBy(desc(brandBriefs.updatedAt));
    const ids = rows.map((row) => row.brief.id);
    const milestones = ids.length ? await getDb().select().from(projectMilestones).where(inArray(projectMilestones.briefId, ids)).orderBy(projectMilestones.sortOrder) : [];
    return rows.map((row) => ({ id: row.brief.id, brandName: row.brief.brandName, title: row.brief.title, brief: row.brief.brief, status: row.brief.status, seriesTitle: row.seriesTitle, deliveryNotes: row.brief.deliveryNotes, milestones: milestones.filter((item) => item.briefId === row.brief.id) }));
  }),
});
