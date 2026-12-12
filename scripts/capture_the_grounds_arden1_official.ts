import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { captureTheGroundsArden1, validateTheGroundsInitialImport } from "../server/theGroundsArdenOfficialCapture";

async function main() {
  const output = process.argv[2];
  if (!output) throw new Error("Usage: tsx scripts/capture_the_grounds_arden1_official.ts <private-output-directory>");
  const dir = resolve(output);
  await mkdir(dir, { recursive: true });
  const cache = resolve(dir, "responses");
  await mkdir(cache, { recursive: true });
  const cachedFetch: typeof fetch = async (url, init) => {
    const key = createHash("sha256").update(`${String(url)}|${init?.method ?? "GET"}|${String(init?.body ?? "")}`).digest("hex");
    const path = resolve(cache, `${key}.json`);
    try {
      const prior = JSON.parse(await readFile(path, "utf8"));
      return new Response(prior.body, { status: prior.status, headers: prior.headers });
    } catch { /* No completed response cached yet. */ }
    const response = await fetch(url, init);
    const body = await response.text();
    if (response.ok) await writeFile(path, JSON.stringify({ status: response.status, headers: Object.fromEntries(response.headers.entries()), body }));
    return new Response(body, { status: response.status, headers: response.headers });
  };
  const capture = await captureTheGroundsArden1(cachedFetch, console.log);
  validateTheGroundsInitialImport(capture.project);
  await Promise.all([
    writeFile(resolve(dir, "arden1-source.html"), capture.html),
    writeFile(resolve(dir, "arden1-api-source.json"), JSON.stringify(capture.sourceUnits, null, 2)),
    writeFile(resolve(dir, "arden1-details-and-links.json"), JSON.stringify(capture.details, null, 2)),
    writeFile(resolve(dir, "arden1-project.json"), JSON.stringify(capture.project, null, 2)),
  ]);
  const units = capture.project.buildings[0].units;
  const prices = units.map(u => u.price_aed).filter((p): p is number => p != null);
  const summary = { capturedAt: capture.capturedAt, total: units.length,
    sourceStatuses: units.reduce<Record<string, number>>((counts, u) => { const k = String(u.source_unit_status); counts[k] = (counts[k] ?? 0) + 1; return counts; }, {}),
    bedroomMix: units.reduce<Record<string, number>>((counts, u) => { const k = String(u.bedrooms); counts[k] = (counts[k] ?? 0) + 1; return counts; }, {}),
    priced: prices.length, minPrice: prices.length ? Math.min(...prices) : null, maxPrice: prices.length ? Math.max(...prices) : null,
    exactLinksVerified: units.length, order: "Original official API array; no numeric/status sorting", first: units[0].unit_name, last: units[units.length - 1].unit_name };
  await writeFile(resolve(dir, "arden1-summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
