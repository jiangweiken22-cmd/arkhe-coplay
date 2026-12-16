import "dotenv/config";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { complaints, creatorProfiles, devlogs, favorites, gameEvents, games, gameVersions, playSessions, reviews, users } from "../../db/schema";

const fixturePath = "/tmp/playseed-v3-graphics-fixture.json";
const mode = process.argv[2] || "prepare";
const db = getDb();

type Fixture = { run: string; userId: number; gameIds: number[]; slugs: string[] };

async function removeFixture(fixture: Fixture) {
  const { userId, gameIds } = fixture;
  if (gameIds.length) {
    await db.delete(gameEvents).where(inArray(gameEvents.gameId, gameIds));
    await db.delete(playSessions).where(inArray(playSessions.gameId, gameIds));
    await db.delete(complaints).where(inArray(complaints.gameId, gameIds));
    await db.delete(reviews).where(inArray(reviews.gameId, gameIds));
    await db.delete(favorites).where(inArray(favorites.gameId, gameIds));
    await db.delete(devlogs).where(inArray(devlogs.gameId, gameIds));
    await db.delete(gameVersions).where(inArray(gameVersions.gameId, gameIds));
    await db.delete(games).where(inArray(games.id, gameIds));
  }
  await db.delete(creatorProfiles).where(eq(creatorProfiles.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
  const remainingGames = gameIds.length ? await db.select({ id: games.id }).from(games).where(inArray(games.id, gameIds)) : [];
  const remainingUsers = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (remainingGames.length || remainingUsers.length) throw new Error("图形验收临时数据未清理完整");
  if (existsSync(fixturePath)) unlinkSync(fixturePath);
  console.log(JSON.stringify({ cleaned: true, gameIds, userId, remainingGames: 0, remainingUsers: 0 }));
}

if (mode === "cleanup") {
  if (existsSync(fixturePath)) await removeFixture(JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture);
  else console.log(JSON.stringify({ cleaned: true, fixturePresent: false }));
  process.exit(0);
}

if (existsSync(fixturePath)) await removeFixture(JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture);
const run = Date.now().toString(36);
const [{ id: userId }] = await db.insert(users).values({ unionId: `verify:graphics:${run}`, name: "图形能力临时验收员", role: "user" }).$returningId();
await db.insert(creatorProfiles).values({ userId, handle: `graphics-${run}`, displayName: "图形能力临时验收员", bio: "仅用于浏览器能力反馈验收，验收后删除。", focus: "WebGPU / WebGL2" });
const definitions = [
  { engine: "WebGPU", slug: `verify-webgpu-${run}`, title: `图形验收 WebGPU ${run}` },
  { engine: "Three.js / WebGL2", slug: `verify-webgl2-${run}`, title: `图形验收 WebGL2 ${run}` },
];
const gameIds: number[] = [];
try {
  for (const definition of definitions) {
    const [{ id }] = await db.insert(games).values({
      creatorId: userId,
      slug: definition.slug,
      title: definition.title,
      tagline: "只验收图形标识和真实浏览器能力反馈，不提供可玩包。",
      description: "临时验收作品，用于确认卡片标识与详情页兼容提示和当前设备能力一致。验收结束后删除。",
      genre: "益智",
      tags: "验收,图形能力",
      engine: definition.engine,
      durationMinutes: 1,
      controls: "无需操作",
      status: "published",
      rightsDeclared: true,
      publishedAt: new Date(),
    }).$returningId();
    gameIds.push(id);
  }
  const fixture = { run, userId, gameIds, slugs: definitions.map(item => item.slug) };
  writeFileSync(fixturePath, JSON.stringify(fixture), { mode: 0o600 });
  console.log(JSON.stringify({ prepared: true, run, gameIds, slugs: fixture.slugs }));
  process.exit(0);
} catch (error) {
  await removeFixture({ run, userId, gameIds, slugs: definitions.map(item => item.slug) });
  throw error;
}
