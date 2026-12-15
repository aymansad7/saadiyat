import { extractAllOfficialWorldAldarUnits } from "./alGhadeerOfficialCapture";
import type { RawProject, RawUnit } from "./inventorySync";

export const THE_GROUNDS_SLUG = "the-grounds";
export const ARDEN1_ROUTE = "https://world.aldar.com/uae/dubai/thegrounds/arden1";
export const ARDEN1_UNIT_COUNT = 796;
const DETAIL_ROUTE = "https://world.aldar.com/api/unit-detail";
const SEARCH_ROUTE = "https://world.aldar.com/api/unitSearch";
const UNIT_PATTERN = /^TheGrounds-Arden1-(TH|SV)-(\d{3})_(\d{2})$/;
const SOURCE_STATES = new Set(["Available", "New", "Booked", "Blocked", "Reserved", "Sold"]);

type SourceUnit = Record<string, unknown> & { unitNumber?: string; locationId?: string };
export type ArdenUnit = RawUnit & Record<string, unknown>;
export type ArdenProject = Omit<RawProject, "buildings"> & {
  area: "dubai";
  source_order: "api";
  source_route: string;
  source_captured_at: string;
  unit_count: number;
  buildings: Array<{ slug: string; name: string; unit_count: number; available_count: number; units: ArdenUnit[] }>;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
function number(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}
export function publishedArdenPrice(value: unknown): number | null {
  const result = number(value);
  return result != null && result > 1 ? result : null;
}

/** Format independently verified against Aldar's public unitSearch response for TH and SV. */
export function officialArdenUnitUrl(unitName: string): string | null {
  const match = UNIT_PATTERN.exec(unitName);
  if (!match) return null;
  const code = `${match[1] === "SV" ? "sv" : ""}${match[2]}_${match[3]}`;
  return `${ARDEN1_ROUTE}?selectedUnit=thegrounds_arden1_${code}`;
}

export function validateArdenSource(units: SourceUnit[]) {
  if (units.length !== ARDEN1_UNIT_COUNT) throw new Error(`Arden 1 coverage ${units.length}; expected ${ARDEN1_UNIT_COUNT}. No import applied.`);
  const names = new Set<string>();
  const locations = new Set<string>();
  let twin = 0;
  let three = 0;
  for (const unit of units) {
    const name = text(unit.unitNumber);
    const match = name && UNIT_PATTERN.exec(name);
    const location = text(unit.locationId);
    if (!name || !match || !location || names.has(name) || locations.has(location) || unit.clusterName !== "Arden 1" || unit.communityName !== "thegrounds") {
      throw new Error("Unexpected, duplicate or mismatched Arden 1 source identity.");
    }
    if (!SOURCE_STATES.has(String(unit.unitStatus))) throw new Error("Unknown Arden source status; review before import.");
    if (match[1] === "SV") twin++;
    if (number(unit.bedroomCount) === 3) three++;
    if (![3, 4].includes(number(unit.bedroomCount) ?? -1)) throw new Error("Unexpected Arden bedroom count.");
    names.add(name); locations.add(location);
  }
  if (twin !== 68 || three !== 484) throw new Error("Arden 1 release mix does not match official coverage: 68 twin villas / 484 three-bedroom homes.");
}

/** The current public endpoint deliberately returns CALLBACK_ONLY without a selling price. */
export function readArdenDetail(payload: unknown, source: SourceUnit) {
  if (!payload || typeof payload !== "object") throw new Error("Malformed Arden detail response.");
  const body = payload as Record<string, any>;
  const detail = body.data?.unitDetail;
  if (detail && typeof detail === "object") {
    if (![source.unitNumber, source.unitName].includes(detail.Name)) throw new Error("Arden detail identity mismatch.");
    if (detail.CurrencyIsoCode !== "AED") throw new Error("Arden detail currency is not AED.");
    return { price: publishedArdenPrice(detail.SellingPrice__c), reservation: number(body.reservationAmount), action: text(body.unitAction) };
  }
  if (["CALLBACK_ONLY", "RESERVE_NOW"].includes(body.unitAction) && body.currencyIsoCode === "AED") {
    return { price: null, reservation: number(body.reservationAmount), action: String(body.unitAction) };
  }
  throw new Error("Unrecognized Arden public detail response; do not infer a price.");
}

async function fetchResponse(url: string, init: RequestInit, fetchImpl: typeof fetch) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(25_000) });
      if (!response.ok) throw new Error(`Official Arden source returned HTTP ${response.status}.`);
      // Consume within the retry boundary: a response can time out after headers.
      const body = await response.text();
      return new Response(body, { status: response.status, headers: response.headers });
    } catch (error) {
      last = error;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw last;
}

