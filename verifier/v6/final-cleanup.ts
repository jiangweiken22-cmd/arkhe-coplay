import "dotenv/config";
import { asc, inArray } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, playSessions, pointAccounts, pointLedger } from "../../db/schema";

const db = getDb();
const cleanup = process.argv.includes("--cleanup");
const verifyOnly = process.argv.includes("--verify");
// Later fault-injection runs may add new attributed artifacts after the eleven evidence sessions were archived.
// --repeat never relaxes anonymity, attribution, preserved-data, or points guards.
const repeatCleanup = cleanup && process.argv.includes("--repeat");
const prefixes = ["v6discovery", "v6apps", "v6gamesorig", "v6gamesopen", "v6cold", "v6race", "v6errors"] as const;
// Three anonymous ad-hoc V6 browser sessions created during the 2026-12-15 lifecycle fixes.
// Their exact IDs are allowlisted after readback; no additional random session is eligible.
const attributedV6SessionIds = [
  "b1b7406f31e5419fb0ff1ae4818e4ada",
  "a87b7b5421264dada118d2155582675c",
  "6a104e50eab14e8b9664de310d8959b9",
] as const;
const preservedIds = [
  "d10e176288e3411e9df1915f5f95287a",
  "a9b4c51b331b47a998b6879f6ddc9f1d",
  "a8bf5cc03d934ff6a253953dca6075cb",
  "2eec2d466b5c40228c1ee13aed65ce9e",
] as const;
const requiredSlugs = [
  "weekly-escape", "client-sorter", "rooftop-garden", "night-store",
  "open-2048", "open-hextris", "open-clumsy-bird", "open-tower-game",
  "breathing-space", "small-steps", "palette-lab",
] as const;
const attributed = (id: string) => prefixes.some(prefix => id.startsWith(prefix)) || (attributedV6SessionIds as readonly string[]).includes(id);

async function readAll() {
  const [sessions, events, accounts, ledger, catalog] = await Promise.all([
    db.select().from(playSessions).orderBy(asc(playSessions.startedAt), asc(playSessions.id)),
    db.select().from(gameEvents).orderBy(asc(gameEvents.createdAt), asc(gameEvents.id)),
    db.select({ id: pointAccounts.id }).from(pointAccounts),
    db.select({ id: pointLedger.id }).from(pointLedger),
    db.select({ id: games.id, slug: games.slug, contentKind: games.contentKind }).from(games),
  ]);
  return { sessions, events, accounts, ledger, catalog };
}

const before = await readAll();
const candidateSessions = before.sessions.filter(session => attributed(session.id));
const candidateSessionIds = candidateSessions.map(session => session.id);
const candidateEvents = before.events.filter(event => attributed(event.sessionId));
const candidateEventIds = candidateEvents.map(event => event.id);
const unattributedSessions = before.sessions.filter(session => !(preservedIds as readonly string[]).includes(session.id) && !attributed(session.id));
const unattributedEvents = before.events.filter(event => !(preservedIds as readonly string[]).includes(event.sessionId) && !attributed(event.sessionId));
const finalEvidence = requiredSlugs.map(slug => {
  const game = before.catalog.find(item => item.slug === slug);
  const evidence = candidateSessions.find(session => {
    if (session.gameId !== game?.id || session.userId !== null || !session.effective || !session.completed || session.durationSeconds < 30) return false;
    const types = before.events.filter(event => event.sessionId === session.id && event.userId === null).map(event => event.type);
    const required = ["start", "effective", "complete", "replay"];
    const positions = required.map(type => types.indexOf(type));
    const ordered = positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1]));
    const applicationEnded = game?.contentKind !== "application" || types.includes("end");
    return ordered && applicationEnded && types.filter(type => type === "complete").length === 1 && types.filter(type => type === "replay").length === 1;
  });
  const eventTypes = evidence ? before.events.filter(event => event.sessionId === evidence.id).map(event => event.type) : [];
  return { slug, gameId: game?.id, sessionId: evidence?.id, durationSeconds: evidence?.durationSeconds, eventTypes, passed: Boolean(evidence) };
});
const checks: Record<string, boolean> = {
  allCandidateSessionsAnonymous: candidateSessions.every(session => session.userId === null),
  allCandidateEventsAnonymous: candidateEvents.every(event => event.userId === null),
  allNonPreservedSessionsAttributed: before.sessions.every(session => (preservedIds as readonly string[]).includes(session.id) || attributed(session.id)),
  allNonPreservedEventsAttributed: before.events.every(event => (preservedIds as readonly string[]).includes(event.sessionId) || attributed(event.sessionId)),
  noAnonymousLoginPoints: before.accounts.length === 0 && before.ledger.length === 0,
  noPreservedSessionSelected: candidateSessionIds.every(id => !(preservedIds as readonly string[]).includes(id)),
  elevenRealProductionEvidenceSessions: verifyOnly || repeatCleanup || finalEvidence.every(item => item.passed),
  evidenceSessionsAreAttributed: verifyOnly || repeatCleanup || finalEvidence.every(item => item.sessionId && attributed(item.sessionId)),
};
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
  checks.noAttributedEventsRemain = after.events.every(event => !attributed(event.sessionId));
  checks.stillNoAnonymousLoginPoints = after.accounts.length === 0 && after.ledger.length === 0;
}
const allPassed = Object.values(checks).every(Boolean);
console.log(JSON.stringify({
  mode: verifyOnly ? "verify" : cleanup ? "cleanup" : "audit",
  checks,
  attribution: { candidateSessions: candidateSessions.length, candidateEvents: candidateEvents.length },
  unattributed: {
    sessions: unattributedSessions.map(session => ({ id: session.id, gameId: session.gameId, userId: session.userId, source: session.source, startedAt: session.startedAt })),
    events: unattributedEvents.map(event => ({ id: event.id, sessionId: event.sessionId, gameId: event.gameId, userId: event.userId, type: event.type, createdAt: event.createdAt })),
  },
  finalEvidence,
  deleted,
  remaining: { sessions: after.sessions.length, events: after.events.length, pointAccounts: after.accounts.length, pointLedger: after.ledger.length },
  allPassed,
}, null, 2));
process.exit(allPassed ? 0 : 1);
