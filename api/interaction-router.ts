import { z } from "zod";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import {
  auditLogs,
  creatorProfiles,
  games,
  interactionMessages,
  interactionThreads,
  notifications,
  users,
} from "@db/schema";
import { awardPoints } from "./services/points";

const targetInput = z.object({
  targetType: z.literal("game"),
  targetId: z.number().int().positive(),
});

async function publicTarget(targetId: number) {
  const [game] = await getDb().select().from(games).where(and(eq(games.id, targetId), eq(games.status, "published"))).limit(1);
  if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "作品不存在或尚未公开" });
  return { creatorId: game.creatorId, title: game.title, slug: game.slug, gameId: game.id };
}

async function threadRows(where?: SQL) {
  const rows = await getDb().select({
    thread: interactionThreads,
    playerName: users.name,
    creatorName: creatorProfiles.displayName,
    gameTitle: games.title,
    gameSlug: games.slug,
  }).from(interactionThreads)
    .leftJoin(users, eq(interactionThreads.playerId, users.id))
    .leftJoin(creatorProfiles, eq(interactionThreads.creatorId, creatorProfiles.userId))
    .leftJoin(games, eq(interactionThreads.gameId, games.id))
    .where(where).orderBy(desc(interactionThreads.lastMessageAt)).limit(100);
  const ids = rows.map(row => row.thread.id);
  const messages = ids.length ? await getDb().select().from(interactionMessages).where(inArray(interactionMessages.threadId, ids)).orderBy(asc(interactionMessages.createdAt)) : [];
  return rows.map(row => ({
    ...row.thread,
    playerName: row.playerName ?? `玩家 ${row.thread.playerId}`,
    creatorName: row.creatorName ?? `创作者 ${row.thread.creatorId}`,
    targetType: "game" as const,
    targetTitle: row.gameTitle ?? "作品已下架",
    targetSlug: row.gameSlug ?? null,
    messageCount: messages.filter(item => item.threadId === row.thread.id).length,
    preview: messages.find(item => item.threadId === row.thread.id)?.body ?? "",
  }));
}

async function participantThread(threadId: number, userId: number) {
  const [thread] = await getDb().select().from(interactionThreads).where(eq(interactionThreads.id, threadId)).limit(1);
  if (!thread || (thread.creatorId !== userId && thread.playerId !== userId)) throw new TRPCError({ code: "NOT_FOUND", message: "话题不存在或你不属于这次对话" });
  return thread;
}

export const interactionRouter = createRouter({
  list: publicQuery.input(targetInput).query(async ({ input }) => {
    const target = await publicTarget(input.targetId);
    const threads = await threadRows(eq(interactionThreads.gameId, input.targetId));
    return { target, threads };
  }),

  detail: publicQuery.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const [thread] = await threadRows(eq(interactionThreads.id, input.id));
    if (!thread) throw new TRPCError({ code: "NOT_FOUND", message: "话题不存在" });
    if (!thread.gameId) throw new TRPCError({ code: "NOT_FOUND", message: "关联作品不存在" });
    const target = await publicTarget(thread.gameId);
    const messages = await getDb().select({ message: interactionMessages, senderName: users.name }).from(interactionMessages)
      .leftJoin(users, eq(interactionMessages.senderId, users.id))
      .where(eq(interactionMessages.threadId, input.id)).orderBy(asc(interactionMessages.createdAt));
    return {
      thread,
      target,
      messages: messages.map(row => ({
        ...row.message,
        senderName: row.senderName ?? `用户 ${row.message.senderId}`,
        senderRole: row.message.senderId === thread.creatorId ? "creator" as const : "player" as const,
      })),
      viewerRole: ctx.user?.id === thread.creatorId ? "creator" as const : ctx.user?.id === thread.playerId ? "player" as const : "visitor" as const,
    };
  }),

  create: authedQuery.input(targetInput.extend({
    title: z.string().trim().min(4).max(140),
    body: z.string().trim().min(10).max(5000),
  })).mutation(async ({ ctx, input }) => {
    const target = await publicTarget(input.targetId);
    if (target.creatorId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "这是你的内容，请在创作者互动后台回复玩家" });
    const id = getDb().transaction((tx) => {
      const [{ id: threadId }] = tx.insert(interactionThreads).values({
        creatorId: target.creatorId,
        playerId: ctx.user.id,
        gameId: target.gameId,
        title: input.title,
        lastMessageBy: ctx.user.id,
      }).returning({ id: interactionThreads.id }).all();
      tx.insert(interactionMessages).values({ threadId, senderId: ctx.user.id, body: input.body }).run();
      return threadId;
    });
    await awardPoints({ userId: ctx.user.id, sourceKey: "thread", sourceId: id, note: `发起话题「${input.title}」` });
    await getDb().insert(notifications).values({ userId: target.creatorId, title: `《${target.title}》有新的玩家话题`, content: `${ctx.user.name || "玩家"}：${input.title}`, link: `/studio/interactions?thread=${id}` });
    return { id };
  }),

  mine: authedQuery.query(async ({ ctx }) => threadRows(eq(interactionThreads.playerId, ctx.user.id))),

  creatorInbox: authedQuery.query(async ({ ctx }) => threadRows(eq(interactionThreads.creatorId, ctx.user.id))),

  reply: authedQuery.input(z.object({
    threadId: z.number().int().positive(),
    body: z.string().trim().min(2).max(5000),
  })).mutation(async ({ ctx, input }) => {
    const thread = await participantThread(input.threadId, ctx.user.id);
    const isCreator = thread.creatorId === ctx.user.id;
    getDb().transaction((tx) => {
      tx.insert(interactionMessages).values({ threadId: thread.id, senderId: ctx.user.id, body: input.body }).run();
      tx.update(interactionThreads).set({ status: isCreator ? "answered" : "open", lastMessageAt: new Date(), lastMessageBy: ctx.user.id, updatedAt: new Date() }).where(eq(interactionThreads.id, thread.id)).run();
    });
    if (isCreator) await awardPoints({ userId: ctx.user.id, sourceKey: "creator_reply", sourceId: thread.id, note: `首次回复玩家话题「${thread.title}」` });
    const recipientId = isCreator ? thread.playerId : thread.creatorId;
    await getDb().insert(notifications).values({
      userId: recipientId,
      title: `话题「${thread.title}」有新回复`,
      content: input.body.slice(0, 180),
      link: isCreator ? `/interactions?thread=${thread.id}` : `/studio/interactions?thread=${thread.id}`,
    });
    return { ok: true };
  }),

  resolve: authedQuery.input(z.object({ threadId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const thread = await participantThread(input.threadId, ctx.user.id);
    await getDb().update(interactionThreads).set({ status: "resolved" }).where(eq(interactionThreads.id, thread.id));
    const recipientId = thread.creatorId === ctx.user.id ? thread.playerId : thread.creatorId;
    await getDb().insert(notifications).values({ userId: recipientId, title: `话题「${thread.title}」已标记解决`, content: "如仍有新问题，可以继续回复，话题会重新进入待处理状态。", link: thread.creatorId === ctx.user.id ? `/interactions?thread=${thread.id}` : `/studio/interactions?thread=${thread.id}` });
    await getDb().insert(auditLogs).values({ actorId: ctx.user.id, action: "interaction.resolved", entityType: "interaction_thread", entityId: String(thread.id), detail: thread.title });
    return { ok: true };
  }),
});
