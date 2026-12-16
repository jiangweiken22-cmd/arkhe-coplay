import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { games, gameVersions } from "@db/schema";
import { StorageError, storage } from "../lib/storage";
import { authenticateRequest } from "../kimi/auth";
import { mimeForPath } from "../services/assets";

export const runtimeRoutes = new Hono();

const SANDBOX_DOCUMENT_CSP =
  "sandbox allow-scripts allow-pointer-lock allow-forms allow-modals; default-src 'self' https: data: blob:; script-src 'self' https: 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' https: 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; connect-src 'self' https: wss:; font-src 'self' https: data:; worker-src 'self' blob:; frame-src 'self' https:";

export function runtimeRequestedPath(fullPath: string, versionId: string, entryFile: string) {
  const base = `/api/runtime/${versionId}`;
  if (fullPath === base || fullPath === `${base}/`) return entryFile;
  if (!fullPath.startsWith(`${base}/`)) return "";
  try {
    return decodeURIComponent(fullPath.slice(base.length + 1));
  } catch {
    return "";
  }
}

async function serveRuntime(c: Context) {
  const versionIdParam = c.req.param("versionId") ?? "";
  const versionId = Number(versionIdParam);
  if (!Number.isInteger(versionId) || versionId <= 0) {
    return c.json({ error: "Invalid version" }, 400);
  }
  const [row] = await getDb()
    .select({ version: gameVersions, game: games })
    .from(gameVersions)
    .innerJoin(games, eq(gameVersions.gameId, games.id))
    .where(eq(gameVersions.id, versionId))
    .limit(1);
  if (!row) return c.json({ error: "Version not found" }, 404);

  if (row.game.status !== "published") {
    let allowed = false;
    try {
      const user = await authenticateRequest(c.req.raw.headers);
      allowed = user.role === "admin" || user.id === row.game.creatorId;
    } catch {
      allowed = false;
    }
    if (!allowed) return c.json({ error: "Game is not published" }, 403);
  }

  const requested = runtimeRequestedPath(c.req.path, versionIdParam, row.version.entryFile);
  if (
    !requested ||
    requested.includes("..") ||
    requested.includes("\\") ||
    requested.startsWith("/") ||
    requested.split("/").some((seg) => seg === "." || seg === ".." || !seg)
  ) {
    return c.json({ error: "Invalid path" }, 400);
  }

  const key = row.version.manifest[requested];
  if (!key && requested === "index.html" && row.version.entryFile !== "index.html") {
    const nestedKey = row.version.manifest[row.version.entryFile];
    if (nestedKey) {
      return c.redirect(`/api/runtime/${versionId}/${row.version.entryFile}`, 302);
    }
  }
  if (!key) return c.json({ error: "Asset not found" }, 404);

  let bytes: Uint8Array;
  try {
    bytes = await storage.readFile({ fileKey: key });
  } catch (err) {
    if (err instanceof StorageError && err.code === "STORAGE_OBJECT_NOT_FOUND") {
      return c.json({ error: "Asset not found" }, 404);
    }
    throw err;
  }

  // Opaque-origin sandbox static serving: strict whitelisted MIME, nosniff, no credentials injected.
  const isPublished = row.game.status === "published";
  c.header("Access-Control-Allow-Origin", "*");
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
  c.header("Cross-Origin-Opener-Policy", "same-origin");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );

  if (/\.(html?|svg|xml)$/i.test(requested)) {
    c.header("Content-Security-Policy", SANDBOX_DOCUMENT_CSP);
  }

  if (/\.html?$/i.test(requested)) {
    const html = Buffer.from(bytes).toString("utf8");
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", isPublished ? "no-store" : "private, no-store");
    if (!isPublished) c.header("Vary", "Cookie");
    return c.body(html);
  }

  c.header("Content-Type", mimeForPath(requested));
  if (isPublished) {
    c.header("Cache-Control", "public, max-age=3600");
  } else {
    c.header("Cache-Control", "private, no-store");
    c.header("Vary", "Cookie");
  }
  return c.body(Buffer.from(bytes));
}

runtimeRoutes.get("/:versionId", serveRuntime);
runtimeRoutes.get("/:versionId/*", serveRuntime);
