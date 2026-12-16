import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const source = path.resolve("/mnt/agents/output/app/dist");
const isolatedRoot = path.resolve("/tmp/playseed-v4-production");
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

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

const sourceFiles = filesUnder(source);
if (!sourceFiles.includes("boot.js") || !sourceFiles.includes("public/index.html") || !sourceFiles.includes("public/sw.js")) {
  throw new Error("V4 dist is incomplete before synchronization");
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
const destinationFiles = filesUnder(destination);
if (JSON.stringify(sourceFiles) !== JSON.stringify(destinationFiles)) throw new Error("copied file list differs from V4 dist");
for (const relative of sourceFiles) {
  if (digest(readFileSync(path.join(source, relative))) !== digest(readFileSync(path.join(destination, relative)))) {
    throw new Error(`hash mismatch after synchronization: ${relative}`);
  }
}
const isolatedFiles = filesUnder(isolatedRoot);
const result = {
  synchronized: true,
  fileCount: sourceFiles.length,
  isolatedFileCount: isolatedFiles.length,
  totalBytes,
  everyFileReadBack: true,
  everySha256Matched: true,
  serviceWorkerPresent: true,
  executableArtifacts: 0,
  nodeModulesPresent: existsSync(path.join(isolatedRoot, "node_modules")),
  allPassed: !existsSync(path.join(isolatedRoot, "node_modules")),
};
console.log(JSON.stringify(result, null, 2));
if (!result.allPassed) process.exit(1);
