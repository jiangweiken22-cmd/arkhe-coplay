import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { games, gameVersions } from "@db/schema";
import { storage } from "../lib/storage";
import { authenticateRequest } from "../kimi/auth";
import { mimeForPath } from "../services/assets";

export const runtimeRoutes = new Hono();

export function runtimeRequestedPath(fullPath: string, versionId: string, entryFile: string) {
  const base = `/api/runtime/${versionId}`;
  if (fullPath === base || fullPath === `${base}/`) return entryFile;
  if (!fullPath.startsWith(`${base}/`)) return "";
  try { return decodeURIComponent(fullPath.slice(base.length + 1)); } catch { return ""; }
}

async function serveRuntime(c: Context) {
  const versionIdParam = c.req.param("versionId") ?? "";
  const versionId = Number(versionIdParam);
  if (!Number.isInteger(versionId) || versionId <= 0) return c.json({ error: "Invalid version" }, 400);
  const [row] = await getDb().select({ version: gameVersions, game: games }).from(gameVersions).innerJoin(games, eq(gameVersions.gameId, games.id)).where(eq(gameVersions.id, versionId)).limit(1);
  if (!row) return c.json({ error: "Version not found" }, 404);
  if (row.game.status !== "published") {
    let allowed = false;
    try { const user = await authenticateRequest(c.req.raw.headers); allowed = user.role === "admin" || user.id === row.game.creatorId; } catch { allowed = false; }
    if (!allowed) return c.json({ error: "Game is not published" }, 403);
  }
  const requested = runtimeRequestedPath(c.req.path, versionIdParam, row.version.entryFile);
  if (!requested || requested.includes("..") || requested.includes("\\") || requested.startsWith("/")) return c.json({ error: "Invalid path" }, 400);
  const key = row.version.manifest[requested];
  if (!key) return c.json({ error: "Asset not found" }, 404);
  const bytes = await storage.readFile({ fileKey: key });
  // Sandboxed games have an opaque origin. Proxying public runtime assets through
  // the existing same-origin API avoids third-party CORS failures for audio XHR
  // and fonts while the database continues to persist object keys only.
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
  c.header("X-Content-Type-Options", "nosniff");
  if (/\.html?$/i.test(requested)) {
    const html = Buffer.from(bytes).toString("utf8");
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", "no-store");
    c.header("Content-Security-Policy", "sandbox allow-scripts allow-pointer-lock; default-src 'self' https: data: blob:; script-src 'self' https: 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' https: 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; connect-src 'self' https: wss:; font-src 'self' https: data:; worker-src 'self' blob:; frame-src 'self' https:");
    return c.body(html);
  }
  c.header("Content-Type", mimeForPath(requested));
  c.header("Cache-Control", "public, max-age=3600");
  return c.body(Buffer.from(bytes));
}

runtimeRoutes.get("/:versionId", serveRuntime);
runtimeRoutes.get("/:versionId/*", serveRuntime);
