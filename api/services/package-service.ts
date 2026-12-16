import AdmZip from "adm-zip";
import { eq } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { fileAssets, games, gameVersions } from "@db/schema";
import { storage } from "../lib/storage";
import { mimeForPath } from "./assets";

const MAX_FILES = 1500;
const MAX_UNCOMPRESSED = 500 * 1024 * 1024;

async function uploadWithRetry(input: Parameters<typeof storage.uploadFile>[0]) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await storage.uploadFile(input);
    } catch (error) {
      const retryable = Boolean((error as { retryable?: boolean } | null)?.retryable);
      if (!retryable || attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  throw new Error("unreachable upload retry state");
}
const SAFE_EXTENSIONS = new Set([
  "html", "htm", "js", "mjs", "css", "json", "png", "jpg", "jpeg", "webp", "gif", "svg", "wasm",
  "mp3", "ogg", "wav", "mp4", "webm", "glb", "gltf", "bin", "ttf", "otf", "woff", "woff2", "eot", "txt",
  "xml", "ico", "data", "pck", "pak", "mem", "bundle", "unityweb", "symbols.json",
]);

const FORBIDDEN_EXECUTABLE_EXTENSIONS = new Set([
  "php", "phtml", "phar", "jsp", "jspx", "asp", "aspx",
  "sh", "bash", "zsh", "csh", "ksh", "bat", "cmd", "ps1",
  "exe", "dll", "so", "dylib", "msi", "com", "scr", "cgi", "pl", "py", "rb", "jar", "war",
]);

const ZIP_S_IFMT = 0o170000;
const ZIP_S_IFLNK = 0o120000;

function isZipSymlink(entry: AdmZip.IZipEntry) {
  const unixMode = (entry.header.attr >>> 16) & ZIP_S_IFMT;
  return unixMode === ZIP_S_IFLNK;
}

function extension(path: string) {
  const name = path.toLowerCase();
  return name.endsWith(".symbols.json") ? "symbols.json" : name.split(".").pop() ?? "";
}

function safePath(path: string) {
  return Boolean(path) && !path.startsWith("/") && !path.includes("\\") && !/^[a-z]:\//i.test(path)
    && !path.split("/").some((part) => part === ".." || part === "." || !part)
    && ![...path].some((character) => character.charCodeAt(0) <= 31);
}

export function inspectPackage(bytes: Buffer, fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    const source = bytes.toString("utf8", 0, Math.min(bytes.length, 1024 * 1024));
    if (!/<!doctype\s+html|<html[\s>]/i.test(source)) throw new Error("HTML 文件缺少有效的文档入口");
    return { entryFile: "index.html", entries: [{ path: "index.html", data: bytes }] };
  }
  if (!lower.endsWith(".zip")) throw new Error("仅支持 .html 或 .zip 运行包");
  let zip: AdmZip;
  try { zip = new AdmZip(bytes); } catch { throw new Error("ZIP 无法解析，请重新导出运行包"); }
  const zipEntries = zip.getEntries();
  if (zipEntries.length > MAX_FILES) throw new Error(`运行包文件数不能超过 ${MAX_FILES}`);
  let total = 0;
  const candidates: string[] = [];
  const paths = new Set<string>();
  for (const entry of zipEntries) {
    if (isZipSymlink(entry)) throw new Error(`运行包禁止包含符号链接：${entry.entryName}`);
    if (entry.isDirectory) continue;
    const path = entry.entryName.replace(/^\.\//, "");
    if (!safePath(path)) throw new Error(`运行包包含不安全路径：${entry.entryName}`);
    if (paths.has(path)) throw new Error(`运行包包含重复路径：${path}`);
    paths.add(path);
    const ext = extension(path);
    if (FORBIDDEN_EXECUTABLE_EXTENSIONS.has(ext)) throw new Error(`运行包包含不允许的可执行文件：${path}`);
    if (!SAFE_EXTENSIONS.has(ext)) throw new Error(`运行包包含不允许的文件：${path}`);
    const size = entry.header.size;
    const compressed = Math.max(1, entry.header.compressedSize);
    total += size;
    if (size > 100 * 1024 * 1024) throw new Error(`单个资源不能超过 100MB：${path}`);
    if (size / compressed > 250 && size > 1024 * 1024) throw new Error("检测到异常压缩比，请重新打包");
    if (/index\.html?$/i.test(path)) candidates.push(path);
  }
  if (total > MAX_UNCOMPRESSED) throw new Error("解压后的资源总量不能超过 500MB");
  candidates.sort((a, b) => a.split("/").length - b.split("/").length || a.length - b.length);
  const entryFile = candidates[0];
  if (!entryFile) throw new Error("运行包中未找到 index.html 入口");
  const entries = zipEntries.filter((entry) => !entry.isDirectory).map((entry) => ({
    path: entry.entryName.replace(/^\.\//, ""), data: entry.getData(),
  }));
  return { entryFile, entries };
}

export async function publishPackage(input: {
  bytes: Buffer;
  fileName: string;
  ownerId: number;
  gameId: number;
  version: string;
  changelog?: string;
}) {
  const { entryFile, entries } = inspectPackage(input.bytes, input.fileName);
  const safeVersion = input.version.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 30) || "1.0.0";
  const original = await uploadWithRetry({
    fileContent: input.bytes,
    fileName: `u/${input.ownerId}/packages/${input.gameId}/${safeVersion}/${input.fileName.replace(/[^\p{L}\p{N}._-]/gu, "-")}`,
    contentType: input.fileName.toLowerCase().endsWith(".zip") ? "application/zip" : "text/html; charset=utf-8",
  });
  const manifest: Record<string, string> = {};
  for (const entry of entries) {
    const saved = await uploadWithRetry({
      fileContent: entry.data,
      fileName: `u/${input.ownerId}/runtime/${input.gameId}/${safeVersion}/${entry.path}`,
      contentType: mimeForPath(entry.path),
    });
    manifest[entry.path] = saved.key;
  }
  const db = getDb();
  const [{ id }] = await db.insert(gameVersions).values({
    gameId: input.gameId,
    version: safeVersion,
    packageKey: original.key,
    entryFile,
    manifest,
    sizeBytes: input.bytes.length,
    changelog: input.changelog,
  }).returning({ id: gameVersions.id });
  await db.insert(fileAssets).values({
    ownerId: input.ownerId,
    key: original.key,
    name: original.fileName,
    size: original.size,
    contentType: original.contentType,
    purpose: "package",
  }).onConflictDoUpdate({
    target: fileAssets.key,
    set: { size: original.size, contentType: original.contentType },
  });
  await db.update(games).set({ currentVersionId: id }).where(eq(games.id, input.gameId));
  return { id, entryFile, fileCount: entries.length, size: input.bytes.length, key: original.key };
}
