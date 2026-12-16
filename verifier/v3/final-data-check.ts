import "dotenv/config";
import { inArray, like } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { gameEvents, games, opcEvents, opcMilestones, opcProjects, playSessions, users } from "../../db/schema";

const db = getDb();
const seedSlugs = ["local-content-studio", "crossborder-listing-clinic", "county-family-playbook", "night-work-interview-letter"];
const allProjects = await db.select().from(opcProjects);
const seedProjects = allProjects.filter(item => seedSlugs.includes(item.slug));
const projectIds = seedProjects.map(item => item.id);
const milestones = projectIds.length ? await db.select().from(opcMilestones).where(inArray(opcMilestones.projectId, projectIds)) : [];
const milestoneCounts = Object.fromEntries(seedProjects.map(project => [project.slug, milestones.filter(item => item.projectId === project.id).length]));
const [tempUsers, tempGames, tempOpcEvents, tempGameEvents, tempPlaySessions] = await Promise.all([
  db.select({ id: users.id }).from(users).where(like(users.unionId, "verify:%")),
  db.select({ id: games.id }).from(games).where(like(games.slug, "verify-%")),
  db.select({ id: opcEvents.id }).from(opcEvents).where(like(opcEvents.sessionId, "verify-%")),
  db.select({ id: gameEvents.id }).from(gameEvents).where(like(gameEvents.sessionId, "verify-%")),
  db.select({ id: playSessions.id }).from(playSessions).where(like(playSessions.id, "verify-%")),
]);
const publishedSeedGames = (await db.select().from(games)).filter(item => ["weekly-escape", "client-sorter", "rooftop-garden", "night-store"].includes(item.slug) && item.status === "published");
const checks = {
  exactlyFourOpcProjects: allProjects.length === 4,
  allSeedOpcPresentAndPublished: seedProjects.length === 4 && seedProjects.every(item => item.status === "published"),
  fourMilestonesPerProject: Object.values(milestoneCounts).every(count => count === 4) && milestones.length === 16,
  fourOriginalGamesRemain: publishedSeedGames.length === 4,
  noTemporaryUsers: tempUsers.length === 0,
  noTemporaryGames: tempGames.length === 0,
  noTemporaryOpcEvents: tempOpcEvents.length === 0,
  noTemporaryGameEvents: tempGameEvents.length === 0,
  noTemporaryPlaySessions: tempPlaySessions.length === 0,
};
console.log(JSON.stringify({ checks, milestoneCounts, totals: { opcProjects: allProjects.length, opcMilestones: milestones.length, temporaryUsers: tempUsers.length, temporaryGames: tempGames.length, temporaryOpcEvents: tempOpcEvents.length, temporaryGameEvents: tempGameEvents.length, temporaryPlaySessions: tempPlaySessions.length }, allPassed: Object.values(checks).every(Boolean) }, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
