import "dotenv/config";
import { asc, eq } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, playSessions, pointAccounts, pointLedger } from "../../db/schema";

const db = getDb();
const targetEventId = 6120087;
const targetSessionId = "8fe3ed957ad746fc9e270c25b2f29bed";
const preservedIds = [
  "d10e176288e3411e9df1915f5f95287a",
  "a9b4c51b331b47a998b6879f6ddc9f1d",
  "a8bf5cc03d934ff6a253953dca6075cb",
  "2eec2d466b5c40228c1ee13aed65ce9e",
] as const;

async function readAll() {
  const [sessions, events, accounts, ledger] = await Promise.all([
    db.select().from(playSessions).orderBy(asc(playSessions.startedAt), asc(playSessions.id)),
    db.select().from(gameEvents).orderBy(asc(gameEvents.createdAt), asc(gameEvents.id)),
    db.select({ id: pointAccounts.id }).from(pointAccounts),
    db.select({ id: pointLedger.id }).from(pointLedger),
  ]);
  return { sessions, events, accounts, ledger };
}

const before = await readAll();
const target = before.events.find(event => event.id === targetEventId);
const preservedEventCount = before.events.filter(event => (preservedIds as readonly string[]).includes(event.sessionId)).length;
const checks = {
  exactTargetPresent: before.events.filter(event => event.id === targetEventId).length === 1,
  targetIsAnonymousOrphanImpression: Boolean(target && target.sessionId === targetSessionId && target.gameId === 180001
    && target.userId === null && target.type === "impression" && !before.sessions.some(session => session.id === target.sessionId)),
  exactlyFourPreservedSessionsBefore: before.sessions.length === 4
    && preservedIds.every(id => before.sessions.some(session => session.id === id)),
  exactlyTenPreservedEventsBefore: preservedEventCount === 10 && before.events.length === 11,
  noOtherDataSelected: before.events.every(event => (preservedIds as readonly string[]).includes(event.sessionId) || event.id === targetEventId),
  noAnonymousLoginPoints: before.accounts.length === 0 && before.ledger.length === 0,
};

let deleted = false;
if (Object.values(checks).every(Boolean)) {
  await db.delete(gameEvents).where(eq(gameEvents.id, targetEventId));
  deleted = true;
}

const after = await readAll();
Object.assign(checks, {
  exactlyFourPreservedSessionsAfter: after.sessions.length === 4
    && preservedIds.every(id => after.sessions.some(session => session.id === id)),
  exactlyTenPreservedEventsAfter: after.events.length === 10
    && after.events.every(event => (preservedIds as readonly string[]).includes(event.sessionId)),
  targetRemoved: after.events.every(event => event.id !== targetEventId && event.sessionId !== targetSessionId),
  stillNoAnonymousLoginPoints: after.accounts.length === 0 && after.ledger.length === 0,
});
const allPassed = deleted && Object.values(checks).every(Boolean);
console.log(JSON.stringify({
  targetEventId,
  targetSessionId,
  checks,
  deleted,
  remaining: { sessions: after.sessions.length, events: after.events.length, pointAccounts: after.accounts.length, pointLedger: after.ledger.length },
  allPassed,
}, null, 2));
process.exit(allPassed ? 0 : 1);
