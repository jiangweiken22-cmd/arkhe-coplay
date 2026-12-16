import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { and, eq } from "drizzle-orm";
import { authenticateRequest } from "../kimi/auth";
import { getDb } from "../queries/connection";
import { fileAssets, games, series } from "@db/schema";
import { storage } from "../lib/storage";
import { publishPackage } from "../services/package-service";

export const uploadRoutes = new Hono();

uploadRoutes.post("/presign", async (c) => {
  let user;
  try {
    user = await authenticateRequest(c.req.raw.headers);
  } catch {
    return c.json({ error: "请先登录后再获取上传签名" }, 401);
  }
  try {
    const body = (await c.req.json()) as {
      fileName?: string;
      contentType?: string;
      kind?: string;
    };
    const rawName = String(body.fileName || "").trim();
    const kind = String(body.kind || "content").trim();
    if (!rawName) return c.json({ error: "缺少 fileName" }, 400);
    if (!["package", "cover", "content", "agreement"].includes(kind)) {
      return c.json({ error: "不支持的上传类型" }, 400);
    }
    const safeBase = rawName.replace(/[^\p{L}\p{N}._-]/gu, "-");
    const presigned = await storage.createPresignedUploadUrl({
      fileName: `u/${user.id}/${kind}/${safeBase}`,
      contentType: body.contentType || undefined,
    });
    return c.json({ presigned }, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "生成上传签名失败";
    return c.json({ error: message }, 400);
  }
});

uploadRoutes.post(
  "/",
  bodyLimit({
    maxSize: 101 * 1024 * 1024,
    onError: (c) => c.json({ error: "文件不能超过 100MB" }, 413),
  }),
  async (c) => {
    let user;
    try {
      user = await authenticateRequest(c.req.raw.headers);
    } catch {
      return c.json({ error: "请先登录后再上传" }, 401);
    }
    try {
      const body = await c.req.parseBody();
      const file = body.file as
        | {
            arrayBuffer(): Promise<ArrayBuffer>;
            name: string;
            type: string;
            size: number;
          }
        | string;
      if (typeof file === "string" || !file?.arrayBuffer) {
        return c.json({ error: "请选择要上传的文件" }, 400);
      }
      if (file.size <= 0 || file.size > 100 * 1024 * 1024) {
        return c.json({ error: "文件为空或超过 100MB" }, 413);
      }
      const kind = String(body.kind || "");
      const bytes = Buffer.from(await file.arrayBuffer());
      const gameId = Number(body.gameId || 0);
      const seriesId = Number(body.seriesId || 0);
      if (kind === "package") {
        if (!gameId) return c.json({ error: "缺少作品 ID" }, 400);
        const [game] = await getDb()
          .select()
          .from(games)
          .where(and(eq(games.id, gameId), eq(games.creatorId, user.id)))
          .limit(1);
        if (!game) return c.json({ error: "无权修改该作品" }, 403);
        const version = String(body.version || "1.0.0").slice(0, 30);
        const result = await publishPackage({
          bytes,
          fileName: file.name,
          ownerId: user.id,
          gameId,
          version,
          changelog: String(body.changelog || "").slice(0, 5000),
        });
        return c.json({ asset: result }, 201);
      }
      if (!["cover", "content", "agreement"].includes(kind)) {
        return c.json({ error: "不支持的上传类型" }, 400);
      }
      const lower = file.name.toLowerCase();
      if (
        kind === "cover" &&
        (!/\.(png|jpe?g|webp)$/.test(lower) || file.size > 10 * 1024 * 1024)
      ) {
        return c.json({ error: "封面仅支持 10MB 内的 PNG、JPG 或 WebP" }, 400);
      }
      if (kind === "agreement" && !/\.(pdf|png|jpe?g|zip)$/.test(lower)) {
        return c.json({ error: "权属材料仅支持 PDF、图片或 ZIP" }, 400);
      }
      if (kind === "cover") {
        if (gameId) {
          const [game] = await getDb()
            .select({ id: games.id })
            .from(games)
            .where(and(eq(games.id, gameId), eq(games.creatorId, user.id)))
            .limit(1);
          if (!game) return c.json({ error: "无权修改该作品" }, 403);
        } else if (seriesId) {
          const [item] = await getDb()
            .select({ id: series.id })
            .from(series)
            .where(and(eq(series.id, seriesId), eq(series.creatorId, user.id)))
            .limit(1);
          if (!item) return c.json({ error: "无权修改该系列" }, 403);
        } else {
          return c.json({ error: "封面需要关联作品或系列" }, 400);
        }
      }
      const purpose = kind as "cover" | "content" | "agreement";
      const saved = await storage.uploadFile({
        fileContent: bytes,
        fileName: `u/${user.id}/${kind}/${file.name.replace(/[^\p{L}\p{N}._-]/gu, "-")}`,
        contentType: file.type || undefined,
      });
      await getDb().insert(fileAssets).values({
        ownerId: user.id,
        key: saved.key,
        name: saved.fileName,
        size: saved.size,
        contentType: saved.contentType,
        purpose,
      });
      if (kind === "cover") {
        if (gameId) {
          await getDb()
            .update(games)
            .set({ coverKey: saved.key, updatedAt: new Date() })
            .where(eq(games.id, gameId));
        } else if (seriesId) {
          await getDb()
            .update(series)
            .set({ coverKey: saved.key, updatedAt: new Date() })
            .where(eq(series.id, seriesId));
        }
      }
      return c.json({ asset: saved }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "上传失败";
      return c.json({ error: message }, 400);
    }
  },
);