export async function captureTheGroundsArden1(fetchImpl: typeof fetch = fetch, progress: (message: string) => void = () => {}) {
  const capturedAt = new Date().toISOString();
  const html = await (await fetchResponse(ARDEN1_ROUTE, {}, fetchImpl)).text();
  const sourceUnits = extractAllOfficialWorldAldarUnits(html, { preserveSourceOrder: true }) as SourceUnit[];
  validateArdenSource(sourceUnits);
  const results: Array<{ source: SourceUnit; detail: unknown; search: unknown; url: string; commercial: ReturnType<typeof readArdenDetail> }> = [];
  for (let index = 0; index < sourceUnits.length; index += 6) {
    const batch = await Promise.all(sourceUnits.slice(index, index + 6).map(async source => {
      const params = new URLSearchParams({ location_id: String(source.locationId), kiosk: "false" });
      const [detailResponse, searchResponse] = await Promise.all([
        fetchResponse(`${DETAIL_ROUTE}?${params}`, {}, fetchImpl),
        fetchResponse(SEARCH_ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          unitCode: String(source.unitNumber).replace(/^TheGrounds-/, ""),
          projectCode: "thegrounds", nationCode: "uae", cityCode: "dubai", clusterCode: "arden1",
        }) }, fetchImpl),
      ]);
      const detail: unknown = await detailResponse.json();
      const search = await searchResponse.json() as { url?: string };
      const url = search.url ? new URL(search.url, ARDEN1_ROUTE).toString() : "";
      if (url !== officialArdenUnitUrl(String(source.unitNumber))) throw new Error(`Official Arden link mismatch: ${source.unitNumber}.`);
      return { source, detail, search, url, commercial: readArdenDetail(detail, source) };
    }));
    results.push(...batch); // Promise.all retains the exact source order.
    if (index % 60 === 0 || results.length === sourceUnits.length) progress(`Arden 1: verified ${results.length}/${sourceUnits.length} detail responses and exact links.`);
  }
  const units: ArdenUnit[] = results.map(({ source, commercial, url }, index) => ({
    unit_name: String(source.unitNumber), aldar_link: url,
    unit_type: text(source.unitType), unit_category: text(source.unitCategory), unit_model: text(source.propertyName),
    bedrooms: String(source.bedroomCount), total_rooms: text(source.propertyName),
    status: null, source_unit_status: text(source.unitStatus),
    price_aed: commercial.price ?? publishedArdenPrice(source.price),
    reservation_amount: commercial.reservation, online_reservation_fee: null,
    plot_area_sqm: number(source.plotArea), saleable_area_sqm: number(source.saleableArea),
    total_area_sqm: number(source.suiteArea), terrace_area_sqm: null, balcony_area_sqm: number(source.balconyArea),
    service_charge_aed_sqm: null, service_charge_escalation_pct: null, car_parks: null,
    unit_finishes: source.isFurnished === false ? "Unfurnished" : null, features_spec: text(source.variantCode),
    inventory_category: "Official World of Aldar live capture", property_status: null, mandatory_pool: null,
    mandatory_premium: null, darna_applicable: null, virtual_tour: null, payment_plans: text(source.paymentPlan),
    building_section: "Arden 1", project_field: "Official source state is separate from NAS resale availability. CALLBACK_ONLY supplies no selling price; reservation amount is not a selling price.",
    source_sequence: index + 1, source_location_id: String(source.locationId), source_detail_checked: true,
    source_link_verified: true, source_action: commercial.action, source_route: new URL(ARDEN1_ROUTE).pathname,
    source_captured_at: capturedAt, source_plex: text(source.plex), source_variant_type: text(source.variantType),
    source_display_name: text(source.displayName),
  }));
  const project: ArdenProject & Record<string, unknown> = {
    slug: THE_GROUNDS_SLUG, name: "The Grounds", area: "dubai", community_name: "The Grounds",
    source_order: "api", source_route: new URL(ARDEN1_ROUTE).pathname, source_captured_at: capturedAt,
    source_file: "World of Aldar · The Grounds / Arden 1 official source", unit_count: units.length,
    available_count: 0, building_count: 1,
    buildings: [{ slug: "arden1", name: "Arden 1", unit_count: units.length, available_count: 0, units }],
  };
  return { project, html, sourceUnits, details: results, capturedAt };
}

export function validateTheGroundsInitialImport(value: unknown): ArdenProject {
  const p = value as ArdenProject;
  if (p?.slug !== THE_GROUNDS_SLUG || p.name !== "The Grounds" || p.area !== "dubai" || p.source_order !== "api" || p.source_route !== new URL(ARDEN1_ROUTE).pathname || p.buildings?.length !== 1 || p.buildings[0].slug !== "arden1" || p.buildings[0].name !== "Arden 1") {
    throw new Error("Expected Dubai > The Grounds > Arden 1, in official API order.");
  }
  const units = p.buildings[0].units;
  if (units.length !== ARDEN1_UNIT_COUNT || p.unit_count !== units.length) throw new Error("Incomplete Arden release coverage.");
  const names = new Set<string>();
  const locations = new Set<string>();
  let twin = 0; let three = 0;
  for (let index = 0; index < units.length; index++) {
    const u = units[index];
    if (!u.unit_name || !UNIT_PATTERN.test(u.unit_name) || names.has(u.unit_name) || !u.source_location_id || locations.has(String(u.source_location_id))) throw new Error("Mismatched or duplicate Arden unit identity.");
    if (u.source_sequence !== index + 1) throw new Error("Arden API source order was changed.");
    if (u.aldar_link !== officialArdenUnitUrl(u.unit_name) || u.source_link_verified !== true || u.source_detail_checked !== true || u.source_route !== p.source_route) throw new Error("Arden source detail/link not verified.");
    if (u.status !== null || !SOURCE_STATES.has(String(u.source_unit_status))) throw new Error("Arden source status must remain separate from NAS availability.");
    if (u.price_aed !== null && publishedArdenPrice(u.price_aed) !== u.price_aed) throw new Error("Arden placeholder or invalid price.");
    if (u.unit_name.includes("-SV-")) twin++;
    if (String(u.bedrooms) === "3") three++;
    if (!["3", "4"].includes(String(u.bedrooms))) throw new Error("Unexpected Arden bedroom count.");
    names.add(u.unit_name); locations.add(String(u.source_location_id));
  }
  if (twin !== 68 || three !== 484) throw new Error("Arden official release mix mismatch.");
  return p;
}
