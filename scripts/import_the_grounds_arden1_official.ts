import { readFile, writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { inventoryImportedProjects, inventoryUnitState } from "../drizzle/schema";
import { getDb } from "../server/db";
import { runInventorySync } from "../server/inventorySync";
import { THE_GROUNDS_SLUG, validateTheGroundsInitialImport } from "../server/theGroundsArdenOfficialCapture";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: tsx scripts/import_the_grounds_arden1_official.ts <verified-project-json> [--apply] [--persist-baseline]");
  const project = validateTheGroundsInitialImport(JSON.parse(await readFile(path, "utf8")));
  const db = await getDb();
  if (!db) throw new Error("Database unavailable.");
  const [prior] = await db.select({ id: inventoryImportedProjects.id }).from(inventoryImportedProjects)
    .where(and(eq(inventoryImportedProjects.dataset, "other"), eq(inventoryImportedProjects.projectSlug, THE_GROUNDS_SLUG))).limit(1);
  const [state] = await db.select({ id: inventoryUnitState.id }).from(inventoryUnitState)
    .where(and(eq(inventoryUnitState.dataset, "other"), eq(inventoryUnitState.projectSlug, THE_GROUNDS_SLUG))).limit(1);
  if (prior || state) throw new Error("The Grounds already registered. This initial import refuses replacements; use a verified non-destructive unit patch.");
  const baselinePath = "server/data/aldar_other.json";
  const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
  if (baseline.projects.some((p: { slug: string }) => p.slug === THE_GROUNDS_SLUG)) throw new Error("The Grounds already exists in baseline; review before import.");
  console.log(JSON.stringify({ project: project.slug, phase: "arden1", area: project.area, units: project.unit_count,
    mode: process.argv.includes("--apply") ? "apply-initial-scoped-registration" : "dry-run" }));
  if (!process.argv.includes("--apply")) return;
  const result = await runInventorySync({ trigger: "manual", triggeredBy: "Master Admin / official The Grounds Arden 1 capture 2026-12-12",
    datasets: { other: { projects: [project] } }, projectScope: [{ dataset: "other", projectSlug: THE_GROUNDS_SLUG }] });
  console.log(JSON.stringify(result, null, 2));
  if (process.argv.includes("--persist-baseline")) {
    // A later baseline sync must not mistake a DB-only imported release for removed units.
    // No existing project objects or captured timestamps are changed.
    baseline.projects.push(project);
    baseline.project_count = baseline.projects.length;
    baseline.total_units = baseline.projects.reduce((sum: number, p: { unit_count: number }) => sum + p.unit_count, 0);
    await writeFile(baselinePath, JSON.stringify(baseline) + "\n");
    console.log("Persisted verified release in the baseline without modifying existing project records.");
  }
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1); });
