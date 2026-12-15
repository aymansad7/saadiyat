import { describe, expect, it } from "vitest";
import { getDataset } from "./routers/aldarOther";
import { getExactOfficialAldarUnitUrl, getOfficialAldarProjectFallbackUrl } from "./aldarOfficialLink";
import { ARDEN1_ROUTE } from "./theGroundsArdenOfficialCapture";

describe("Stored exact Arden 1 official links", () => {
  it("retains the nested phase for project fallbacks", () => {
    expect(getOfficialAldarProjectFallbackUrl("the-grounds", `${ARDEN1_ROUTE}?selectedUnit=anything`)).toBe(ARDEN1_ROUTE);
    expect(getOfficialAldarProjectFallbackUrl("the-grounds")).toBe(ARDEN1_ROUTE);
  });
  it("opens the stored exact source links and rejects pairing them with another unit", () => {
    const project = getDataset().projects.find(p => p.slug === "the-grounds");
    expect(project).toBeDefined();
    const units = project!.buildings[0].units;
    const townhouse = units.find(u => u.unit_type === "TownHouse")!;
    const twin = units.find(u => u.unit_type === "Twin Villa")!;
    for (const u of [townhouse, twin]) expect(getExactOfficialAldarUnitUrl(u.aldar_link, u.unit_name, "the-grounds")).toBe(u.aldar_link);
    expect(getExactOfficialAldarUnitUrl(twin.aldar_link, townhouse.unit_name, "the-grounds")).toBeNull();
    expect(getExactOfficialAldarUnitUrl(`${townhouse.aldar_link}&extra=wrong`, townhouse.unit_name, "the-grounds")).toBeNull();
    expect(getExactOfficialAldarUnitUrl(null, "TheGrounds-Arden1-TH-999_99", "the-grounds")).toBeNull();
    expect(getExactOfficialAldarUnitUrl(townhouse.aldar_link, townhouse.unit_name, "haven")).toBeNull();
  });

  it("keeps Townhouse and Twin Villa selectedUnit identities distinct", () => {
    expect(getExactOfficialAldarUnitUrl(
      "https://world.aldar.com/uae/dubai/thegrounds/arden1?selectedUnit=thegrounds_arden1_100_05",
      "TheGrounds-Arden1-TH-100_05",
      "the-grounds",
    )).toBe("https://world.aldar.com/uae/dubai/thegrounds/arden1?selectedUnit=thegrounds_arden1_100_05");
    expect(getExactOfficialAldarUnitUrl(
      "https://world.aldar.com/uae/dubai/thegrounds/arden1?selectedUnit=thegrounds_arden1_sv100_05",
      "TheGrounds-Arden1-TH-100_05",
      "the-grounds",
    )).toBeNull();
    expect(getExactOfficialAldarUnitUrl(
      "https://world.aldar.com/uae/dubai/thegrounds/arden1?selectedUnit=thegrounds_arden1_100_05",
      "TheGrounds-Arden1-SV-100_05",
      "the-grounds",
    )).toBeNull();
  });

  it("rejects wrong phase and wrong type identities rather than pairing an exact link", () => {
    const arden1 = "https://world.aldar.com/uae/dubai/thegrounds/arden1?selectedUnit=thegrounds_arden1_100_05";
    expect(getExactOfficialAldarUnitUrl(arden1, "TheGrounds-Arden2-TH-100_05", "the-grounds")).toBeNull();
    expect(getExactOfficialAldarUnitUrl(arden1, "TheGrounds-Arden1-V-100_05", "the-grounds")).toBeNull();
  });

  it("uses the Grounds parent explorer for an explicitly unpublished Arden phase", () => {
    expect(getOfficialAldarProjectFallbackUrl(
      "the-grounds",
      "https://world.aldar.com/uae/dubai/thegrounds/arden3b?selectedUnit=thegrounds_arden3b_001_01",
    )).toBe("https://world.aldar.com/uae/dubai/thegrounds");
  });
});
