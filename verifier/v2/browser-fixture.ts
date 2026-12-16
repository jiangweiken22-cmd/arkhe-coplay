import "dotenv/config";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { eq, inArray, or } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { storage } from "../../api/lib/storage";
import { auditLogs, brandBriefs, complaints, contentItems, creatorProfiles, devlogs, favorites, fileAssets, gameEvents, games, gameVersions, ipProjects, notifications, playSessions, projectMilestones, reviews, series, users } from "../../db/schema";

const fixturePath = "/tmp/playseed-browser-fixture.json";
const mode = process.argv[2] || "prepare";
const db = getDb();

async function cleanup() {
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as { userId: number; run: string };
  const userId = fixture.userId;
  const ownedGames = await db.select({ id: games.id }).from(games).where(eq(games.creatorId, userId));
  const ownedSeries = await db.select({ id: series.id }).from(series).where(eq(series.creatorId, userId));
  const gameIds = ownedGames.map(item => item.id);
  const seriesIds = ownedSeries.map(item => item.id);
  const versions = gameIds.length ? await db.select().from(gameVersions).where(inArray(gameVersions.gameId, gameIds)) : [];
  const assets = await db.select({ key: fileAssets.key }).from(fileAssets).where(eq(fileAssets.ownerId, userId));
  const keys = new Set(assets.map(item => item.key));
  versions.forEach(item => { keys.add(item.packageKey); Object.values(item.manifest).forEach(key => keys.add(key)); });
  const briefRows = seriesIds.length ? await db.select({ id: brandBriefs.id }).from(brandBriefs).where(or(eq(brandBriefs.ownerId, userId), inArray(brandBriefs.matchedSeriesId, seriesIds))) : await db.select({ id: brandBriefs.id }).from(brandBriefs).where(eq(brandBriefs.ownerId, userId));
  const briefIds = briefRows.map(item => item.id);
  await db.delete(auditLogs).where(eq(auditLogs.actorId, userId));
  await db.delete(notifications).where(eq(notifications.userId, userId));
  await db.delete(reviews).where(eq(reviews.userId, userId));
  await db.delete(favorites).where(eq(favorites.userId, userId));
  if (briefIds.length) {
    await db.delete(projectMilestones).where(inArray(projectMilestones.briefId, briefIds));
    await db.delete(brandBriefs).where(inArray(brandBriefs.id, briefIds));
  }
  await db.delete(contentItems).where(eq(contentItems.creatorId, userId));
  if (gameIds.length) {
    await db.delete(devlogs).where(inArray(devlogs.gameId, gameIds));
    await db.delete(complaints).where(inArray(complaints.gameId, gameIds));
    await db.delete(gameEvents).where(inArray(gameEvents.gameId, gameIds));
    await db.delete(playSessions).where(inArray(playSessions.gameId, gameIds));
    await db.delete(reviews).where(inArray(reviews.gameId, gameIds));
    await db.delete(favorites).where(inArray(favorites.gameId, gameIds));
    await db.delete(gameVersions).where(inArray(gameVersions.gameId, gameIds));
    await db.delete(games).where(inArray(games.id, gameIds));
  }
  await db.delete(ipProjects).where(eq(ipProjects.ownerId, userId));
  if (seriesIds.length) await db.delete(series).where(inArray(series.id, seriesIds));
  await db.delete(fileAssets).where(eq(fileAssets.ownerId, userId));
  await db.delete(creatorProfiles).where(eq(creatorProfiles.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
  for (const key of keys) await storage.deleteFile({ fileKey: key }).catch(() => undefined);
  unlinkSync(fixturePath);
  console.log(JSON.stringify({ cleaned: true, userId, gameIds, seriesIds, storageObjects: keys.size }));
}

if (mode === "cleanup") {
  await cleanup();
  process.exit(0);
}
const run = Date.now().toString(36);
const unionId = `verify:browser:${run}`;
const [{ id }] = await db.insert(users).values({ unionId, name: "浏览器验收管理员", role: "admin" }).$returningId();
const token = await signSessionToken({ unionId, clientId: "verifier" });
writeFileSync(fixturePath, JSON.stringify({ userId: id, unionId, token, run }), { mode: 0o600 });
console.log(JSON.stringify({ prepared: true, userId: id, run }));
process.exit(0);
