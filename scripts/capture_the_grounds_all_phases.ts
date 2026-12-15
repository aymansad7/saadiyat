import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { captureTheGroundsAllPhases } from "../server/theGroundsAllPhasesOfficialCapture";

async function main() {
  if (!process.argv[2]) throw new Error("Usage: tsx scripts/capture_the_grounds_all_phases.ts <private-output-directory>");
  const directory = resolve(process.argv[2]); const cache = resolve(directory, "responses"); await mkdir(cache, { recursive: true });
  const cachedFetch: typeof fetch = async (url, init) => {
    const key = createHash("sha256").update(`${String(url)}|${init?.method ?? "GET"}|${String(init?.body ?? "")}`).digest("hex");
    const path = resolve(cache, `${key}.json`);
    try { const prior = JSON.parse(await readFile(path, "utf8")); return new Response(prior.body, { status: prior.status, headers: prior.headers }); } catch { /* Resume completed public responses only in this capture directory. */ }
    const r = await fetch(url, init); const body = await r.text();
    if (r.ok || r.status === 404) await writeFile(path, JSON.stringify({ status: r.status, headers: Object.fromEntries(r.headers.entries()), body }));
    return new Response(body, { status: r.status, headers: r.headers });
  };
  const result = await captureTheGroundsAllPhases(cachedFetch, console.log);
  await Promise.all([
    writeFile(resolve(directory, "grounds-source.html"), result.html),
    writeFile(resolve(directory, "grounds-api-source.json"), JSON.stringify(result.sourceUnits, null, 2) + "\n"),
    writeFile(resolve(directory, "grounds-details-and-links.json"), JSON.stringify(result.details, null, 2) + "\n"),
    writeFile(resolve(directory, "grounds-project.json"), JSON.stringify(result.project, null, 2) + "\n"),
    ...result.pages.map(p => writeFile(resolve(directory, `${p.slug}-source.html`), p.html)),
  ]);
  const summary = { capturedAt: result.capturedAt, total: result.project.unit_count, phases: result.project.buildings.map(b => ({ slug: b.slug, name: b.name, units: b.units.length,
    phasePagePublished: b.units.every(u => u.source_phase_page_published), pricesPublished: b.units.filter(u => u.price_aed != null).length,
    plotAreas: b.units.filter(u => u.plot_area_sqm != null).length, garageAreas: b.units.filter(u => u.garage_area_sqm != null).length,
    first: b.units[0].unit_name, last: b.units[b.units.length - 1].unit_name })),
    exactSearchLinksVerified: result.details.length, detailResponsesVerified: result.details.length,
    actions: result.details.reduce<Record<string, number>>((a, d) => { const k = d.commercial.action ?? "unknown"; a[k] = (a[k] ?? 0) + 1; return a; }, {}),
    note: "Generic Available source labels are not confirmed availability; reservation amounts are not selling prices. No imports were performed by capture." };
  await writeFile(resolve(directory, "grounds-summary.json"), JSON.stringify(summary, null, 2) + "\n"); console.log(JSON.stringify(summary, null, 2));
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
