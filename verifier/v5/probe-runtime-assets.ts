import path from "node:path";
import AdmZip from "adm-zip";
import { storage } from "../../api/lib/storage";
import { mimeForPath } from "../../api/services/assets";

const slug = process.argv[2] || "2048";
const directory = new URL(`../../db/seed-content/open-games/${slug}/`, import.meta.url).pathname;
const zip = new AdmZip();
zip.addLocalFolder(directory);
for (const entry of zip.getEntries()) {
  if (entry.isDirectory || !/\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(entry.entryName)) continue;
  console.log(`uploading=${entry.entryName} mime=${mimeForPath(entry.entryName)} bytes=${entry.header.size}`);
  await storage.uploadFile({
    fileContent: entry.getData(),
    fileName: `verification/v5/${slug}/${entry.entryName}`,
    contentType: mimeForPath(entry.entryName),
  });
  console.log(`accepted=${entry.entryName}`);
}
console.log(`PASS image assets accepted for ${slug}`);
process.exit(0);
