import "dotenv/config";
import { asc } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, opcEvents, playSessions, pointAccounts, pointLedger } from "../../db/schema";

const db = getDb();
const sessions = await db.select().from(playSessions).orderBy(asc(playSessions.startedAt), asc(playSessions.id));
const events = await db.select().from(gameEvents).orderBy(asc(gameEvents.createdAt), asc(gameEvents.id));
const opcEventRows = await db.select().from(opcEvents).orderBy(asc(opcEvents.createdAt), asc(opcEvents.id));
const accounts = await db.select({ id: pointAccounts.id }).from(pointAccounts);
const ledger = await db.select({ id: pointLedger.id }).from(pointLedger);
const sessionIds = new Set(sessions.map(session => session.id));
console.log(JSON.stringify({
  sessions: sessions.map(session => ({ id: session.id, gameId: session.gameId, userId: session.userId, durationSeconds: session.durationSeconds, effective: session.effective, completed: session.completed, startedAt: session.startedAt })),
  events: events.map(event => ({ id: event.id, sessionId: event.sessionId, gameId: event.gameId, userId: event.userId, type: event.type, createdAt: event.createdAt, hasSession: sessionIds.has(event.sessionId) })),
  counts: {
    sessions: sessions.length,
    events: events.length,
    orphanEvents: events.filter(event => !sessionIds.has(event.sessionId)).length,
    opcEvents: opcEventRows.length,
    pointAccounts: accounts.length,
    pointLedger: ledger.length,
  },
}, null, 2));
process.exit(0);
