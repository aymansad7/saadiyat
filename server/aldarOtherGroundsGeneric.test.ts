import { beforeEach, describe, expect, it, vi } from "vitest";

const { mergeProjects } = vi.hoisted(() => ({ mergeProjects: vi.fn() }));
vi.mock("./importedAldarProjects", () => ({ mergeImportedAldarProjects: mergeProjects }));

import { aldarOtherRouter, type AldarOtherProject } from "./routers/aldarOther";

const caller = aldarOtherRouter.createCaller({
  user: { id: 1, name: "Fixture", role: "master", email: "fixture@test.invalid" },
} as any);

const project: AldarOtherProject = {
  slug: "the-grounds", name: "The Grounds", area: "dubai", source_file: "fixture",
  source_order: "api", unit_count: 2, available_count: 0, building_count: 1,
  buildings: [{ slug: "arden1", name: "Arden 1", unit_count: 2, available_count: 0, source_phase_page_published: false,
    units: [
      { unit_name: "G-1", aldar_link: null, unit_type: null, unit_category: null, unit_model: null, bedrooms: null, total_rooms: null, status: null, source_unit_status: "Available", source_status_is_generic: true, price_aed: null, reservation_amount: null, online_reservation_fee: null, plot_area_sqm: null, saleable_area_sqm: null, total_area_sqm: null, terrace_area_sqm: null, balcony_area_sqm: null, service_charge_aed_sqm: null, service_charge_escalation_pct: null, car_parks: null, unit_finishes: null, features_spec: null, inventory_category: null, property_status: null, mandatory_pool: null, mandatory_premium: null, darna_applicable: null, virtual_tour: null, payment_plans: null, building_section: null, project_field: null },
      { unit_name: "G-2", aldar_link: null, unit_type: null, unit_category: null, unit_model: null, bedrooms: null, total_rooms: null, status: "Sold", source_unit_status: "Available", source_status_is_generic: true, price_aed: null, reservation_amount: null, online_reservation_fee: null, plot_area_sqm: null, saleable_area_sqm: null, total_area_sqm: null, terrace_area_sqm: null, balcony_area_sqm: null, service_charge_aed_sqm: null, service_charge_escalation_pct: null, car_parks: null, unit_finishes: null, features_spec: null, inventory_category: null, property_status: null, mandatory_pool: null, mandatory_premium: null, darna_applicable: null, virtual_tour: null, payment_plans: null, building_section: null, project_field: null },
    ] }],
};

beforeEach(() => { mergeProjects.mockResolvedValue([project]); });

describe("explicit generic Grounds source status", () => {
  it("does not count raw Available as confirmed availability or live inventory", async () => {
    const result = await caller.listByArea();
    expect(result.total_available).toBe(0);
    expect(result.areas[0].projects[0].breakdown.available).toBe(0);
    expect(result.areas[0].projects[0].breakdown.sold).toBe(1);
    expect((await caller.listByArea({ availableOnly: true })).areas).toEqual([]);
  });

  it("keeps the raw source label and canonical operational status in search", async () => {
    const result = await caller.searchUnits({ query: "G-1" });
    expect(result.hits[0]).toMatchObject({ status: null, source_unit_status: "Available", source_status_is_generic: true });
    const sold = await caller.searchUnits({ query: "G-2" });
    expect(sold.hits[0]).toMatchObject({ status: "Sold", source_unit_status: "Available" });
  });
});
