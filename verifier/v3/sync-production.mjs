import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const source = path.resolve("/mnt/agents/output/app/dist");
const destination = path.resolve("/tmp/playseed-v3-production/dist");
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
function digest(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
const sourceFiles = filesUnder(source);
if (!sourceFiles.includes("boot.js") || !sourceFiles.includes("public/index.html") || !sourceFiles.includes("public/sw.js")) throw new Error("final dist is incomplete before synchronization");
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
let totalBytes = 0;
for (const relative of sourceFiles) {
  const input = readFileSync(path.join(source, relative));
  const target = path.join(destination, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, input);
  const output = readFileSync(target);
  if (!input.equals(output)) throw new Error(`copy verification failed: ${relative}`);
  const mode = statSync(path.join(source, relative)).mode;
  if (mode & 0o111) throw new Error(`unexpected executable artifact: ${relative}`);
  totalBytes += input.length;
}
const destinationFiles = filesUnder(destination);
if (JSON.stringify(sourceFiles) !== JSON.stringify(destinationFiles)) throw new Error("copied file list differs from final dist");
for (const relative of sourceFiles) {
  const sourceHash = digest(readFileSync(path.join(source, relative)));
  const destinationHash = digest(readFileSync(path.join(destination, relative)));
  if (sourceHash !== destinationHash) throw new Error(`hash mismatch after synchronization: ${relative}`);
}
console.log(JSON.stringify({ synchronized: true, fileCount: sourceFiles.length, totalBytes, everyFileReadBack: true, everySha256Matched: true, serviceWorkerPresent: true, executableArtifacts: 0 }));
