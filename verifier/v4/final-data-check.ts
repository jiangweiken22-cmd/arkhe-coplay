import "dotenv/config";
import { like } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import {
  creatorOrders,
  games,
  interactionMessages,
  interactionThreads,
  opcMilestones,
  opcProjects,
  playSessions,
  pointAccounts,
  pointLedger,
  revenueShareRules,
  settlementEntries,
  users,
} from "../../db/schema";

const db = getDb();
const count = async (table: any) => (await db.select({ id: table.id }).from(table)).length;
const [legacyUsers, legacyGames, legacyOpc, legacyMilestones, legacyPlaySessions] = await Promise.all([
  count(users), count(games), count(opcProjects), count(opcMilestones), count(playSessions),
]);
const [orders, threads, messages, settlements, rules, accounts, ledger] = await Promise.all([
  count(creatorOrders), count(interactionThreads), count(interactionMessages), count(settlementEntries),
  count(revenueShareRules), count(pointAccounts), count(pointLedger),
]);
const temporaryUsers = await db.select({ id: users.id }).from(users).where(like(users.unionId, "verify:%"));
const legacy = { users: legacyUsers, games: legacyGames, opcProjects: legacyOpc, opcMilestones: legacyMilestones, playSessions: legacyPlaySessions };
const v4TemporaryData = { orders, threads, messages, settlements, rules, pointAccounts: accounts, pointLedger: ledger, temporaryUsers: temporaryUsers.length };
const checks = {
  legacyUsers: legacyUsers === 3,
  legacyGames: legacyGames === 4,
  legacyOpcProjects: legacyOpc === 4,
  legacyOpcMilestones: legacyMilestones === 16,
  legacyPlaySessions: legacyPlaySessions === 4,
  allV4AcceptanceDataRemoved: Object.values(v4TemporaryData).every(value => value === 0),
};
console.log(JSON.stringify({ checks, legacy, v4TemporaryData, allPassed: Object.values(checks).every(Boolean) }, null, 2));
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
