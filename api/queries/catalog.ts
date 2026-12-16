import { and, desc, eq, inArray, isNotNull, like, or } from "drizzle-orm";
import { getDb } from "./connection";
import { creatorProfiles, games, playSessions, reviews, series, users } from "@db/schema";
import { signedUrls } from "../services/assets";

export type CatalogOptions = { q?: string; genre?: string; kind?: "game" | "application"; sort?: "hot" | "new" | "rating"; limit?: number };

export async function getCatalogGames(options: CatalogOptions = {}) {
  const db = getDb();
  const conditions = [eq(games.status, "published"), isNotNull(games.currentVersionId)];
  if (options.q?.trim()) {
    const term = `%${options.q.trim().slice(0, 80)}%`;
    conditions.push(or(like(games.title, term), like(games.tagline, term), like(games.tags, term))!);
  }
  if (options.genre && options.genre !== "全部") conditions.push(eq(games.genre, options.genre));
  if (options.kind) conditions.push(eq(games.contentKind, options.kind));
  const rows = await db.select({
    game: games,
    creatorName: creatorProfiles.displayName,
    fallbackCreatorName: users.name,
    seriesTitle: series.title,
    characterName: series.characterName,
  }).from(games)
    .leftJoin(creatorProfiles, eq(games.creatorId, creatorProfiles.userId))
    .leftJoin(users, eq(games.creatorId, users.id))
    .leftJoin(series, eq(games.seriesId, series.id))
    .where(and(...conditions))
    .orderBy(desc(games.publishedAt), desc(games.createdAt))
    .limit(200);
  const ids = rows.map((row) => row.game.id);
  const [sessionRows, reviewRows, urls] = await Promise.all([
    ids.length ? db.select({ gameId: playSessions.gameId, duration: playSessions.durationSeconds, effective: playSessions.effective, completed: playSessions.completed }).from(playSessions).where(inArray(playSessions.gameId, ids)) : [],
    ids.length ? db.select({ gameId: reviews.gameId, rating: reviews.rating }).from(reviews).where(and(inArray(reviews.gameId, ids), eq(reviews.status, "visible"))) : [],
    signedUrls(rows.map((row) => row.game.coverKey)),
  ]);
  const result = rows.map((row) => {
    const sessions = sessionRows.filter((item) => item.gameId === row.game.id);
    const ratings = reviewRows.filter((item) => item.gameId === row.game.id);
    const plays = sessions.length;
    const effective = sessions.filter((item) => item.effective).length;
    const rating = ratings.length ? ratings.reduce((sum, item) => sum + item.rating, 0) / ratings.length : 0;
    return {
      ...row.game,
      creatorName: row.creatorName ?? row.fallbackCreatorName ?? "独立创作者",
      seriesTitle: row.seriesTitle,
      characterName: row.characterName,
      coverUrl: row.game.coverKey ? urls.get(row.game.coverKey) ?? null : null,
      plays,
      effectivePlays: effective,
      completions: sessions.filter((item) => item.completed).length,
      totalDuration: sessions.reduce((sum, item) => sum + item.duration, 0),
      rating: Math.round(rating * 10) / 10,
      reviewCount: ratings.length,
      heat: plays * 3 + effective * 5 + ratings.length * 8,
    };
  });
  if (options.sort === "hot") result.sort((a, b) => b.heat - a.heat || b.id - a.id);
  if (options.sort === "rating") result.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  return result.slice(0, options.limit ?? 60);
}

export async function getCatalogGame(slug: string) {
  const row = (await getCatalogGames({ limit: 200 })).find((game) => game.slug === slug);
  return row ?? null;
}
