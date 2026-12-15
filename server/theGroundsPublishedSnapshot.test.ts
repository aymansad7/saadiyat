import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getDataset } from "./routers/aldarOther";
import { unitSearchRouter } from "./routers/unitSearch";
import { validateGroundsCompleteProject } from "./theGroundsAllPhasesOfficialCapture";

const master = { user: { id: 0, role: "master", name: "Master", email: null } } as any;

describe("Verified The Grounds release in the persisted baseline", () => {
  it("retains the complete API-ordered phase and no inferred prices or operational availability", () => {
    const raw = getDataset().projects.find(p => p.slug === "the-grounds");
    const project = validateGroundsCompleteProject(raw);
    expect(project.unit_count).toBe(1601);
    expect(project.buildings.map(b => b.units.length)).toEqual([796, 520, 285]);
    const units = project.buildings[0].units;
    expect(units).toHaveLength(796);
    expect(units.every((u, i) => u.source_sequence === i + 1 && u.status === null && u.price_aed === null)).toBe(true);
    expect(units.filter(u => u.unit_type === "Twin Villa")).toHaveLength(68);
    expect(units.filter(u => u.unit_type === "TownHouse")).toHaveLength(728);
    expect(units.filter(u => u.bedrooms === "3")).toHaveLength(484);
    expect(units.filter(u => u.bedrooms === "4")).toHaveLength(312);
  });
  it("can open an exact smart-search result with its raw Aldar state and unpublished price", async () => {
    const units = getDataset().projects.find(p => p.slug === "the-grounds")!.buildings[0].units;
    const unit = units.find(u => u.unit_type === "TownHouse")!;
    const result = await unitSearchRouter.createCaller(master).search({ q: unit.unit_name!, projectSlug: "the-grounds" });
    expect(result.results.length).toBeGreaterThanOrEqual(1);
    expect(result.results[0]).toMatchObject({ unitName: unit.unit_name, projectName: "The Grounds", buildingSlug: "arden1", status: null, priceAed: null,
      href: `/aldar-other/the-grounds/arden1/${encodeURIComponent(unit.unit_name!)}` });
    const denied = await unitSearchRouter.createCaller({ user: { ...master.user, role: "admin" } } as any).search({ q: unit.unit_name!, projectSlug: "the-grounds" });
    expect(denied.results).toHaveLength(0);
  });
  it("opens search cards for each newly imported phase without green generic availability", async () => {
    const p = getDataset().projects.find(p => p.slug === "the-grounds")!;
    for (const b of p.buildings.slice(1)) {
      const u = b.units[0];
      const result = await unitSearchRouter.createCaller(master).search({ q: u.unit_name!, projectSlug: p.slug });
      expect(result.results.some(r => r.unitName === u.unit_name && r.buildingSlug === b.slug && r.status === null && r.href === `/aldar-other/the-grounds/${b.slug}/${encodeURIComponent(u.unit_name!)}`)).toBe(true);
    }
  });
  it("explains callback-only pricing without displaying the reservation as a price", () => {
    for (const file of ["AldarOtherProject.tsx", "AldarOtherBuilding.tsx", "AldarOtherUnit.tsx"]) {
      const source = readFileSync(`client/src/pages/${file}`, "utf8");
      expect(source).toMatch(/Selling prices? (?:are )?not published/i);
    }
  });
});
