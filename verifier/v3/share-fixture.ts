import "dotenv/config";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { and, eq, like } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { signSessionToken } from "../../api/kimi/session";
import { opcEvents, opcProjects, users } from "../../db/schema";

const fixturePath = "/tmp/playseed-v3-share-fixture.json";
const mode = process.argv[2] || "prepare";
const slug = "local-content-studio";
const db = getDb();

if (mode === "cleanup") {
  const fixture = existsSync(fixturePath) ? JSON.parse(readFileSync(fixturePath, "utf8")) as { projectId: number } : null;
  const projectId = fixture?.projectId ?? (await db.select({ id: opcProjects.id }).from(opcProjects).where(eq(opcProjects.slug, slug)).limit(1))[0]?.id;
  if (projectId) await db.delete(opcEvents).where(and(eq(opcEvents.projectId, projectId), like(opcEvents.sessionId, "verify-ui-share-%")));
  const remaining = projectId ? await db.select({ id: opcEvents.id }).from(opcEvents).where(and(eq(opcEvents.projectId, projectId), like(opcEvents.sessionId, "verify-ui-share-%"))) : [];
  if (remaining.length) throw new Error("分享验收事件未清理完整");
  if (existsSync(fixturePath)) unlinkSync(fixturePath);
  console.log(JSON.stringify({ cleaned: true, projectId, remainingTestEvents: remaining.length }));
  process.exit(0);
}

const [project] = await db.select().from(opcProjects).where(eq(opcProjects.slug, slug)).limit(1);
if (!project) throw new Error("缺少分享验收种子项目");
const [owner] = await db.select().from(users).where(eq(users.id, project.creatorId)).limit(1);
if (!owner) throw new Error("缺少分享验收种子创作者");
const token = await signSessionToken({ unionId: owner.unionId, clientId: "verifier" });
writeFileSync(fixturePath, JSON.stringify({ projectId: project.id, slug, token }), { mode: 0o600 });
console.log(JSON.stringify({ prepared: true, projectId: project.id, slug, ownerId: owner.id }));
process.exit(0);
