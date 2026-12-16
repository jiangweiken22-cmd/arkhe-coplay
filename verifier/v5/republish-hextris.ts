import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";
import { eq } from "drizzle-orm";
import { getDb } from "../../api/queries/connection";
import { storage } from "../../api/lib/storage";
import { inspectPackage } from "../../api/services/package-service";
import { mimeForPath } from "../../api/services/assets";
import { fileAssets, games, gameVersions } from "../../db/schema";

const here = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.join(here, "../../db/seed-content/open-games/hextris");
const targetVersion = "1.0.0-playseed.3";
const changedPaths = new Set(["index.html", "ADAPTATION.txt", "playseed-adapter.js"]);

async function uploadWithRetry(input: Parameters<typeof storage.uploadFile>[0]) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await storage.uploadFile(input);
    } catch (error) {
      if (!(error as { retryable?: boolean } | null)?.retryable || attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  throw new Error("unreachable upload retry state");
}

async function main() {
  const db = getDb();
  const [game] = await db.select().from(games).where(eq(games.slug, "open-hextris")).limit(1);
  if (!game) throw new Error("open-hextris is not seeded");
  const [current] = await db.select().from(gameVersions).where(eq(gameVersions.id, game.currentVersionId ?? 0)).limit(1);
  if (!current) throw new Error("open-hextris has no current package");
  if (current.version === targetVersion) {
    console.log(JSON.stringify({ slug: game.slug, gameId: game.id, versionId: current.id, version: current.version, skipped: true }));
    return;
  }
  const zip = new AdmZip();
  zip.addLocalFolder(packageDir);
  const bytes = zip.toBuffer();
  const { entryFile, entries } = inspectPackage(bytes, "open-hextris.zip");
  if (entries.length !== Object.keys(current.manifest).length || entries.some(entry => !current.manifest[entry.path])) {
    throw new Error("incremental package paths differ from the current manifest");
  }
  const original = await uploadWithRetry({
    fileContent: bytes,
    fileName: `u/${game.creatorId}/packages/${game.id}/${targetVersion}/open-hextris.zip`,
    contentType: "application/zip",
  });
  const manifest = { ...current.manifest };
  for (const entry of entries.filter(item => changedPaths.has(item.path))) {
    const saved = await uploadWithRetry({
      fileContent: entry.data,
      fileName: `u/${game.creatorId}/runtime/${game.id}/${targetVersion}/${entry.path}`,
      contentType: mimeForPath(entry.path),
    });
    manifest[entry.path] = saved.key;
  }
  const [{ id }] = await db.insert(gameVersions).values({
    gameId: game.id,
    version: targetVersion,
    packageKey: original.key,
    entryFile,
    manifest,
    sizeBytes: bytes.length,
    changelog: "保留空 buttonCont 布局钩子并补充 opaque 沙箱内存 Cookie 兼容，修复真实结算；未变化资源复用上一版已验证对象；上游 commit 3f4847dc8fd7dab3d1c87e6324b9159d92fbd396",
  }).$returningId();
  await db.insert(fileAssets).values({
    ownerId: game.creatorId,
    key: original.key,
    name: original.fileName,
    size: original.size,
    contentType: original.contentType,
    purpose: "package",
  });
  await db.update(games).set({ currentVersionId: id }).where(eq(games.id, game.id));
  console.log(JSON.stringify({ slug: game.slug, gameId: game.id, id, entryFile, fileCount: entries.length, changedFiles: [...changedPaths], size: bytes.length, key: original.key, skipped: false }));
}

main().then(() => process.exit(0)).catch(error => {
  console.error(error);
  process.exit(1);
});
