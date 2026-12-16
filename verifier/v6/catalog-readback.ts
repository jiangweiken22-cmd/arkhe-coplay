import "dotenv/config";
import { asc } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { creatorProfiles, devlogs, games, gameVersions, series, users } from "../../db/schema";

const db = getDb();
const [catalog, versions, logs, seriesRows, userRows, creators] = await Promise.all([
  db.select().from(games).orderBy(asc(games.id)),
  db.select().from(gameVersions).orderBy(asc(gameVersions.id)),
  db.select().from(devlogs).orderBy(asc(devlogs.id)),
  db.select().from(series).orderBy(asc(series.id)),
  db.select({ id: users.id, unionId: users.unionId }).from(users).orderBy(asc(users.id)),
  db.select().from(creatorProfiles).orderBy(asc(creatorProfiles.id)),
]);
const bySlug = new Map(catalog.map(game => [game.slug, game]));
const appSlugs = ["breathing-space", "small-steps", "palette-lab"] as const;
const openSlugs = ["open-2048", "open-hextris", "open-clumsy-bird", "open-tower-game"] as const;
const originalSlugs = ["weekly-escape", "client-sorter", "rooftop-garden", "night-store"] as const;
const applicationRows = appSlugs.map(slug => bySlug.get(slug));
const openRows = openSlugs.map(slug => bySlug.get(slug));
const originalRows = originalSlugs.map(slug => bySlug.get(slug));
const dailySeries = seriesRows.find(item => item.slug === "daily-tools");
const openSeries = seriesRows.find(item => item.slug === "github-open-games");
const checks: Record<string, boolean> = {
  elevenWorks: catalog.length === 11,
  eightGames: catalog.filter(game => game.contentKind === "game").length === 8,
  threeApplications: applicationRows.every(game => game?.contentKind === "application"),
  allPublishedRunnable: catalog.every(game => game.status === "published" && Boolean(game.currentVersionId)),
  fourteenHistoricalVersions: versions.length === 14,
  elevenPublishedDevlogs: logs.length === 11 && appSlugs.every(slug => logs.some(log => log.gameId === bySlug.get(slug)?.id && log.status === "published")),
  fiveSeries: seriesRows.length === 5,
  fiveCreatorsOrCurators: userRows.length === 5 && creators.length === 5,
  applicationsHaveOriginalMetadata: applicationRows.every(game => game?.sourceType === "original" && game.creatorId === userRows.find(user => user.unionId === "seed:creator:arkhe-tools")?.id && game.seriesId === dailySeries?.id),
  applicationVersions: applicationRows.every(game => versions.some(version => version.id === game?.currentVersionId && version.gameId === game.id && version.version === "1.0.0" && version.entryFile === "index.html")),
  originalGamesUnchangedKind: originalRows.every(game => game?.contentKind === "game" && game.sourceType === "original"),
  openGamesUnchangedKindAndSources: openRows.every(game => game?.contentKind === "game" && game.sourceType === "open_source" && game.seriesId === openSeries?.id && game.sourceUrl && game.sourceLicense && game.sourceAuthor && game.sourceCommit),
  open2048ExactCommit: bySlug.get("open-2048")?.sourceCommit === "478b6ec346e3787f589e4af751378d06ded4cbbc",
  applicationSeriesExcludedFromIpIncubation: Boolean(dailySeries && applicationRows.every(game => game?.seriesId === dailySeries.id)),
};
const allPassed = Object.values(checks).every(Boolean);
console.log(JSON.stringify({
  checks,
  counts: {
    users: userRows.length,
    creators: creators.length,
    series: seriesRows.length,
    games: catalog.filter(game => game.contentKind === "game").length,
    applications: catalog.filter(game => game.contentKind === "application").length,
    versions: versions.length,
    devlogs: logs.length,
  },
  catalog: catalog.map(game => ({ id: game.id, slug: game.slug, kind: game.contentKind, currentVersionId: game.currentVersionId, sourceType: game.sourceType })),
  allPassed,
}, null, 2));
process.exit(allPassed ? 0 : 1);
