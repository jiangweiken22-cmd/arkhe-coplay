import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  MAX_UPLOAD_BYTES,
  StorageError,
  assertValidStorageKey,
  storage,
  verifyLocalStorageSignature,
} from "../lib/storage";

export const storageRoutes = new Hono();

const SAFE_OBJECT_MIMES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  json: "application/json; charset=utf-8",
  zip: "application/zip",
};

function decodeStorageKeyFromPath(fullPath: string, prefix: string): string | null {
  if (!fullPath.startsWith(prefix)) return null;
  const raw = fullPath.slice(prefix.length);
  if (!raw) return null;
  try {
    const key = raw
      .split("/")
      .map((part) => decodeURIComponent(part))
      .join("/");
    assertValidStorageKey(key, "key");
    return key;
  } catch {
    return null;
  }
}

function safeFileNameHeader(key: string): string {
  const base = key.split("/").pop() || "download";
  return encodeURIComponent(base);
}

async function handleGetObject(c: Context) {
  const key = decodeStorageKeyFromPath(c.req.path, "/api/storage/object/");
  if (!key) return c.json({ error: "Invalid object key" }, 400);

  const exp = Number(c.req.query("exp") ?? "0");
  const sig = c.req.query("sig") ?? "";
  const download = c.req.query("download") === "1";
  const dlFlag = download ? "1" : "0";

  if (!verifyLocalStorageSignature(`GET\n${key}\n${exp}\n${dlFlag}`, sig, exp)) {
    return c.json({ error: "Invalid or expired object signature" }, 403);
  }

  try {
    const ext = (key.split(".").pop() ?? "").toLowerCase();
    const contentType = SAFE_OBJECT_MIMES[ext] ?? "application/octet-stream";
    const forceAttachment = download || !(ext in SAFE_OBJECT_MIMES);

    c.header("X-Content-Type-Options", "nosniff");
    c.header("Cross-Origin-Resource-Policy", "same-origin");
    c.header(
      "Content-Security-Policy",
      "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'",
    );
    c.header("Content-Type", contentType);
    c.header("Cache-Control", "private, max-age=300");
    if (forceAttachment) {
      c.header(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${safeFileNameHeader(key)}`,
      );
    }

    if (c.req.method === "HEAD") {
      const meta = await storage.headFile({ fileKey: key });
      c.header("Content-Length", String(meta.size));
      return c.body(null, 200);
    }

    const bytes = await storage.readFile({ fileKey: key });
    c.header("Content-Length", String(bytes.byteLength));
    return c.body(Buffer.from(bytes), 200);
  } catch (err) {
    if (err instanceof StorageError && err.code === "STORAGE_OBJECT_NOT_FOUND") {
      return c.json({ error: "Object not found" }, 404);
    }
    if (err instanceof StorageError && err.code === "STORAGE_FORBIDDEN") {
      return c.json({ error: "Forbidden" }, 403);
    }
    return c.json({ error: "Failed to read object" }, 500);
  }
}

storageRoutes.on(["GET", "HEAD"], "/object/*", handleGetObject);

storageRoutes.put(
  "/upload/*",
  bodyLimit({
    maxSize: MAX_UPLOAD_BYTES + 1024 * 1024,
    onError: (c) => c.json({ error: "文件不能超过 100MB" }, 413),
  }),
  async (c) => {
    const key = decodeStorageKeyFromPath(c.req.path, "/api/storage/upload/");
    if (!key) return c.json({ error: "Invalid upload key" }, 400);

    const exp = Number(c.req.query("exp") ?? "0");
    const ct = c.req.query("ct") ?? "application/octet-stream";
    const sig = c.req.query("sig") ?? "";

    if (!verifyLocalStorageSignature(`PUT\n${key}\n${exp}\n${ct}`, sig, exp)) {
      return c.json({ error: "Invalid or expired upload signature" }, 403);
    }

    const buf = new Uint8Array(await c.req.arrayBuffer());
    if (buf.byteLength <= 0 || buf.byteLength > MAX_UPLOAD_BYTES) {
      return c.json({ error: "文件为空或超过 100MB" }, 413);
    }

    try {
      const saved = await storage.writeLocalObject(key, buf, ct);
      return c.json({ asset: saved }, 201);
    } catch (err) {
      const message = err instanceof Error ? err.message : "上传写入失败";
      return c.json({ error: message }, 400);
    }
  },
);
