import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { contentItems, fileAssets, games, gameVersions, ipProjects, series } from "@db/schema";
import { storage } from "./lib/storage";

async function ownedAsset(key: string, user: { id: number; role: "user" | "admin" }) {
  const [asset] = await getDb().select().from(fileAssets).where(eq(fileAssets.key, key)).limit(1);
  if (!asset || (asset.ownerId !== user.id && user.role !== "admin")) throw new TRPCError({ code: "FORBIDDEN" });
  return asset;
}

export const fileRouter = createRouter({
  list: authedQuery.query(({ ctx }) => getDb().select().from(fileAssets).where(eq(fileAssets.ownerId, ctx.user.id))),
  url: authedQuery.input(z.object({ key: z.string().min(1).max(512), download: z.boolean().default(false) })).query(async ({ ctx, input }) => {
    await ownedAsset(input.key, ctx.user);
    return storage.getPresignedUrl({ key: input.key, download: input.download });
  }),
  remove: authedQuery.input(z.object({ key: z.string().min(1).max(512) })).mutation(async ({ ctx, input }) => {
    const asset = await ownedAsset(input.key, ctx.user);
    const db = getDb();
    const [version, game, serie, content, agreement] = await Promise.all([
      db.select({ id: gameVersions.id }).from(gameVersions).where(eq(gameVersions.packageKey, input.key)).limit(1),
      db.select({ id: games.id }).from(games).where(eq(games.coverKey, input.key)).limit(1),
      db.select({ id: series.id }).from(series).where(eq(series.coverKey, input.key)).limit(1),
      db.select({ id: contentItems.id }).from(contentItems).where(eq(contentItems.assetKey, input.key)).limit(1),
      db.select({ id: ipProjects.id }).from(ipProjects).where(eq(ipProjects.agreementKey, input.key)).limit(1),
    ]);
    if (version.length || game.length || serie.length || content.length || agreement.length) throw new TRPCError({ code: "BAD_REQUEST", message: "文件仍被业务内容引用，请先解除关联" });
    await storage.deleteFile({ fileKey: input.key });
    if (ctx.user.role === "admin") await db.delete(fileAssets).where(eq(fileAssets.key, input.key));
    else await db.delete(fileAssets).where(and(eq(fileAssets.key, input.key), eq(fileAssets.ownerId, asset.ownerId)));
    return { ok: true };
  }),
});
