import "dotenv/config";
import { existsSync, unlinkSync } from "node:fs";
import { and, eq, inArray, like } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { auditLogs, creatorProfiles, notifications, opcBookmarks, opcEvents, opcMilestones, opcProjects, opcScenarios, users } from "../../db/schema";

const db = getDb();
const temporaryProjects = await db.select({ id: opcProjects.id, title: opcProjects.title }).from(opcProjects).where(like(opcProjects.title, "浏览器闭环 %"));
const projectIds = temporaryProjects.map(item => item.id);
const temporaryUsers = await db.select({ id: users.id }).from(users).where(like(users.unionId, "verify:browser:%"));
const userIds = temporaryUsers.map(item => item.id);
if (projectIds.length) {
  await db.delete(opcEvents).where(inArray(opcEvents.projectId, projectIds));
  await db.delete(opcScenarios).where(inArray(opcScenarios.projectId, projectIds));
  await db.delete(opcBookmarks).where(inArray(opcBookmarks.projectId, projectIds));
  await db.delete(opcMilestones).where(inArray(opcMilestones.projectId, projectIds));
  await db.delete(auditLogs).where(and(eq(auditLogs.entityType, "opc_project"), inArray(auditLogs.entityId, projectIds.map(String))));
  await db.delete(opcProjects).where(inArray(opcProjects.id, projectIds));
}
if (userIds.length) {
  await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds));
  await db.delete(notifications).where(inArray(notifications.userId, userIds));
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
}
const remainingProjects = await db.select({ id: opcProjects.id }).from(opcProjects).where(like(opcProjects.title, "浏览器闭环 %"));
const remainingUsers = await db.select({ id: users.id }).from(users).where(like(users.unionId, "verify:browser:%"));
if (existsSync("/tmp/playseed-browser-fixture.json")) unlinkSync("/tmp/playseed-browser-fixture.json");
const passed = remainingProjects.length === 0 && remainingUsers.length === 0;
console.log(JSON.stringify({ removedProjects: projectIds, removedUsers: userIds.length, remainingProjects: remainingProjects.length, remainingUsers: remainingUsers.length, passed }, null, 2));
process.exit(passed ? 0 : 1);
