import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import AdmZip from "adm-zip";
import { inspectPackage } from "../../api/services/package-service";

const root = new URL("../../db/seed-content/open-games/", import.meta.url).pathname;
const expected = {
  "2048": { files: 62, commit: "478b6ec346e3787f589e4af751378d06ded4cbbc", license: "MIT", adapter: "MutationObserver" },
  hextris: { files: 144, commit: "3f4847dc8fd7dab3d1c87e6324b9159d92fbd396", license: "GPL-3.0-or-later", adapter: "originalGameOver" },
  "clumsy-bird": { files: 94, commit: "fae3d487d5102af29fb3f78431cbd45e9b83aed3", license: "GPL-3.0", adapter: "GAME_OVER" },
  "tower-game": { files: 131, commit: "c6fa84afe179b661fa71cf7cc8788d0c47ca2875", license: "MIT", adapter: "PlayseedTower" },
} as const;
const report: Record<string, unknown>[] = [];
for (const [slug, meta] of Object.entries(expected)) {
  const directory = path.join(root, slug);
  const zip = new AdmZip();
  zip.addLocalFolder(directory);
  const bytes = zip.toBuffer();
  const inspected = inspectPackage(bytes, `${slug}.zip`);
  const paths = new Set(inspected.entries.map(entry => entry.path));
  if (inspected.entryFile !== "index.html") throw new Error(`${slug}: wrong entry ${inspected.entryFile}`);
  if (inspected.entries.length !== meta.files) throw new Error(`${slug}: expected ${meta.files} files, received ${inspected.entries.length}`);
  for (const required of ["LICENSE.txt", "ATTRIBUTION.txt", "ADAPTATION.txt", "playseed-adapter.js", "playseed-storage.js", "source/index.html"]) {
    if (!paths.has(required)) throw new Error(`${slug}: missing ${required}`);
  }
  const attribution = await readFile(path.join(directory, "ATTRIBUTION.txt"), "utf8");
  if (!attribution.includes(meta.commit) || !attribution.includes(meta.license) || !attribution.includes("not the original author")) throw new Error(`${slug}: incomplete attribution`);
  const adapter = await readFile(path.join(directory, "playseed-adapter.js"), "utf8");
  if (!adapter.includes(meta.adapter) || !adapter.includes("playseed:complete")) throw new Error(`${slug}: real state adapter missing`);
  const html = await readFile(path.join(directory, "index.html"), "utf8");
  if (/<(?:script|img|iframe|audio|video|source)\b[^>]+src=["'](?:https?:)?\/\//i.test(html) || /<link\b[^>]+href=["'](?:https?:)?\/\//i.test(html)) throw new Error(`${slug}: external runtime resource in entry HTML`);
  if (/googletagmanager|google-analytics|adsbygoogle|gtag\(/i.test(html)) throw new Error(`${slug}: tracking remained in entry HTML`);
  if (!html.includes("playseed-adapter.js") || !html.includes("playseed-storage.js") && slug !== "tower-game") throw new Error(`${slug}: adapters not loaded`);
  if (slug === "hextris") {
    const main = await readFile(path.join(directory, "js/main.js"), "utf8");
    const initialization = await readFile(path.join(directory, "js/initialization.js"), "utf8");
    if (/54\.183\.184\.126|hextris\.io\/a\.js|GoogleAnalyticsObject|google-analytics/.test(main + initialization)) throw new Error("Hextris third-party reporting remains");
  }
  if ([...paths].some(item => item.split("/").includes(".git"))) throw new Error(`${slug}: .git content included`);
  report.push({ slug, zipBytes: bytes.length, files: inspected.entries.length, entry: inspected.entryFile, commit: meta.commit, license: meta.license, sourceIncluded: true, externalRuntimeResources: 0 });
  console.log(`PASS ${slug}: ${inspected.entries.length} files, ${bytes.length} ZIP bytes, ${meta.license}, source + license + real-state adapter`);
}
for (const original of ["weekly-escape.html", "client-sorter.html", "rooftop-garden.html", "night-store.html"]) {
  await readFile(new URL(`../../db/seed-content/games/${original}`, import.meta.url), "utf8");
}
await writeFile(new URL("./package-report.json", import.meta.url), JSON.stringify({ generatedAt: new Date().toISOString(), games: report }, null, 2));
console.log("PASS all four open-source packages and all four original HTML packages are present");
process.exit(0);
