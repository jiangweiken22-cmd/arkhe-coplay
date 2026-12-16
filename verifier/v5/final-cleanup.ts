import "dotenv/config";
import { asc, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, playSessions, pointAccounts, pointLedger } from "../../db/schema";

const db = getDb();
const cleanup = process.argv.includes("--cleanup");
const verifyOnly = process.argv.includes("--verify");
const prefixes = ["v5browser", "v5public", "v5prodorig"] as const;
const preservedIds = [
  "d10e176288e3411e9df1915f5f95287a",
  "a9b4c51b331b47a998b6879f6ddc9f1d",
  "a8bf5cc03d934ff6a253953dca6075cb",
  "2eec2d466b5c40228c1ee13aed65ce9e",
] as const;
const coldImpressionEventIds = [6120035, 6120036] as const;
const finalEvidenceIds: Record<string, number> = {
  v5prodorigmxnp8xvfweeklyescape: 1,
  v5prodorigmxnp8xvfclientsorter: 2,
  v5prodorigmxnp8xvfrooftopgarden: 3,
  v5prodorigmxnp8xvfnightstore: 4,
  v5browsermxnpepuzopen2048: 180001,
  v5browsermxnpfor7openhextris: 180002,
  v5browsermxnphzuropenclumsybird: 180003,
  v5browsermxnpn7fyopentowergame: 180004,
};
const attributed = (id: string) => prefixes.some(prefix => id.startsWith(prefix));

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
const candidateSessions = before.sessions.filter(session => attributed(session.id));
const candidateSessionIds = candidateSessions.map(session => session.id);
const candidateEvents = before.events.filter(event => attributed(event.sessionId) || (coldImpressionEventIds as readonly number[]).includes(event.id));
const candidateEventIds = candidateEvents.map(event => event.id);
const checks: Record<string, boolean> = {
  allCandidateSessionsAnonymous: candidateSessions.every(session => session.userId === null),
  allCandidateEventsAnonymous: candidateEvents.every(event => event.userId === null),
  allNonPreservedSessionsAttributed: before.sessions.every(session => (preservedIds as readonly string[]).includes(session.id) || attributed(session.id)),
  allNonPreservedEventsAttributed: before.events.every(event => (preservedIds as readonly string[]).includes(event.sessionId) || attributed(event.sessionId) || (coldImpressionEventIds as readonly number[]).includes(event.id)),
  coldImpressionsExact: verifyOnly
    ? before.events.every(event => !(coldImpressionEventIds as readonly number[]).includes(event.id))
    : before.events.filter(event => (coldImpressionEventIds as readonly number[]).includes(event.id)).length === 2
      && before.events.filter(event => (coldImpressionEventIds as readonly number[]).includes(event.id)).every(event => event.type === "impression" && event.gameId === 180001 && event.userId === null),
  noAnonymousLoginPoints: before.accounts.length === 0 && before.ledger.length === 0,
  noPreservedSessionSelected: candidateSessionIds.every(id => !(preservedIds as readonly string[]).includes(id)),
};
if (!verifyOnly) {
  checks.expectedCandidateSessions = candidateSessions.length === 15;
  checks.expectedCandidateEvents = candidateEvents.length === 63;
}
const finalEvidence = Object.entries(finalEvidenceIds).map(([id, gameId]) => {
  const session = before.sessions.find(item => item.id === id);
  const events = before.events.filter(event => event.sessionId === id);
  const types = events.map(event => event.type);
  const passed = Boolean(session && session.gameId === gameId && session.userId === null && session.effective && session.completed && session.durationSeconds >= 30
    && JSON.stringify(types.slice(0, 4)) === JSON.stringify(["start", "effective", "complete", "replay"])
    && types.filter(type => type === "complete").length === 1 && types.filter(type => type === "replay").length === 1
    && events.every(event => event.gameId === gameId && event.userId === null));
  if (!verifyOnly) checks[`${id}:productionEvidence`] = passed;
  return { id, gameId, durationSeconds: session?.durationSeconds, eventTypes: types, passed };
});

let deleted = { sessions: 0, events: 0 };
if (cleanup && Object.values(checks).every(Boolean)) {
  if (candidateEventIds.length) await db.delete(gameEvents).where(inArray(gameEvents.id, candidateEventIds));
  if (candidateSessionIds.length) await db.delete(playSessions).where(inArray(playSessions.id, candidateSessionIds));
  deleted = { sessions: candidateSessionIds.length, events: candidateEventIds.length };
}
const after = await readAll();
if (cleanup || verifyOnly) {
  checks.exactlyFourPreservedSessions = after.sessions.length === 4 && preservedIds.every(id => after.sessions.some(session => session.id === id));
  checks.exactlyTenPreservedEvents = after.events.length === 10 && after.events.every(event => (preservedIds as readonly string[]).includes(event.sessionId));
  checks.noAttributedSessionsRemain = after.sessions.every(session => !attributed(session.id));
  checks.noAttributedEventsRemain = after.events.every(event => !attributed(event.sessionId) && !(coldImpressionEventIds as readonly number[]).includes(event.id));
  checks.stillNoAnonymousLoginPoints = after.accounts.length === 0 && after.ledger.length === 0;
}
const allPassed = Object.values(checks).every(Boolean) && (!cleanup || deleted.sessions === 15 && deleted.events === 63);
console.log(JSON.stringify({
  mode: verifyOnly ? "verify" : cleanup ? "cleanup" : "audit",
  checks,
  attribution: {
    candidateSessions: candidateSessions.length,
    candidateEvents: candidateEvents.length,
    prefixedSessions: candidateSessions.filter(session => attributed(session.id)).length,
    coldImpressionEventIds: candidateEvents.filter(event => (coldImpressionEventIds as readonly number[]).includes(event.id)).map(event => event.id),
  },
  finalEvidence,
  deleted,
  remaining: { sessions: after.sessions.length, events: after.events.length, pointAccounts: after.accounts.length, pointLedger: after.ledger.length },
  allPassed,
}, null, 2));
process.exit(allPassed ? 0 : 1);
