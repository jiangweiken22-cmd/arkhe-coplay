import "dotenv/config";
import { readFile } from "node:fs/promises";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, playSessions, users } from "../../db/schema";

const file = new URL("../../db/migrations/0004_chilly_sabretooth.sql", import.meta.url);
const source = await readFile(file, "utf8");
const statements = source.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean);
if (statements.length !== 1 || !/^ALTER TABLE `games` ADD `content_kind` enum\('game','application'\) DEFAULT 'game' NOT NULL;$/i.test(statements[0])) {
  throw new Error(`Unexpected V6 migration: ${statements.join("\n")}`);
}
const db = getDb();
const counts = async () => ({
  users: (await db.select({ id: users.id }).from(users)).length,
  games: (await db.select({ id: games.id }).from(games)).length,
  sessions: (await db.select({ id: playSessions.id }).from(playSessions)).length,
  events: (await db.select({ id: gameEvents.id }).from(gameEvents)).length,
});
const before = await counts();
console.log(`before=${JSON.stringify(before)}`);
try {
  await db.execute(statements[0]);
  console.log("applied=games.content_kind");
} catch (error) {
  const code = (error as { cause?: { errno?: number; code?: string }; errno?: number; code?: string }).cause?.errno
    ?? (error as { errno?: number }).errno;
  const symbolic = (error as { cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
  if (code !== 1060 && symbolic !== "ER_DUP_FIELDNAME") throw error;
  console.log("already-present=games.content_kind");
}
const after = await counts();
if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Existing row counts changed: ${JSON.stringify(after)}`);
const rows = await db.select({ id: games.id, slug: games.slug, contentKind: games.contentKind }).from(games);
if (rows.length !== before.games || rows.some(row => row.contentKind !== "game")) throw new Error("Legacy content was not preserved as games");
console.log(`after=${JSON.stringify(after)}`);
console.log(`legacy-content=${JSON.stringify(rows)}`);
console.log("V6 additive content-kind migration applied or verified; no existing row was removed or rewritten.");
process.exit(0);
