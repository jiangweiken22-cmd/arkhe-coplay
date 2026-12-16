import "dotenv/config";
import { getDb } from "../../api/queries/connection";
import {
  creatorOrders,
  devlogs,
  gameEvents,
  games,
  gameVersions,
  interactionThreads,
  playSessions,
  pointAccounts,
  pointLedger,
  series,
  users,
} from "../../db/schema";

const db = getDb();
const [catalog, versions, logs, seriesRows, userRows, orders, threads, sessions, events, accounts, ledger] = await Promise.all([
  db.select({ id: games.id, slug: games.slug, status: games.status, contentKind: games.contentKind, currentVersionId: games.currentVersionId }).from(games),
  db.select({ id: gameVersions.id, gameId: gameVersions.gameId }).from(gameVersions),
  db.select({ id: devlogs.id, gameId: devlogs.gameId }).from(devlogs),
  db.select({ id: series.id, slug: series.slug }).from(series),
  db.select({ id: users.id }).from(users),
  db.select({ id: creatorOrders.id, gameId: creatorOrders.gameId }).from(creatorOrders),
  db.select({ id: interactionThreads.id, gameId: interactionThreads.gameId }).from(interactionThreads),
  db.select({ id: playSessions.id, gameId: playSessions.gameId }).from(playSessions),
  db.select({ id: gameEvents.id, sessionId: gameEvents.sessionId }).from(gameEvents),
  db.select({ id: pointAccounts.id }).from(pointAccounts),
  db.select({ id: pointLedger.id }).from(pointLedger),
]);
const report = {
  auditedAt: new Date().toISOString(),
  current: {
    users: userRows.length,
    games: catalog.filter(item => item.contentKind === "game").length,
    applications: catalog.filter(item => item.contentKind === "application").length,
    publishedRunnable: catalog.filter(item => item.status === "published" && item.currentVersionId).length,
    versions: versions.length,
    devlogs: logs.length,
    series: seriesRows.length,
    ordersLinkedToGames: orders.filter(item => item.gameId !== null).length,
    threadsLinkedToGames: threads.filter(item => item.gameId !== null).length,
    sessions: sessions.length,
    events: events.length,
    pointAccounts: accounts.length,
    pointLedger: ledger.length,
  },
  catalog: catalog.map(item => ({ slug: item.slug, kind: item.contentKind, status: item.status, runnable: Boolean(item.currentVersionId) })),
  legacyPhysicalBaseline: "verifier/runs/20261215T065130Z-v6-legacy-data-audit.log",
  policy: "Audit only. No row is deleted or rewritten by this script. Current schema never imports retired runtime entities; the earlier physical-table audit remains preserved as historical evidence.",
};
console.log(JSON.stringify(report, null, 2));
process.exit(0);
