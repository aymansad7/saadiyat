import { beforeEach, describe, expect, it, vi } from "vitest";

const { mergeProjects } = vi.hoisted(() => ({ mergeProjects: vi.fn() }));
// Replace the complete importer dependency so no database connection is opened.
vi.mock("./importedAldarProjects", () => ({ mergeImportedAldarProjects: mergeProjects }));

import { aldarOtherRouter, type AldarOtherProject, type AldarOtherUnit } from "./routers/aldarOther";

function makeUnit(index: number): AldarOtherUnit {
  return {
    unit_name: `ARDEN-${796 - index}`,
    aldar_link: null,
    unit_type: null,
    unit_category: null,
    unit_model: null,
    bedrooms: null,
    total_rooms: null,
    status: null,
    price_aed: null,
    reservation_amount: null,
    online_reservation_fee: null,
    plot_area_sqm: null,
    saleable_area_sqm: null,
    total_area_sqm: null,
    terrace_area_sqm: null,
    balcony_area_sqm: null,
    service_charge_aed_sqm: null,
    service_charge_escalation_pct: null,
    car_parks: null,
    unit_finishes: null,
    features_spec: null,
    inventory_category: null,
    property_status: null,
    mandatory_pool: null,
    mandatory_premium: null,
    darna_applicable: null,
    virtual_tour: null,
    payment_plans: null,
    building_section: index % 2 ? "A" : "B",
    project_field: null,
    source_unit_status: "Available",
    source_route: "/uae/dubai/thegrounds/arden1",
  };
}

const sourceProject: AldarOtherProject = {
  slug: "the-grounds",
  name: "The Grounds",
  area: "dubai",
  source_file: "captured-fixture",
  source_order: "api",
  source_route: "/uae/dubai/thegrounds/arden1",
  community_name: "The Grounds",
  unit_count: 796,
  available_count: 0,
  building_count: 1,
  buildings: [{ slug: "arden1", name: "Arden 1", unit_count: 796, available_count: 0, units: Array.from({ length: 796 }, (_, i) => makeUnit(i)) }],
};

const metadata = {
  area: "dubai",
  source_order: "api",
  source_route: "/uae/dubai/thegrounds/arden1",
  community_name: "The Grounds",
};

const caller = (role: string | null) => aldarOtherRouter.createCaller({
  user: role ? { id: 1, name: "Fixture", role, email: "fixture@test.invalid" } : null,
} as any);

beforeEach(() => {
  mergeProjects.mockReset();
  mergeProjects.mockResolvedValue([sourceProject]);
});

describe("The Grounds source detail projections", () => {
  it("projects canonical community and source metadata on project and phase details", async () => {
    const project = await caller("master").getProject({ slug: "the-grounds" });
    expect(project).toMatchObject({ ...metadata, slug: "the-grounds", name: "The Grounds", unit_count: 796, building_count: 1 });
    expect(project.buildings).toHaveLength(1);
    expect(project.buildings[0]).toMatchObject({ slug: "arden1", name: "Arden 1", unit_count: 796, price_min: null, price_max: null });

    const phase = await caller("master").getBuilding({ projectSlug: "the-grounds", buildingSlug: "arden1" });
    expect(phase.project).toEqual({ ...metadata, slug: "the-grounds", name: "The Grounds" });
    expect(phase.units).toHaveLength(796);
    expect(phase.units.map(unit => unit.unit_name)).toEqual(sourceProject.buildings[0].units.map(unit => unit.unit_name));
    expect(phase.units[0].unit_name).toBe("ARDEN-796");
    expect(phase.units.at(-1)?.unit_name).toBe("ARDEN-1");
  });

  it("shows source Available while keeping operational availability and prices untouched", async () => {
    const result = await caller("master").listByArea();
    expect(result.areas).toHaveLength(1);
    expect(result.areas[0]).toMatchObject({ key: "dubai", available_count: 0 });
    expect(result.areas[0].projects[0]).toMatchObject({ available_count: 0, breakdown: { available: 796 }, price_min: null, price_max: null });
    expect(sourceProject.buildings[0].units.every(unit => unit.status === null && unit.source_unit_status === "Available" && unit.price_aed === null)).toBe(true);
    expect((await caller("master").listByArea({ availableOnly: true })).areas).toEqual([]);
  });

  it("returns null metadata for legacy projects so their existing default remains unchanged", async () => {
    const { source_order, source_route, community_name, ...legacy } = sourceProject;
    mergeProjects.mockResolvedValue([{ ...legacy, slug: "mayan", name: "Mayan", area: "other" }]);
    expect(await caller("master").getProject({ slug: "mayan" })).toMatchObject({ area: "yas-island", source_order: null, source_route: null, community_name: null });
    expect((await caller("master").getBuilding({ projectSlug: "mayan", buildingSlug: "arden1" })).project)
      .toMatchObject({ area: "yas-island", source_order: null, source_route: null, community_name: null });
  });

  it.each(["admin", "user", null])("keeps source routes forbidden for non-master role %s", async role => {
    await expect(caller(role).getProject({ slug: "the-grounds" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller(role).getBuilding({ projectSlug: "the-grounds", buildingSlug: "arden1" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mergeProjects).not.toHaveBeenCalled();
  });
});
