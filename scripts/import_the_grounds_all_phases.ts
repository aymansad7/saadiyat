import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { and, eq } from "drizzle-orm";
import { inventoryImportedProjects, inventoryUnitState } from "../drizzle/schema";
import { getDb } from "../server/db";
import { runInventorySync } from "../server/inventorySync";
import { mergeGroundsProject, validateGroundsCompleteProject } from "../server/theGroundsAllPhasesOfficialCapture";
import { publishedArdenPrice } from "../server/theGroundsArdenOfficialCapture";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: tsx scripts/import_the_grounds_all_phases.ts <verified-project-json> [--apply] [--persist-baseline]");
  const incoming = validateGroundsCompleteProject(JSON.parse(await readFile(path, "utf8")));
  const db = await getDb(); if (!db) throw new Error("Database unavailable.");
  const [registry] = await db.select().from(inventoryImportedProjects).where(and(eq(inventoryImportedProjects.dataset, "other"), eq(inventoryImportedProjects.projectSlug, "the-grounds"))).limit(1);
  if (!registry) throw new Error("Expected existing Grounds registry; expansion does not perform an initial registration.");
  const previous = JSON.parse(registry.sourceJson);
  const states = await db.select().from(inventoryUnitState).where(and(eq(inventoryUnitState.dataset, "other"), eq(inventoryUnitState.projectSlug, "the-grounds")));
  const project = mergeGroundsProject(previous, incoming);
  const byName = new Map(project.buildings.flatMap(b => b.units).map(u => [u.unit_name, u]));
  for (const state of states) {
    const unit = byName.get(state.unitName); if (!unit) throw new Error("Expansion would remove a prior ledger identity.");
    unit.status = state.status;
    if (unit.price_aed == null) unit.price_aed = publishedArdenPrice(state.priceAed);
    if (unit.source_status_is_generic === true && state.sourceStatus && state.sourceStatus !== "Available") {
      unit.source_unit_status = state.sourceStatus;
      unit.source_status_held_on_generic_capture = true;
    }
  }
  const baselinePath = "server/data/aldar_other.json";
  const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
  const index = baseline.projects.findIndex((p: { slug: string }) => p.slug === "the-grounds");
  if (index < 0) throw new Error("Expected published Grounds baseline; expansion cannot create an alternate project.");
  mergeGroundsProject(baseline.projects[index], incoming); // Verify baseline identities are retained as well.
  const audit = { capturedAt: incoming.source_captured_at, previousCount: registry.unitCount, currentCount: project.unit_count,
    newUnits: project.buildings.flatMap(b => b.units).filter(u => !states.some(s => s.unitName === u.unit_name)).length,
    phases: project.buildings.map(b => ({ slug: b.slug, units: b.units.length })),
    preservedOperationalStates: states.length, knownPrices: project.buildings.flatMap(b => b.units).filter(u => u.price_aed != null).length,
    mode: process.argv.includes("--apply") ? "apply-verified-non-destructive-expansion" : "dry-run" };
  console.log(JSON.stringify(audit, null, 2));
  if (!process.argv.includes("--apply")) return;
  const [latest] = await db.select().from(inventoryImportedProjects).where(eq(inventoryImportedProjects.id, registry.id)).limit(1);
  if (!latest || latest.sourceJson !== registry.sourceJson) throw new Error("Grounds registry changed concurrently; re-run dry review before applying.");
  await writeFile(resolve(dirname(path), "grounds-before-import.json"), JSON.stringify({ capturedAt: new Date().toISOString(), previousProject: previous, previousLedger: states }, null, 2) + "\n");
  const sync = await runInventorySync({ trigger: "manual", triggeredBy: "Master Admin / The Grounds complete Arden 1 + Arden 2 + Arden 3B capture 2026-12-15",
    datasets: { other: { projects: [project] } }, projectScope: [{ dataset: "other", projectSlug: "the-grounds" }] });
  console.log(JSON.stringify({ ...audit, sync }, null, 2));
  if (process.argv.includes("--persist-baseline")) {
    baseline.projects[index] = project;
    baseline.total_units = baseline.projects.reduce((sum: number, p: { unit_count: number }) => sum + p.unit_count, 0);
    baseline.total_available = baseline.projects.reduce((sum: number, p: { available_count: number }) => sum + p.available_count, 0);
    await writeFile(baselinePath, JSON.stringify(baseline) + "\n");
    console.log("Persisted all Grounds phases in baseline; no other project objects changed.");
  }
  await writeFile(resolve(dirname(path), "grounds-import-result.json"), JSON.stringify({ ...audit, sync }, null, 2) + "\n");
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
