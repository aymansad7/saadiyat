import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { ensureFolderPath, getConfiguredOneDrive, uploadOneDriveFileSafely } from "../server/oneDrive";

async function main() {
  if (!process.argv[2]) throw new Error("Usage: tsx scripts/archive_the_grounds_all_phases.ts <private-capture-directory>");
  const directory = resolve(process.argv[2]);
  const cfg = await getConfiguredOneDrive();
  const summary = JSON.parse(await readFile(resolve(directory, "grounds-summary.json"), "utf8"));
  const date = String(summary.capturedAt).slice(0, 10);
  const folder = await ensureFolderPath(cfg.drive.id, cfg.root.id, ["Operations", "Official-Snapshots", "World-of-Aldar", date, "The-Grounds-All-Phases"]);
  const results = [];
  for (const filename of ["grounds-project.json", "grounds-summary.json", "grounds-import-result.json", "grounds-before-import.json", "grounds-public-source-evidence.zip"]) {
    let bytes: Buffer; try { bytes = await readFile(resolve(directory, filename)); } catch { if (["grounds-import-result.json", "grounds-before-import.json"].includes(filename)) continue; throw new Error(`Missing archive evidence ${filename}`); }
    const compressed = filename.endsWith("json") && bytes.length > 3 * 1024 * 1024;
    const uploadedName = compressed ? `${filename}.gz` : filename;
    const uploadedBytes = compressed ? gzipSync(bytes, { level: 6 }) : bytes;
    if (compressed && !gunzipSync(uploadedBytes).equals(bytes)) throw new Error("Archive compression round-trip mismatch.");
    let item;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { item = await uploadOneDriveFileSafely({ driveId: cfg.drive.id, parentItemId: folder, filename: uploadedName, bytes: uploadedBytes, mimeType: compressed ? "application/gzip" : filename.endsWith("zip") ? "application/zip" : "application/json" }); break; }
      catch (error) { if (attempt === 2) throw error; await new Promise(r => setTimeout(r, 1000)); }
    }
    if (!item?.id || item.size !== uploadedBytes.length) throw new Error(`OneDrive byte-count check failed for ${uploadedName}`);
    results.push({ filename, uploadedName, bytes: bytes.length, uploadedBytes: uploadedBytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), itemId: item.id });
    console.log(`Private archive verified: ${uploadedName} (${uploadedBytes.length} bytes; ${bytes.length} original).`);
  }
  await writeFile(resolve(directory, "grounds-onedrive-receipt.json"), JSON.stringify({ date, folderId: folder, files: results, noSharingLinks: true }, null, 2) + "\n");
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
