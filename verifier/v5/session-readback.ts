import "dotenv/config";
import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, playSessions, pointAccounts, pointLedger, users } from "../../db/schema";

const db = getDb();
const sessions = await db.select({
  id: playSessions.id,
  gameId: playSessions.gameId,
  userId: playSessions.userId,
  source: playSessions.source,
  durationSeconds: playSessions.durationSeconds,
  effective: playSessions.effective,
  completed: playSessions.completed,
  startedAt: playSessions.startedAt,
  lastActiveAt: playSessions.lastActiveAt,
  gameSlug: games.slug,
}).from(playSessions).innerJoin(games, eq(games.id, playSessions.gameId)).orderBy(asc(playSessions.startedAt), asc(playSessions.id));

const sessionIds = sessions.map(session => session.id);
const events = sessionIds.length ? await db.select({
  id: gameEvents.id,
  sessionId: gameEvents.sessionId,
  gameId: gameEvents.gameId,
  userId: gameEvents.userId,
  type: gameEvents.type,
  source: gameEvents.source,
  durationSeconds: gameEvents.durationSeconds,
  createdAt: gameEvents.createdAt,
}).from(gameEvents).where(inArray(gameEvents.sessionId, sessionIds)).orderBy(asc(gameEvents.createdAt), asc(gameEvents.id)) : [];
const accounts = await db.select({ userId: pointAccounts.userId, balance: pointAccounts.balance, lifetimeEarned: pointAccounts.lifetimeEarned }).from(pointAccounts);
const ledger = await db.select({ id: pointLedger.id, userId: pointLedger.userId, sourceKey: pointLedger.sourceKey, sourceId: pointLedger.sourceId, delta: pointLedger.delta, createdAt: pointLedger.createdAt }).from(pointLedger).orderBy(asc(pointLedger.id));
const allUsers = await db.select({ id: users.id, unionId: users.unionId }).from(users);
const evidence = sessions.map(session => ({
  ...session,
  events: events.filter(event => event.sessionId === session.id).map(event => ({
    id: event.id,
    type: event.type,
    userId: event.userId,
    source: event.source,
    durationSeconds: event.durationSeconds,
    createdAt: event.createdAt,
  })),
}));
console.log(JSON.stringify({
  sessions: evidence,
  counts: {
    sessions: sessions.length,
    events: events.length,
    anonymousSessions: sessions.filter(session => session.userId === null).length,
    pointAccounts: accounts.length,
    pointLedger: ledger.length,
  },
  pointAccounts: accounts,
  pointLedger: ledger,
  users: allUsers,
}, null, 2));
process.exit(0);
