import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { publishPackage } from "../../api/services/package-service";
import { games, gameVersions } from "../../db/schema";

const here = path.dirname(fileURLToPath(import.meta.url));
const targetVersion = "1.0.1-playseed.1";
const db = getDb();
const [game] = await db.select().from(games).where(eq(games.slug, "rooftop-garden")).limit(1);
if (!game) throw new Error("rooftop-garden is not seeded");
const [current] = await db.select().from(gameVersions).where(eq(gameVersions.id, game.currentVersionId ?? 0)).limit(1);
if (!current) throw new Error("rooftop-garden has no current package");
if (current.version === targetVersion) {
  console.log(JSON.stringify({ slug: game.slug, gameId: game.id, versionId: current.id, version: current.version, skipped: true }));
  process.exit(0);
}
const bytes = await readFile(path.join(here, "../../db/seed-content/games/rooftop-garden.html"));
const result = await publishPackage({
  bytes,
  fileName: "rooftop-garden.html",
  ownerId: game.creatorId,
  gameId: game.id,
  version: targetVersion,
  changelog: "修复六日结算后 render 重新禁用复玩按钮并重新启用操作按钮的问题；保留 1.0.0 历史版本，真实结算与复玩事件逻辑不变。",
});
const history = await db.select({ id: gameVersions.id, version: gameVersions.version }).from(gameVersions).where(eq(gameVersions.gameId, game.id));
console.log(JSON.stringify({ slug: game.slug, gameId: game.id, ...result, version: targetVersion, history, skipped: false }, null, 2));
process.exit(0);
