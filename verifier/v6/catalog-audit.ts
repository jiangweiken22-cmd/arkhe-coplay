import "dotenv/config";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { asc } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { creatorProfiles, devlogs, games, gameVersions, series } from "../../db/schema";

const capture = process.argv.includes("--capture");
const compare = process.argv.includes("--compare");
const snapshotPath = "/tmp/arkhe-v6-catalog-version-snapshot.json";
const db = getDb();
const [catalog, versions, logs, collections, creators] = await Promise.all([
  db.select().from(games).orderBy(asc(games.id)),
  db.select().from(gameVersions).orderBy(asc(gameVersions.id)),
  db.select().from(devlogs).orderBy(asc(devlogs.id)),
  db.select().from(series).orderBy(asc(series.id)),
  db.select().from(creatorProfiles).orderBy(asc(creatorProfiles.id)),
]);
const dailyTools = collections.find(item => item.slug === "daily-tools");
const projects = catalog.map(game => {
  const ownedVersions = versions.filter(version => version.gameId === game.id);
  const current = ownedVersions.find(version => version.id === game.currentVersionId);
  return {
    id: game.id,
    slug: game.slug,
    contentKind: game.contentKind,
    status: game.status,
    currentVersionId: game.currentVersionId,
    versionIds: ownedVersions.map(version => version.id),
    packageKeys: ownedVersions.map(version => version.packageKey),
    currentPackageKey: current?.packageKey,
    entryFile: current?.entryFile,
    manifest: current?.manifest,
    sizeBytes: current?.sizeBytes,
    coverKey: game.coverKey,
    seriesId: game.seriesId,
    publishedDevlogs: logs.filter(log => log.gameId === game.id && log.status === "published").length,
  };
});
const applicationSlugs = ["breathing-space", "small-steps", "palette-lab"];
const originalGameSlugs = ["weekly-escape", "client-sorter", "rooftop-garden", "night-store"];
const openGameSlugs = ["open-2048", "open-hextris", "open-clumsy-bird", "open-tower-game"];
const isObjectKey = (value: unknown) => typeof value === "string" && value.length > 0 && !/^https?:\/\//i.test(value) && !/[?&](X-Amz-|Signature|Expires|token=)/i.test(value);
const checks = {
  elevenPublishedProjects: projects.length === 11 && projects.every(project => project.status === "published"),
  eightGames: projects.filter(project => project.contentKind === "game").length === 8,
  threeApplications: applicationSlugs.every(slug => projects.some(project => project.slug === slug && project.contentKind === "application")),
  originalEightRemainGames: [...originalGameSlugs, ...openGameSlugs].every(slug => projects.some(project => project.slug === slug && project.contentKind === "game")),
  allHaveCurrentVersions: projects.every(project => project.currentVersionId && project.versionIds.includes(project.currentVersionId)),
  allHavePlayableManifests: projects.every(project => project.entryFile && project.manifest && Object.keys(project.manifest).length > 0),
  objectKeysOnly: projects.every(project => isObjectKey(project.coverKey) && isObjectKey(project.currentPackageKey) && Object.values(project.manifest ?? {}).every(isObjectKey)),
  allHavePublishedDevlogs: projects.every(project => project.publishedDevlogs > 0),
  applicationsShareDailyToolsSeries: projects.filter(project => applicationSlugs.includes(project.slug)).every(project => project.seriesId === dailyTools?.id),
  fiveCreators: creators.length === 5,
  fiveSeries: collections.length === 5,
  uniqueSlugs: new Set(projects.map(project => project.slug)).size === projects.length,
};
let versionSnapshotUnchanged: boolean | null = null;
const versionSnapshot = projects.map(project => ({ id: project.id, slug: project.slug, currentVersionId: project.currentVersionId, versionIds: project.versionIds, packageKeys: project.packageKeys }));
if (capture) writeFileSync(snapshotPath, JSON.stringify(versionSnapshot, null, 2));
if (compare) {
  if (!existsSync(snapshotPath)) throw new Error("catalog snapshot is missing; capture before the idempotence run");
  versionSnapshotUnchanged = JSON.stringify(readFileSync(snapshotPath, "utf8")) === JSON.stringify(JSON.stringify(versionSnapshot, null, 2));
  (checks as Record<string, boolean>).versionSnapshotUnchanged = versionSnapshotUnchanged;
}
const allPassed = Object.values(checks).every(Boolean);
console.log(JSON.stringify({ checks, versionSnapshotUnchanged, projects: projects.map(project => ({ ...project, manifestEntries: Object.keys(project.manifest ?? {}).length, manifest: undefined })), allPassed }, null, 2));
process.exit(allPassed ? 0 : 1);
