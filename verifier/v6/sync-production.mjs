import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const app = path.resolve("/mnt/agents/output/app");
const source = path.join(app, "dist");
const isolatedRoot = path.resolve("/tmp/arkhe-v6-production");
const destination = path.join(isolatedRoot, "dist");

function filesUnder(root) {
  const files = [];
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(absolute);
      else if (entry.isFile()) files.push(path.relative(root, absolute));
      else throw new Error(`unsupported file type: ${absolute}`);
    }
  }
  walk(root);
  return files.sort();
}

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const sourceFiles = filesUnder(source);
const required = ["boot.js", "public/index.html", "public/sw.js", "public/manifest.webmanifest"];
if (!required.every(file => sourceFiles.includes(file))) throw new Error("V6 dist is incomplete before synchronization");
const html = readFileSync(path.join(source, "public/index.html"), "utf8");
const mainAsset = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
if (!mainAsset || !sourceFiles.includes(`public${mainAsset}`)) throw new Error("V6 main asset is absent");
const mainCode = readFileSync(path.join(source, `public${mainAsset}`), "utf8");
for (const chunk of ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"]) {
  if (!mainCode.includes(chunk)) throw new Error(`V6 lazy chunk reference missing: ${chunk}`);
}

rmSync(isolatedRoot, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
let totalBytes = 0;
for (const relative of sourceFiles) {
  const input = readFileSync(path.join(source, relative));
  const target = path.join(destination, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, input);
  if (!input.equals(readFileSync(target))) throw new Error(`copy verification failed: ${relative}`);
  if (statSync(path.join(source, relative)).mode & 0o111) throw new Error(`unexpected executable artifact: ${relative}`);
  totalBytes += input.length;
}
copyFileSync(path.join(app, "package.json"), path.join(isolatedRoot, "package.json"));
copyFileSync(path.join(app, ".env"), path.join(isolatedRoot, ".env"));
const destinationFiles = filesUnder(destination);
if (JSON.stringify(sourceFiles) !== JSON.stringify(destinationFiles)) throw new Error("copied file list differs from V6 dist");
for (const relative of sourceFiles) {
  if (digest(readFileSync(path.join(source, relative))) !== digest(readFileSync(path.join(destination, relative)))) {
    throw new Error(`hash mismatch after synchronization: ${relative}`);
  }
}
const result = {
  synchronized: true,
  fileCount: sourceFiles.length,
  isolatedDistFileCount: destinationFiles.length,
  totalBytes,
  everyFileReadBack: true,
  everySha256Matched: true,
  serviceWorkerPresent: true,
  lazyChunkReferences: ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"],
  executableArtifacts: 0,
  nodeModulesPresent: existsSync(path.join(isolatedRoot, "node_modules")),
  runtimeEnvironmentCopied: existsSync(path.join(isolatedRoot, ".env")),
  packageMetadataCopied: existsSync(path.join(isolatedRoot, "package.json")),
  allPassed: !existsSync(path.join(isolatedRoot, "node_modules")),
};
console.log(JSON.stringify(result, null, 2));
if (!result.allPassed) process.exit(1);
