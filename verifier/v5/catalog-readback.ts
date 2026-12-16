import "dotenv/config";
import { eq, inArray, notLike } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import {
  creatorProfiles,
  devlogs,
  games,
  gameVersions,
  ipProjects,
  opcMilestones,
  opcProjects,
  playSessions,
  series,
  users,
} from "../../db/schema";

const db = getDb();
const expected = {
  "weekly-escape": { sourceType: "original", files: 1 },
  "client-sorter": { sourceType: "original", files: 1 },
  "rooftop-garden": { sourceType: "original", files: 1 },
  "night-store": { sourceType: "original", files: 1 },
  "open-2048": {
    sourceType: "open_source", files: 62, sourceUrl: "https://github.com/gabrielecirulli/2048",
    sourceLicense: "MIT", sourceAuthor: "Gabriele Cirulli", sourceCommit: "478b6ec346e3787f589e4af751378d06ded4cbbc",
  },
  "open-hextris": {
    sourceType: "open_source", files: 144, sourceUrl: "https://github.com/Hextris/hextris",
    sourceLicense: "GPL-3.0-or-later", sourceAuthor: "Logan Engstrom、Garrett Finucane、Noah Moroze、Michael Yang",
    sourceCommit: "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396",
  },
  "open-clumsy-bird": {
    sourceType: "open_source", files: 94, sourceUrl: "https://github.com/ellisonleao/clumsy-bird",
    sourceLicense: "GPL-3.0", sourceAuthor: "Ellison Leão 与 Clumsy Bird 贡献者",
    sourceCommit: "fae3d487d5102af29fb3f78431cbd45e9b83aed3",
  },
  "open-tower-game": {
    sourceType: "open_source", files: 131, sourceUrl: "https://github.com/iamkun/tower_game",
    sourceLicense: "MIT", sourceAuthor: "BMQB, Inc. / iamkun 与 Tower Game 贡献者",
    sourceCommit: "c6fa84afe179b661fa71cf7cc8788d0c47ca2875",
  },
} as const;

const slugs = Object.keys(expected);
const rows = await db.select().from(games).where(inArray(games.slug, slugs));
const checks: Record<string, boolean> = {
  exactlyEightGames: rows.length === 8,
  allPublished: rows.every(row => row.status === "published" && row.currentVersionId !== null),
};
const report: Record<string, unknown>[] = [];
for (const slug of slugs) {
  const meta = expected[slug as keyof typeof expected];
  const game = rows.find(row => row.slug === slug);
  checks[`${slug}:exists`] = Boolean(game);
  if (!game) continue;
  const versions = await db.select().from(gameVersions).where(eq(gameVersions.gameId, game.id));
  const logs = await db.select().from(devlogs).where(eq(devlogs.gameId, game.id));
  const current = versions.find(version => version.id === game.currentVersionId);
  const manifest = current?.manifest ?? {};
  const required = ["LICENSE.txt", "ATTRIBUTION.txt", "ADAPTATION.txt", "playseed-adapter.js", "source/index.html"];
  const expectedVersions = slug === "open-hextris" ? 3 : slug === "rooftop-garden" ? 2 : 1;
  checks[`${slug}:versionHistoryAndCurrent`] = versions.length === expectedVersions && Boolean(current);
  checks[`${slug}:oneDevlog`] = logs.length === 1 && logs[0]?.status === "published";
  checks[`${slug}:sourceType`] = game.sourceType === meta.sourceType;
  checks[`${slug}:manifest`] = current?.entryFile === "index.html" && Object.keys(manifest).length === meta.files
    && Object.values(manifest).every(key => typeof key === "string" && key.length > 0 && !key.startsWith("http"));
  if (meta.sourceType === "open_source") {
    checks[`${slug}:attribution`] = game.sourceUrl === meta.sourceUrl && game.sourceLicense === meta.sourceLicense
      && game.sourceAuthor === meta.sourceAuthor && game.sourceCommit === meta.sourceCommit;
    checks[`${slug}:legalSource`] = required.every(path => path in manifest);
  } else {
    checks[`${slug}:originalFields`] = !game.sourceUrl && !game.sourceLicense && !game.sourceAuthor && !game.sourceCommit;
  }
  report.push({
    id: game.id, slug, sourceType: game.sourceType, currentVersionId: game.currentVersionId,
    versions: versions.length, devlogs: logs.length, manifestFiles: Object.keys(manifest).length,
    sourceUrl: game.sourceUrl, sourceLicense: game.sourceLicense, sourceCommit: game.sourceCommit,
  });
}

const seedUsers = await db.select().from(users).where(inArray(users.unionId, [
  "seed:creator:yaya", "seed:creator:xiaoman", "seed:creator:aye", "seed:curator:opensource",
]));
const profiles = await db.select().from(creatorProfiles);
const allSeries = await db.select().from(series);
const openSeries = allSeries.find(item => item.slug === "github-open-games");
const openIp = openSeries ? await db.select().from(ipProjects).where(eq(ipProjects.seriesId, openSeries.id)) : [];
const allVersions = await db.select({ id: gameVersions.id }).from(gameVersions);
const allDevlogs = await db.select({ id: devlogs.id }).from(devlogs);
const counts = {
  users: (await db.select({ id: users.id }).from(users)).length,
  seedUsers: seedUsers.length,
  creatorProfiles: profiles.length,
  series: allSeries.length,
  games: (await db.select({ id: games.id }).from(games)).length,
  gameVersions: allVersions.length,
  devlogs: allDevlogs.length,
  opcProjects: (await db.select({ id: opcProjects.id }).from(opcProjects)).length,
  opcMilestones: (await db.select({ id: opcMilestones.id }).from(opcMilestones)).length,
  playSessions: (await db.select({ id: playSessions.id }).from(playSessions)).length,
  persistentPlaySessions: (await db.select({ id: playSessions.id }).from(playSessions).where(notLike(playSessions.id, "v5browser%"))).length,
  openSourceIpProjects: openIp.length,
};
Object.assign(checks, {
  fourSeedCreatorsOrCurators: counts.users === 4 && counts.seedUsers === 4 && counts.creatorProfiles === 4,
  fourSeriesWithoutDuplicate: counts.series === 4 && Boolean(openSeries),
  preservedVersionHistory: counts.gameVersions === 11,
  oneDevlogPerGame: counts.devlogs === 8,
  legacyOpcIntact: counts.opcProjects === 4 && counts.opcMilestones === 16,
  openSeriesExcludedFromOriginalIp: counts.openSourceIpProjects === 0,
  noNewPersistentPlaySessionsFromSeed: counts.persistentPlaySessions === 4,
});
const allPassed = Object.values(checks).every(Boolean);
console.log(JSON.stringify({ checks, counts, games: report, allPassed }, null, 2));
process.exit(allPassed ? 0 : 1);
