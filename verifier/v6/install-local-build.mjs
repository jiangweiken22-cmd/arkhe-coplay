import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, fsyncSync, openSync, closeSync } from "node:fs";
import path from "node:path";

const source = path.resolve(process.env.ARKHE_V6_LOCAL_DIST ?? "/tmp/arkhe-v6-local-dist");
const destination = path.resolve("/mnt/agents/output/app/dist");
const staging = path.resolve("/mnt/agents/output/app/.v6-dist-staging");
const backup = path.resolve("/mnt/agents/output/app/.v6-dist-backup");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const sleep = milliseconds => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);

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

function durableWrite(relative, targetRoot) {
  const input = readFileSync(path.join(source, relative));
  const target = path.join(targetRoot, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  const descriptor = openSync(target, "w");
  try { writeFileSync(descriptor, input); fsyncSync(descriptor); } finally { closeSync(descriptor); }
  if (!input.equals(readFileSync(target))) throw new Error(`durable readback mismatch: ${relative}`);
  sleep(4);
}

function compare(targetRoot) {
  const sourceFiles = filesUnder(source);
  const targetFiles = filesUnder(targetRoot);
  const sourceSet = new Set(sourceFiles);
  const targetSet = new Set(targetFiles);
  const missing = sourceFiles.filter(file => !targetSet.has(file));
  const extra = targetFiles.filter(file => !sourceSet.has(file));
  const hashMismatches = sourceFiles.filter(file => targetSet.has(file)
    && digest(readFileSync(path.join(source, file))) !== digest(readFileSync(path.join(targetRoot, file))));
  return { files: targetFiles.length, missing, extra, hashMismatches, passed: !missing.length && !extra.length && !hashMismatches.length };
}

function repair(targetRoot, label) {
  const rounds = [];
  for (let round = 1; round <= 3; round++) {
    const current = compare(targetRoot);
    if (current.passed) { rounds.push({ round, affected: 0, passed: true, remaining: 0 }); return { rounds, final: current }; }
    const affected = [...new Set([...current.missing, ...current.hashMismatches])];
    for (const file of affected) durableWrite(file, targetRoot);
    for (const file of current.extra) rmSync(path.join(targetRoot, file), { force: true });
    const after = compare(targetRoot);
    rounds.push({ round, affected: affected.length, passed: after.passed, remaining: after.missing.length + after.extra.length + after.hashMismatches.length });
    if (after.passed) return { rounds, final: after };
  }
  return { rounds, final: compare(targetRoot), label };
}

if (!existsSync(source)) throw new Error(`local build does not exist: ${source}`);
const sourceFiles = filesUnder(source);
const required = ["boot.js", "public/index.html", "public/sw.js", "public/workbox-39fa566e.js", "public/manifest.webmanifest", "public/icons/icon-192.png", "public/icons/icon-512.png"];
if (!required.every(file => sourceFiles.includes(file))) throw new Error(`local build missing required entries: ${required.filter(file => !sourceFiles.includes(file)).join(", ")}`);
const html = readFileSync(path.join(source, "public/index.html"), "utf8");
const mainAsset = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
if (!mainAsset || !sourceFiles.includes(`public${mainAsset}`)) throw new Error("local main asset is absent");
const mainCode = readFileSync(path.join(source, `public${mainAsset}`), "utf8");
for (const chunk of ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"]) {
  if (!mainCode.includes(chunk)) throw new Error(`lazy chunk reference missing: ${chunk}`);
}
for (const relative of sourceFiles) {
  if (statSync(path.join(source, relative)).mode & 0o111) throw new Error(`unexpected executable artifact: ${relative}`);
}

rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
for (const relative of sourceFiles) durableWrite(relative, staging);
const stagedRepair = repair(staging, "staging");
if (!stagedRepair.final.passed) throw new Error(`staging failed after bounded repairs: ${JSON.stringify(stagedRepair)}`);

rmSync(backup, { recursive: true, force: true });
const hadDestination = existsSync(destination);
if (hadDestination) renameSync(destination, backup);
renameSync(staging, destination);
const finalRepair = repair(destination, "destination");
if (!finalRepair.final.passed) {
  rmSync(destination, { recursive: true, force: true });
  if (hadDestination) renameSync(backup, destination);
  throw new Error(`destination failed and previous dist was restored: ${JSON.stringify(finalRepair)}`);
}
if (hadDestination) rmSync(backup, { recursive: true, force: true });
const final = compare(destination);
const result = {
  localFiles: sourceFiles.length,
  durableWrites: sourceFiles.length,
  repairs: [...stagedRepair.rounds, ...finalRepair.rounds],
  staged: stagedRepair.final,
  final,
  everyFileReadBack: true,
  everySha256Matched: final.passed,
  lazyChunkReferences: ["Discover-", "Series-", "GameDetail-", "Play-", "BusinessDashboard-"],
  executableArtifacts: 0,
  backupRemaining: existsSync(backup),
  allPassed: final.passed && !existsSync(backup),
};
console.log(JSON.stringify(result, null, 2));
if (!result.allPassed) process.exit(1);
