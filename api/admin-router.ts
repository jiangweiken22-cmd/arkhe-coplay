import { z } from "zod";
import { desc, eq, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, adminQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { auditLogs, brandBriefs, complaints, contentItems, creatorProfiles, gameEvents, games, ipProjects, notifications, playSessions, projectMilestones, series, users } from "@db/schema";
import { signedUrls } from "./services/assets";

async function audit(actorId: number, action: string, entityType: string, entityId: number | string, detail?: string) {
  await getDb().insert(auditLogs).values({ actorId, action, entityType, entityId: String(entityId), detail });
}

export const adminRouter = createRouter({
  overview: adminQuery.query(async () => {
    const db = getDb();
    const [gameRows, complaintRows, ipRows, briefRows, sessions, events, logs, contentRows] = await Promise.all([
      db.select({ game: games, creatorName: creatorProfiles.displayName, userName: users.name }).from(games).leftJoin(creatorProfiles, eq(games.creatorId, creatorProfiles.userId)).leftJoin(users, eq(games.creatorId, users.id)).orderBy(desc(games.updatedAt)),
      db.select({ complaint: complaints, gameTitle: games.title }).from(complaints).innerJoin(games, eq(complaints.gameId, games.id)).orderBy(desc(complaints.createdAt)),
      db.select({ project: ipProjects, seriesTitle: series.title, characterName: series.characterName }).from(ipProjects).innerJoin(series, eq(ipProjects.seriesId, series.id)).orderBy(desc(ipProjects.updatedAt)),
      db.select({ brief: brandBriefs, seriesTitle: series.title }).from(brandBriefs).leftJoin(series, eq(brandBriefs.matchedSeriesId, series.id)).orderBy(desc(brandBriefs.updatedAt)),
      db.select().from(playSessions),
      db.select().from(gameEvents),
      db.select({ log: auditLogs, actorName: users.name }).from(auditLogs).leftJoin(users, eq(auditLogs.actorId, users.id)).orderBy(desc(auditLogs.createdAt)).limit(40),
      db.select().from(contentItems).orderBy(desc(contentItems.updatedAt)).limit(100),
    ]);
    const briefIds = briefRows.map((row) => row.brief.id);
    const milestones = briefIds.length ? await db.select().from(projectMilestones).where(inArray(projectMilestones.briefId, briefIds)).orderBy(projectMilestones.sortOrder) : [];
    const urls = await signedUrls(gameRows.map((row) => row.game.coverKey));
    const allSeries = await db.select({ id: series.id, title: series.title, creatorId: series.creatorId }).from(series).orderBy(desc(series.updatedAt));
    return {
      games: gameRows.map((row) => ({ ...row.game, creatorName: row.creatorName ?? row.userName ?? "未知创作者", coverUrl: row.game.coverKey ? urls.get(row.game.coverKey) ?? null : null })),
      complaints: complaintRows,
      ipProjects: ipRows,
      briefs: briefRows.map((row) => ({ ...row.brief, seriesTitle: row.seriesTitle, milestones: milestones.filter((item) => item.briefId === row.brief.id) })),
      series: allSeries,
      content: contentRows,
      logs,
      totals: { pending: gameRows.filter((row) => row.game.status === "pending").length, published: gameRows.filter((row) => row.game.status === "published").length, openComplaints: complaintRows.filter((row) => row.complaint.status === "open").length, plays: sessions.length, effectiveRate: sessions.length ? Math.round(sessions.filter((item) => item.effective).length / sessions.length * 100) : 0, shares: events.filter((event) => event.type === "share").length, activeBriefs: briefRows.filter((row) => !["accepted", "closed"].includes(row.brief.status)).length },
    };
  }),
  moderateGame: adminQuery.input(z.object({ id: z.number().int().positive(), status: z.enum(["published", "rejected", "archived"]), note: z.string().trim().max(2000).optional(), featured: z.boolean().optional() })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [game] = await db.select().from(games).where(eq(games.id, input.id)).limit(1);
    if (!game) throw new TRPCError({ code: "NOT_FOUND" });
    if (input.status === "published" && !game.currentVersionId) throw new TRPCError({ code: "BAD_REQUEST", message: "作品缺少可运行版本" });
    await db.update(games).set({ status: input.status, moderationNote: input.note, featured: input.featured ?? game.featured, publishedAt: input.status === "published" ? game.publishedAt ?? new Date() : game.publishedAt }).where(eq(games.id, input.id));
    await db.insert(notifications).values({ userId: game.creatorId, title: `《${game.title}》审核状态已更新`, content: input.status === "published" ? "作品已上架开放体验。" : input.note || `作品状态调整为 ${input.status}。`, link: "/studio" });
    await audit(ctx.user.id, `game.${input.status}`, "game", input.id, input.note);
    return { ok: true };
  }),
  updateGameFlags: adminQuery.input(z.object({ id: z.number().int().positive(), featured: z.boolean().optional(), zone: z.enum(["open", "incubation"]).optional() })).mutation(async ({ ctx, input }) => {
    const { id, ...values } = input;
    await getDb().update(games).set(values).where(eq(games.id, id));
    await audit(ctx.user.id, "game.flags", "game", id, JSON.stringify(values));
    return { ok: true };
  }),
  handleComplaint: adminQuery.input(z.object({ id: z.number().int().positive(), status: z.enum(["resolved", "dismissed"]), resolution: z.string().trim().min(2).max(3000) })).mutation(async ({ ctx, input }) => {
    await getDb().update(complaints).set({ status: input.status, resolution: input.resolution, handledBy: ctx.user.id }).where(eq(complaints.id, input.id));
    await audit(ctx.user.id, `complaint.${input.status}`, "complaint", input.id, input.resolution);
    return { ok: true };
  }),
  saveIpProject: adminQuery.input(z.object({
    seriesId: z.number().int().positive(), stage: z.enum(["observed", "review", "signing", "artwork", "rights", "ready", "licensed"]),
    potentialScore: z.number().int().min(0).max(100), rightsNotes: z.string().max(8000).optional(), copyrightNo: z.string().max(100).optional(),
    trademarkNo: z.string().max(100).optional(), agreementKey: z.string().max(512).optional(),
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [item] = await db.select().from(series).where(eq(series.id, input.seriesId)).limit(1);
    if (!item) throw new TRPCError({ code: "NOT_FOUND" });
    const [existing] = await db.select().from(ipProjects).where(eq(ipProjects.seriesId, input.seriesId)).limit(1);
    if (existing) await db.update(ipProjects).set(input).where(eq(ipProjects.id, existing.id));
    else await db.insert(ipProjects).values({ ...input, ownerId: item.creatorId });
    await audit(ctx.user.id, "ip.save", "series", input.seriesId, `${input.stage} / ${input.potentialScore}`);
    return { ok: true };
  }),
  updateBrief: adminQuery.input(z.object({
    id: z.number().int().positive(), status: z.enum(["submitted", "review", "matched", "in_production", "delivered", "accepted", "closed"]),
    matchedSeriesId: z.number().int().positive().nullable().optional(), deliveryNotes: z.string().max(10000).optional(),
  })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const { id, ...values } = input;
    const [previous] = await db.select({ matchedSeriesId: brandBriefs.matchedSeriesId }).from(brandBriefs).where(eq(brandBriefs.id, id)).limit(1);
    await db.update(brandBriefs).set({ ...values, ownerId: ctx.user.id }).where(eq(brandBriefs.id, id));
    if (input.matchedSeriesId && previous?.matchedSeriesId !== input.matchedSeriesId) {
      const [item] = await db.select().from(series).where(eq(series.id, input.matchedSeriesId)).limit(1);
      if (item) await db.insert(notifications).values({ userId: item.creatorId, title: "你的系列收到品牌合作匹配", content: "运营团队已将你的系列纳入品牌项目，请前往创作者中心查看里程碑。", link: "/studio/collaborations" });
    }
    await audit(ctx.user.id, `brand.${input.status}`, "brand_brief", id, input.deliveryNotes);
    return { ok: true };
  }),
  addMilestone: adminQuery.input(z.object({ briefId: z.number().int().positive(), title: z.string().trim().min(2).max(120), detail: z.string().max(3000).optional(), dueDate: z.date().optional(), sortOrder: z.number().int().min(0).max(999).default(0) })).mutation(async ({ ctx, input }) => {
    const [{ id }] = await getDb().insert(projectMilestones).values(input).returning({ id: projectMilestones.id });
    await audit(ctx.user.id, "milestone.add", "brand_brief", input.briefId, input.title);
    return { id };
  }),
  updateMilestone: adminQuery.input(z.object({ id: z.number().int().positive(), status: z.enum(["pending", "in_progress", "done"]), detail: z.string().max(3000).optional() })).mutation(async ({ ctx, input }) => {
    await getDb().update(projectMilestones).set({ status: input.status, detail: input.detail, completedAt: input.status === "done" ? new Date() : null }).where(eq(projectMilestones.id, input.id));
    await audit(ctx.user.id, "milestone.update", "milestone", input.id, input.status);
    return { ok: true };
  }),
  moderateContent: adminQuery.input(z.object({ id: z.number().int().positive(), status: z.enum(["editing", "published", "analyzed"]) })).mutation(async ({ ctx, input }) => {
    const db = getDb();
    const [item] = await db.select().from(contentItems).where(eq(contentItems.id, input.id)).limit(1);
    if (!item) throw new TRPCError({ code: "NOT_FOUND" });
    await db.update(contentItems).set({ status: input.status, publishedAt: input.status === "published" ? item.publishedAt ?? new Date() : item.publishedAt }).where(eq(contentItems.id, input.id));
    await db.insert(notifications).values({ userId: item.creatorId, title: `内容《${item.title}》状态更新`, content: `当前状态：${input.status}`, link: "/studio/content" });
    await audit(ctx.user.id, `content.${input.status}`, "content", input.id);
    return { ok: true };
  }),
});
