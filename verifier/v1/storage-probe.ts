import { storage } from "../../api/lib/storage";

const checks: Record<string, boolean> = {};
let key = "";
try {
  const saved = await storage.uploadFile({ fileContent: `PLAYSEED storage probe ${Date.now()}`, fileName: "verifier/storage-probe.txt", contentType: "text/plain" });
  key = saved.key;
  checks.upload = Boolean(saved.key);
  const [exists, head, listed, signed] = await Promise.all([
    storage.fileExists({ fileKey: key }),
    storage.headFile({ fileKey: key }),
    storage.listFiles({ prefix: "verifier/", delimiter: "" }),
    storage.getPresignedUrl({ key }),
  ]);
  checks.fileExists = exists;
  checks.headMatches = head.size === saved.size && head.size > 0;
  checks.listContains = listed.objects.some((item) => item.key === key);
  const response = await fetch(signed.url);
  checks.browserRead = response.ok && (await response.text()).includes("PLAYSEED storage probe");
  checks.delete = await storage.deleteFile({ fileKey: key });
  checks.deletedAbsent = !(await storage.fileExists({ fileKey: key }));
  console.log(JSON.stringify({ checks, allPassed: Object.values(checks).every(Boolean) }, null, 2));
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
} catch (error) {
  console.error(error);
  if (key) await storage.deleteFile({ fileKey: key }).catch(() => undefined);
  process.exitCode = 1;
}
