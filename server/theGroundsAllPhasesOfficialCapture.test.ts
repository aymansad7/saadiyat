import { describe, expect, it } from "vitest";
import { GROUNDS_PARENT_URL, GROUNDS_PHASES, captureTheGroundsAllPhases, expectedGroundsUnitLink, mergeGroundsProject, validateGroundsCompleteProject, validateGroundsSource } from "./theGroundsAllPhasesOfficialCapture";
import { readArdenDetail } from "./theGroundsArdenOfficialCapture";

function source() {
  return GROUNDS_PHASES.flatMap((p, pi) => Array.from({ length: p.count }, (_, i) => {
    const code = pi === 2 && i < 39 ? "V" : i < (pi === 0 ? 68 : pi === 1 ? 58 : 67) ? "SV" : "TH";
    return { unitType: code === "TH" ? "TownHouse" : code === "SV" ? "Twin Villa" : "Villa", unitNumber: `TheGrounds-${p.code}-${code}-${String(i + 1).padStart(3, "0")}_01`,
      unitName: `${p.code}-${i + 1}-01`, locationId: `fixture-location-${pi}-${i}`, clusterName: p.name, communityName: "thegrounds", bedroomCount: i % 2 ? 3 : 4,
      unitStatus: "Available", price: "", plotArea: "150", garageArea: "38.45", saleableArea: "197.04", suiteArea: "155.95", hasFloorplan: true };
  }));
}
async function capture() {
  const raw = source().reverse();
  const fake: typeof fetch = async (url, init) => {
    const path = String(url);
    if (path === GROUNDS_PARENT_URL) return new Response(JSON.stringify({ units: raw }));
    if (path === `${GROUNDS_PARENT_URL}/arden3b`) return new Response("Not found", { status: 404 });
    for (const p of GROUNDS_PHASES) if (path === `${GROUNDS_PARENT_URL}/${p.slug}`) return new Response(JSON.stringify({ units: raw.filter(u => u.clusterName === p.name) }));
    if (path.includes("/api/unit-detail")) return Response.json({ unitAction: "RESERVE_NOW", currencyIsoCode: "AED", reservationAmount: 100000 });
    if (path.includes("/api/unitSearch")) { const body = JSON.parse(String(init?.body)); return Response.json({ url: expectedGroundsUnitLink(`TheGrounds-${body.unitCode}`)!.replace("https://world.aldar.com", "") }); }
    throw new Error("Unexpected fixture URL");
  };
  return captureTheGroundsAllPhases(fake);
}

describe("Complete Grounds multi-phase official capture", () => {
  it("validates all exact source identities and refuses missing, duplicate and wrong-phase records", () => {
    const raw = source(); expect(() => validateGroundsSource(raw)).not.toThrow();
    expect(() => validateGroundsSource(raw.slice(1))).toThrow("coverage");
    const duplicate = structuredClone(raw); duplicate[1].locationId = duplicate[0].locationId;
    expect(() => validateGroundsSource(duplicate)).toThrow("identity");
    const wrong = structuredClone(raw); wrong[0].unitNumber = wrong[0].unitNumber.replace("Arden1", "Arden2");
    expect(() => validateGroundsSource(wrong)).toThrow("identity");
  });
  it("keeps every phase array order, distinguishes exact links and uses parent for unpublished Arden3B", async () => {
    const result = await capture(); const p = validateGroundsCompleteProject(result.project);
    expect(p.unit_count).toBe(1601); expect(p.buildings.map(b => b.units.length)).toEqual([796, 520, 285]);
    expect(p.buildings[0].units.map(u => u.unit_name)).toEqual(source().reverse().filter(u => u.clusterName === "Arden 1").map(u => u.unitNumber));
    expect(p.buildings[2].units.every(u => u.aldar_link === GROUNDS_PARENT_URL && u.source_phase_page_published === false)).toBe(true);
    expect(p.buildings[1].units.every(u => String(u.aldar_link).includes("/arden2?selectedUnit="))).toBe(true);
    expect(p.buildings.flatMap(b => b.units).every(u => u.status === null && u.price_aed === null && u.source_status_is_generic === true && u.garage_area_sqm === 38.45)).toBe(true);
    expect(new Set(p.buildings.flatMap(b => b.units).map(u => u.source_project_sequence)).size).toBe(1601);
    const bad = structuredClone(p); bad.buildings[0].units[0].source_sequence = 0;
    expect(() => validateGroundsCompleteProject(bad)).toThrow("order");
  });
  it("preserves prior operational state, prices and custom owner fields without losing known units", async () => {
    const p = (await capture()).project; const first = p.buildings[0].units[0];
    const old = { slug: "the-grounds", buildings: [{ slug: "arden1", units: [{ ...first, status: "Sold", price_aed: 4200000, owner_fixture: "Synthetic owner", plot_area_sqm: 145 }] }] };
    const merged = mergeGroundsProject(old, p); const updated = merged.buildings[0].units[0];
    expect(updated).toMatchObject({ status: "Sold", price_aed: 4200000, owner_fixture: "Synthetic owner", plot_area_sqm: 150 });
    expect(first.status).toBeNull(); expect(first.price_aed).toBeNull();
    const wrong = structuredClone(old); (wrong.buildings[0].units[0] as Record<string, unknown>).source_location_id = "another-location";
    expect(() => mergeGroundsProject(wrong, p)).toThrow("identity");
    expect(() => mergeGroundsProject({ ...old, buildings: [{ units: [{ ...first, unit_name: "TheGrounds-Arden1-TH-999_99" }] }] }, p)).toThrow("remove");
  });
  it("reservation-only responses never become selling prices", () => {
    expect(readArdenDetail({ unitAction: "RESERVE_NOW", currencyIsoCode: "AED", reservationAmount: 100000 }, source()[0])).toEqual({ price: null, reservation: 100000, action: "RESERVE_NOW" });
    expect(expectedGroundsUnitLink("TheGrounds-Arden2-SV-001_01")).toContain("thegrounds_arden2_sv001_01");
    expect(expectedGroundsUnitLink("TheGrounds-Arden3B-V-001_01")).toContain("thegrounds_arden3b_v001_01");
    expect(expectedGroundsUnitLink("Unknown-001")).toBeNull();
  });
});
