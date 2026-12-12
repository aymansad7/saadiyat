import { describe, expect, it } from "vitest";
import { extractAllOfficialWorldAldarUnits } from "./alGhadeerOfficialCapture";
import { ARDEN1_ROUTE, captureTheGroundsArden1, officialArdenUnitUrl, publishedArdenPrice, readArdenDetail, validateTheGroundsInitialImport } from "./theGroundsArdenOfficialCapture";

function sourceFixture() {
  return Array.from({ length: 796 }, (_, i) => ({
    unitType: i < 68 ? "Twin Villa" : "TownHouse", unitNumber: `TheGrounds-Arden1-${i < 68 ? "SV" : "TH"}-${String(i + 1).padStart(3, "0")}_01`,
    unitName: `Arden1-${String(i + 1).padStart(3, "0")}-01`, locationId: `location-${i}`, clusterName: "Arden 1", communityName: "thegrounds",
    bedroomCount: i >= 68 && i < 552 ? 3 : 4, unitStatus: "Available", price: "", saleableArea: "197.06", suiteArea: "194.48", balconyArea: "2.58", plotArea: "",
  }));
}
async function captureFixture() {
  const source = sourceFixture().reverse(); // Must not be silently re-sorted.
  const html = JSON.stringify({ units: source });
  const fakeFetch: typeof fetch = async (url, init) => {
    const path = String(url);
    if (path === ARDEN1_ROUTE) return new Response(html);
    if (path.includes("/api/unit-detail")) return Response.json({ unitAction: "CALLBACK_ONLY", currencyIsoCode: "AED", reservationAmount: 100000 });
    if (path.includes("/api/unitSearch")) {
      const body = JSON.parse(String(init?.body));
      return Response.json({ url: officialArdenUnitUrl(`TheGrounds-${body.unitCode}`)?.replace("https://world.aldar.com", "") });
    }
    throw new Error("Unexpected URL");
  };
  return captureTheGroundsArden1(fakeFetch);
}

describe("The Grounds / Arden 1 official capture integrity", () => {
  it("can retain API order without changing legacy extraction defaults", () => {
    const html = JSON.stringify({ units: [{ unitType: "TownHouse", unitNumber: "Z" }, { unitType: "Twin Villa", unitNumber: "A" }] });
    expect(extractAllOfficialWorldAldarUnits(html, { preserveSourceOrder: true }).map(u => u.unitNumber)).toEqual(["Z", "A"]);
    expect(extractAllOfficialWorldAldarUnits(html).map(u => u.unitNumber)).toEqual(["A", "Z"]);
  });
  it("never treats blank, zero, AED 1, reservation amount or callback-only as a selling price", () => {
    for (const price of [undefined, null, "", " ", 0, 1, "1", NaN, Infinity, -1]) expect(publishedArdenPrice(price)).toBeNull();
    expect(publishedArdenPrice("4200000")).toBe(4200000);
    expect(readArdenDetail({ unitAction: "CALLBACK_ONLY", currencyIsoCode: "AED", reservationAmount: 100000 }, sourceFixture()[0])).toEqual({ price: null, reservation: 100000, action: "CALLBACK_ONLY" });
    expect(() => readArdenDetail({ data: { unitDetail: { Name: "wrong", CurrencyIsoCode: "AED", SellingPrice__c: 5000000 } } }, sourceFixture()[0])).toThrow("identity");
    expect(() => readArdenDetail({}, sourceFixture()[0])).toThrow("Unrecognized");
  });
  it("distinguishes twin villa and townhouse IDs with the same visible number", () => {
    expect(officialArdenUnitUrl("TheGrounds-Arden1-TH-001_01")).toBe(`${ARDEN1_ROUTE}?selectedUnit=thegrounds_arden1_001_01`);
    expect(officialArdenUnitUrl("TheGrounds-Arden1-SV-001_01")).toBe(`${ARDEN1_ROUTE}?selectedUnit=thegrounds_arden1_sv001_01`);
    expect(officialArdenUnitUrl("TheCanopies2-B1-01-01")).toBeNull();
  });
  it("captures and validates all exact links in original order without creating NAS availability", async () => {
    const result = await captureFixture();
    const project = validateTheGroundsInitialImport(result.project);
    expect(project.buildings[0].units.map(u => u.unit_name)).toEqual(sourceFixture().reverse().map(u => u.unitNumber));
    expect(project.area).toBe("dubai");
    expect(project.buildings[0].units).toHaveLength(796);
    expect(project.buildings[0].units.every(u => u.status === null && u.source_unit_status === "Available" && u.price_aed === null && u.plot_area_sqm === null)).toBe(true);
    const broken = structuredClone(project); broken.buildings[0].units[0].source_sequence = 2;
    expect(() => validateTheGroundsInitialImport(broken)).toThrow("order");
    const incomplete = structuredClone(project); incomplete.buildings[0].units.pop();
    expect(() => validateTheGroundsInitialImport(incomplete)).toThrow("coverage");
    const duplicate = structuredClone(project); duplicate.buildings[0].units[1] = { ...duplicate.buildings[0].units[0], source_sequence: 2 };
    expect(() => validateTheGroundsInitialImport(duplicate)).toThrow("duplicate");
    const placeholder = structuredClone(project); placeholder.buildings[0].units[0].price_aed = 1;
    expect(() => validateTheGroundsInitialImport(placeholder)).toThrow("placeholder");
    const available = structuredClone(project); available.buildings[0].units[0].status = "Available";
    expect(() => validateTheGroundsInitialImport(available)).toThrow("separate");
  });
});
