import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { ensureFolderPath, getConfiguredOneDrive, uploadOneDriveFileSafely } from "../server/oneDrive";

async function main() {
  const directory = process.argv[2];
  if (!directory) throw new Error("Usage: tsx scripts/archive_the_grounds_arden1_official.ts <private-capture-directory>");
  const configured = await getConfiguredOneDrive();
  const summary = JSON.parse(await readFile(resolve(directory, "arden1-summary.json"), "utf8"));
  const date = String(summary.capturedAt).slice(0, 10);
  const folder = await ensureFolderPath(configured.drive.id, configured.root.id,
    ["Operations", "Official-Snapshots", "World-of-Aldar", date, "The-Grounds-Arden-1"]);
  const results = [];
  for (const filename of ["arden1-source.html", "arden1-api-source.json", "arden1-details-and-links.json", "arden1-project.json", "arden1-summary.json"]) {
    const bytes = await readFile(resolve(directory, filename));
    const item = await uploadOneDriveFileSafely({ driveId: configured.drive.id, parentItemId: folder, filename,
      bytes, mimeType: filename.endsWith("html") ? "text/html" : "application/json" });
    results.push({ filename, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), itemId: item.id });
    console.log(`Privately archived ${filename} (${bytes.length} bytes).`);
  }
  // No share links are created for raw source evidence.
  await writeFile(resolve(directory, "arden1-onedrive-receipt.json"), JSON.stringify({ date, folderId: folder, files: results }, null, 2));
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
