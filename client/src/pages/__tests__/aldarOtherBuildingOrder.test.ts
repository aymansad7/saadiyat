import { describe, expect, it } from "vitest";
import { defaultAldarOtherUnitSort, sortAldarOtherUnits } from "../AldarOtherBuilding";

function unit(unit_name: string, source_unit_status: string, price_aed: number, area: number, building_section = "A") {
  return { unit_name, source_unit_status, status: null, price_aed, plot_area_sqm: area, total_area_sqm: null, saleable_area_sqm: null, building_section };
}

const units = [
  unit("ARDEN-20", "Sold", 300, 30, "B"),
  unit("ARDEN-9", "Available", 200, 20, "A"),
  unit("ARDEN-2", "Available", 100, 10, "B"),
  unit("ARDEN-1", "Blocked", 400, 40, "A"),
];

const names = (list: typeof units) => list.map(u => u.unit_name);

describe("Other Aldar building source order", () => {
  it("defaults only explicitly API-ordered projects to source order", () => {
    expect(defaultAldarOtherUnitSort("api")).toBe("source");
    for (const value of [undefined, null, "", "file", "API"]) {
      expect(defaultAldarOtherUnitSort(value)).toBe("unit");
    }
  });

  it("keeps the global source sequence across statuses, numbers and building sections", () => {
    const before = units.slice();
    const sorted = sortAldarOtherUnits(units, "source");
    expect(sorted).toEqual(before);
    expect(sorted).not.toBe(units);
    expect(units).toEqual(before);
  });

  it("retains relative source order after status, bedroom, query or area filtering", () => {
    for (const filtered of [
      units.filter(u => u.source_unit_status !== "Sold"),
      units.filter(u => u.building_section === "B"),
      units.filter(u => u.unit_name.includes("2")),
      units.filter(u => u.plot_area_sqm >= 20),
    ]) {
      expect(sortAldarOtherUnits(filtered, "source")).toEqual(filtered);
    }
    expect(names(sortAldarOtherUnits(units.filter(u => u.source_unit_status !== "Sold"), "source")))
      .toEqual(["ARDEN-9", "ARDEN-2", "ARDEN-1"]);
  });

  it("preserves the full 796-row phase sequence before and after filtering", () => {
    const phase = Array.from({ length: 796 }, (_, i) => unit(`ARDEN-${796 - i}`, "Available", 0, i, i % 2 ? "A" : "B"));
    expect(names(sortAldarOtherUnits(phase, "source"))).toEqual(names(phase));
    const filtered = phase.filter(u => u.plot_area_sqm >= 300 && u.plot_area_sqm <= 600);
    expect(names(sortAldarOtherUnits(filtered, "source"))).toEqual(names(filtered));
  });

  it("keeps existing status-first numeric and price sorts unchanged", () => {
    expect(names(sortAldarOtherUnits(units, "unit"))).toEqual(["ARDEN-2", "ARDEN-9", "ARDEN-1", "ARDEN-20"]);
    expect(names(sortAldarOtherUnits(units, "price_asc"))).toEqual(["ARDEN-2", "ARDEN-9", "ARDEN-1", "ARDEN-20"]);
    expect(names(sortAldarOtherUnits(units, "price_desc"))).toEqual(["ARDEN-9", "ARDEN-2", "ARDEN-1", "ARDEN-20"]);
    expect(names(sortAldarOtherUnits(units, "area_asc"))).toEqual(["ARDEN-2", "ARDEN-9", "ARDEN-20", "ARDEN-1"]);
    expect(names(sortAldarOtherUnits(units, "area_desc"))).toEqual(["ARDEN-1", "ARDEN-20", "ARDEN-9", "ARDEN-2"]);
  });
});
