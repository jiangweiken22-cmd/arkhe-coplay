import "dotenv/config";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, playSessions, pointAccounts, pointLedger } from "../../db/schema";

const db = getDb();
const cleanup = process.argv.includes("--cleanup");
const openSlugs = ["open-2048", "open-hextris", "open-clumsy-bird", "open-tower-game"] as const;
const preservedIds = [
  "d10e176288e3411e9df1915f5f95287a",
  "a9b4c51b331b47a998b6879f6ddc9f1d",
  "a8bf5cc03d934ff6a253953dca6075cb",
  "2eec2d466b5c40228c1ee13aed65ce9e",
] as const;
const earlyDiagnosticIds = [
  "b7cbbc4560ef4236b16e3f0b7640d7cb",
  "20fbe8491baa4fd3b91588ce2569e144",
] as const;
const finalSessionIds = {
  "open-clumsy-bird": "v5browsermxnm3qg6openclumsybird",
  "open-2048": "v5browsermxnm4o7copen2048",
  "open-hextris": "v5browsermxnmwnjhopenhextris",
  "open-tower-game": "v5browsermxnn4j72opentowergame",
} as const;

const openGames = await db.select({ id: games.id, slug: games.slug }).from(games).where(inArray(games.slug, [...openSlugs]));
const openGameIds = openGames.map(game => game.id);
const candidates = openGameIds.length ? await db.select().from(playSessions).where(inArray(playSessions.gameId, openGameIds)).orderBy(asc(playSessions.startedAt), asc(playSessions.id)) : [];
const candidateIds = candidates.map(session => session.id);
const candidateEvents = candidateIds.length ? await db.select().from(gameEvents).where(inArray(gameEvents.sessionId, candidateIds)).orderBy(asc(gameEvents.createdAt), asc(gameEvents.id)) : [];
const accountsBefore = await db.select({ id: pointAccounts.id }).from(pointAccounts);
const ledgerBefore = await db.select({ id: pointLedger.id }).from(pointLedger);

const checks: Record<string, boolean> = {
  fourOpenGames: openGames.length === 4,
  allCandidatesAttributable: candidates.every(session => session.id.startsWith("v5browser") || (earlyDiagnosticIds as readonly string[]).includes(session.id)),
  allCandidatesAnonymous: candidates.every(session => session.userId === null),
  allCandidateEventsAnonymous: candidateEvents.every(event => event.userId === null),
  noAnonymousLoginPoints: accountsBefore.length === 0 && ledgerBefore.length === 0,
  noPreservedSessionSelected: candidates.every(session => !(preservedIds as readonly string[]).includes(session.id)),
};
if (cleanup) {
  checks.expectedInitialCleanupBatch = candidates.length === 17 && earlyDiagnosticIds.every(id => candidateIds.includes(id));
}

const finalEvidence = openSlugs.map(slug => {
  const game = openGames.find(item => item.slug === slug);
  const id = finalSessionIds[slug];
  const session = candidates.find(item => item.id === id && item.gameId === game?.id);
  const events = candidateEvents.filter(event => event.sessionId === id);
  const types = events.map(event => event.type);
  const expected = ["start", "effective", "complete", "replay"];
  const ok = Boolean(session && session.userId === null && session.effective && session.completed && session.durationSeconds >= 30
    && events.every(event => event.userId === null && event.gameId === game?.id)
    && JSON.stringify(types) === JSON.stringify(expected)
    && events.find(event => event.type === "effective")!.durationSeconds >= 30);
  checks[`${slug}:realEventSequence`] = ok;
  return { slug, sessionId: id, durationSeconds: session?.durationSeconds, effective: session?.effective, completed: session?.completed, eventTypes: types, passed: ok };
});

let deleted = { events: 0, sessions: 0 };
if (cleanup && Object.values(checks).every(Boolean)) {
  if (candidateIds.length) {
    await db.delete(gameEvents).where(inArray(gameEvents.sessionId, candidateIds));
    await db.delete(playSessions).where(and(inArray(playSessions.id, candidateIds), inArray(playSessions.gameId, openGameIds)));
  }
  deleted = { events: candidateEvents.length, sessions: candidateIds.length };
}

const remainingSessions = await db.select({ id: playSessions.id, gameId: playSessions.gameId, userId: playSessions.userId }).from(playSessions).orderBy(asc(playSessions.startedAt), asc(playSessions.id));
const remainingCandidateEvents = candidateIds.length ? await db.select({ id: gameEvents.id }).from(gameEvents).where(inArray(gameEvents.sessionId, candidateIds)) : [];
if (cleanup) {
  checks.exactlyFourPreservedSessions = remainingSessions.length === 4 && preservedIds.every(id => remainingSessions.some(session => session.id === id));
  checks.noTemporarySessionsRemain = remainingSessions.every(session => !openGameIds.includes(session.gameId));
  checks.noTemporaryEventsRemain = remainingCandidateEvents.length === 0;
}
const allPassed = Object.values(checks).every(Boolean);
console.log(JSON.stringify({
  mode: cleanup ? "cleanup" : "audit",
  checks,
  finalEvidence,
  attribution: {
    prefixedBrowserSessions: candidates.filter(session => session.id.startsWith("v5browser")).length,
    earlyDiagnosticIds: candidates.filter(session => (earlyDiagnosticIds as readonly string[]).includes(session.id)).map(session => session.id),
  },
  deleted,
  remainingSessions,
  remainingTemporaryEvents: remainingCandidateEvents.length,
  pointAccounts: accountsBefore.length,
  pointLedger: ledgerBefore.length,
  allPassed,
}, null, 2));
process.exit(allPassed ? 0 : 1);
