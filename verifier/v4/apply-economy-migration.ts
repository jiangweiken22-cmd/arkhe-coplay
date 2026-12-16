import "dotenv/config";
import { readFile } from "node:fs/promises";
import { getDb } from "../../api/queries/connection";
import { games, opcMilestones, opcProjects, playSessions, users } from "../../db/schema";

const allowedTables = ["creator_orders", "interaction_messages", "interaction_threads", "point_accounts", "point_ledger", "revenue_share_rules", "settlement_entries"];
const file = new URL("../../db/migrations/0002_loose_nightshade.sql", import.meta.url);
const source = await readFile(file, "utf8");
const statements = source.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean);
if (statements.length !== 20) throw new Error(`Expected 20 additive statements, received ${statements.length}`);
for (const statement of statements) {
  if (!/^CREATE (TABLE|INDEX)/i.test(statement)) throw new Error("Only CREATE TABLE / CREATE INDEX is allowed");
  if (/\b(ALTER|DROP|TRUNCATE|DELETE|UPDATE|INSERT|RENAME)\b/i.test(statement)) throw new Error("Refusing destructive or data-changing migration content");
  if (!allowedTables.some(table => statement.includes(`\`${table}\``))) throw new Error("Migration touches an unexpected table");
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
  await db.execute(statement);
  console.log(`applied=${statement.split(/\s+/).slice(0, 4).join(" ")}`);
}
const after = await counts();
if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Existing row counts changed: ${JSON.stringify(after)}`);
console.log(`after=${JSON.stringify(after)}`);
console.log(`V4 additive migration applied: ${statements.length} statements; 7 tables and 13 indexes; existing row counts unchanged.`);
process.exit(0);
