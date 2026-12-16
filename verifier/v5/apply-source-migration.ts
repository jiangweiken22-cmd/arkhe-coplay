import "dotenv/config";
import { readFile } from "node:fs/promises";
import { getDb } from "../../api/queries/connection";
import { games, opcMilestones, opcProjects, playSessions, users } from "../../db/schema";

const expectedColumns = ["source_type", "source_url", "source_license", "source_author", "source_commit"];
const file = new URL("../../db/migrations/0003_thick_whirlwind.sql", import.meta.url);
const source = await readFile(file, "utf8");
const statements = source.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean);
if (statements.length !== expectedColumns.length) throw new Error(`Expected ${expectedColumns.length} additive statements, received ${statements.length}`);
for (const [index, statement] of statements.entries()) {
  const expected = new RegExp("^ALTER TABLE `games` ADD `" + expectedColumns[index] + "` ", "i");
  if (!expected.test(statement)) throw new Error(`Unexpected migration statement: ${statement}`);
  if (/\b(DROP|TRUNCATE|DELETE|UPDATE|INSERT|RENAME|MODIFY|CHANGE)\b/i.test(statement)) throw new Error("Refusing destructive or data-changing migration content");
}
const db = getDb();
const counts = async () => ({
  users: (await db.select({ id: users.id }).from(users)).length,
  games: (await db.select({ id: games.id }).from(games)).length,
  opcProjects: (await db.select({ id: opcProjects.id }).from(opcProjects)).length,
  opcMilestones: (await db.select({ id: opcMilestones.id }).from(opcMilestones)).length,
  playSessions: (await db.select({ id: playSessions.id }).from(playSessions)).length,
});
const before = await counts();
console.log(`before=${JSON.stringify(before)}`);
for (const statement of statements) {
  try {
    await db.execute(statement);
    console.log(`applied=${statement.split(/\s+/).slice(0, 5).join(" ")}`);
  } catch (error) {
    const code = (error as { cause?: { errno?: number; code?: string }; errno?: number; code?: string }).cause?.errno
      ?? (error as { errno?: number }).errno;
    const symbolic = (error as { cause?: { code?: string } }).cause?.code ?? (error as { code?: string }).code;
    if (code !== 1060 && symbolic !== "ER_DUP_FIELDNAME") throw error;
    console.log(`already-present=${statement.split(/\s+/).slice(0, 5).join(" ")}`);
  }
}
const after = await counts();
if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Existing row counts changed: ${JSON.stringify(after)}`);
const rows = await db.select({ id: games.id, slug: games.slug, sourceType: games.sourceType }).from(games);
if (rows.length !== before.games || rows.some(row => row.sourceType !== "original")) throw new Error("Legacy games were not preserved as original content");
console.log(`after=${JSON.stringify(after)}`);
console.log(`legacy-source-types=${JSON.stringify(rows)}`);
console.log(`V5 additive attribution migration applied or verified: ${statements.length} columns; existing row counts and original defaults unchanged.`);
process.exit(0);
