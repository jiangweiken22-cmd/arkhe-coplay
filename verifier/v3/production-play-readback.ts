import "dotenv/config";
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, playSessions } from "../../db/schema";

const since = new Date(process.argv[2] || "");
const cleanupOnly = process.argv.includes("--cleanup-only");
if (!Number.isFinite(since.getTime())) throw new Error("Usage: npx tsx verifier/v3/production-play-readback.ts <test-start-iso> [--cleanup-only]");
const db = getDb();
const [game] = await db.select().from(games).where(eq(games.slug, "client-sorter")).limit(1);
if (!game) throw new Error("seed game missing");
const sessions = await db.select().from(playSessions).where(and(eq(playSessions.gameId, game.id), isNull(playSessions.userId), gte(playSessions.startedAt, since))).orderBy(desc(playSessions.startedAt), desc(playSessions.lastActiveAt));
if (!sessions.length) {
  console.log(JSON.stringify({ cleanupOnly, cleanedSessions: 0, remaining: 0, passed: cleanupOnly }));
  process.exit(cleanupOnly ? 0 : 1);
}
const latest = sessions[0];
const events = await db.select().from(gameEvents).where(eq(gameEvents.sessionId, latest.id)).orderBy(gameEvents.id);
const types = new Set(events.map(event => event.type));
const checks = {
  effective: latest.effective,
  completed: latest.completed,
  durationAtLeast30: latest.durationSeconds >= 30,
  start: types.has("start"),
  complete: types.has("complete"),
  effectiveEvent: types.has("effective"),
  replay: types.has("replay"),
};
const sessionIds = sessions.map(session => session.id);
await db.delete(gameEvents).where(inArray(gameEvents.sessionId, sessionIds));
await db.delete(playSessions).where(inArray(playSessions.id, sessionIds));
const remaining = await db.select({ id: playSessions.id }).from(playSessions).where(inArray(playSessions.id, sessionIds));
const passed = (cleanupOnly || Object.values(checks).every(Boolean)) && remaining.length === 0;
console.log(JSON.stringify({ cleanupOnly, checks, latest: { durationSeconds: latest.durationSeconds, effective: latest.effective, completed: latest.completed }, events: events.map(event => ({ type: event.type, durationSeconds: event.durationSeconds })), cleanedSessions: sessionIds.length, remaining: remaining.length, passed }, null, 2));
process.exit(passed ? 0 : 1);
