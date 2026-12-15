import { extractAllOfficialWorldAldarUnits } from "./alGhadeerOfficialCapture";
import { publishedArdenPrice, readArdenDetail, type ArdenProject, type ArdenUnit } from "./theGroundsArdenOfficialCapture";

export const GROUNDS_PARENT_URL = "https://world.aldar.com/uae/dubai/thegrounds";
export const GROUNDS_PHASES = [
  { slug: "arden1", code: "Arden1", name: "Arden 1", count: 796 },
  { slug: "arden2", code: "Arden2", name: "Arden 2", count: 520 },
  { slug: "arden3b", code: "Arden3B", name: "Arden 3B", count: 285 },
] as const;
type Source = Record<string, any>;
export type GroundsProject = ArdenProject & Record<string, any>;
const pattern = /^TheGrounds-(Arden1|Arden2|Arden3B)-(TH|SV|V)-(\d{3})_(\d{2})$/;
const validStates = new Set(["Available", "New", "Sold", "Booked", "Blocked", "Reserved"]);
const text = (v: unknown): string | null => typeof v === "string" && v.trim() ? v.trim() : null;
const number = (v: unknown): number | null => {
  if (v == null || v === "" || typeof v === "boolean") return null;
  const n = Number(v); return Number.isFinite(n) ? n : null;
};

/** This encoding is independently checked against every actual unitSearch response. */
export function expectedGroundsUnitLink(name: string): string | null {
  const m = pattern.exec(name); if (!m) return null;
  const phase = m[1].toLowerCase();
  const code = `${m[2] === "TH" ? "" : m[2].toLowerCase()}${m[3]}_${m[4]}`;
  return `${GROUNDS_PARENT_URL}/${phase}?selectedUnit=thegrounds_${phase}_${code}`;
}

export function validateGroundsSource(units: Source[]) {
  const names = new Set<string>(), ids = new Set<string>();
  for (const phase of GROUNDS_PHASES) {
    if (units.filter(u => u.clusterName === phase.name).length !== phase.count) throw new Error(`Incomplete ${phase.name} coverage; expected ${phase.count}.`);
  }
  if (units.length !== GROUNDS_PHASES.reduce((s, p) => s + p.count, 0)) throw new Error("Unexpected The Grounds full-release coverage.");
  for (const u of units) {
    const name = text(u.unitNumber), id = text(u.locationId), m = name && pattern.exec(name);
    const phase = GROUNDS_PHASES.find(p => p.code === m?.[1]);
    if (!name || !id || !m || !phase || names.has(name) || ids.has(id) || u.clusterName !== phase.name || u.communityName !== "thegrounds") throw new Error("Duplicate or mismatched The Grounds source identity.");
    if (!validStates.has(String(u.unitStatus)) || ![3, 4].includes(Number(u.bedroomCount))) throw new Error("Unexpected Grounds state or bedroom count.");
    if ((m[2] === "TH" && u.unitType !== "TownHouse") || (m[2] === "SV" && u.unitType !== "Twin Villa") || (m[2] === "V" && u.unitType !== "Villa")) throw new Error("Grounds unit type/code mismatch.");
    names.add(name); ids.add(id);
  }
}

async function response(url: string, init: RequestInit, fetchImpl: typeof fetch) {
  let error: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetchImpl(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(25_000) });
      const body = await r.text();
      if (!r.ok && r.status !== 404) throw new Error(`Grounds official HTTP ${r.status}.`);
      return new Response(body, { status: r.status, headers: r.headers });
    } catch (e) { error = e; if (i < 2) await new Promise(r => setTimeout(r, 500 * (i + 1))); }
  }
  throw error;
}

export async function captureTheGroundsAllPhases(fetchImpl: typeof fetch = fetch, progress: (message: string) => void = () => {}) {
  const capturedAt = new Date().toISOString();
  const parentResponse = await response(GROUNDS_PARENT_URL, {}, fetchImpl);
  if (!parentResponse.ok) throw new Error("The Grounds parent page unavailable.");
  const html = await parentResponse.text();
  const sourceUnits = extractAllOfficialWorldAldarUnits(html, { preserveSourceOrder: true }) as Source[];
  validateGroundsSource(sourceUnits);
  const generic = sourceUnits.every(u => u.unitStatus === "Available");
  const projectSequence = new Map(sourceUnits.map((u, i) => [u.unitNumber, i + 1]));
  const pages: Array<{ slug: string; url: string; http: number; html: string; published: boolean }> = [];
  const ordered: Source[] = [];
  for (const phase of GROUNDS_PHASES) {
    const url = `${GROUNDS_PARENT_URL}/${phase.slug}`;
    const r = await response(url, {}, fetchImpl); const body = await r.text();
    const published = r.ok;
    if (!published && phase.slug !== "arden3b") throw new Error(`${phase.name} phase page unavailable.`);
    const units = published ? extractAllOfficialWorldAldarUnits(body, { preserveSourceOrder: true }) as Source[] : sourceUnits.filter(u => u.clusterName === phase.name);
    if (units.length !== phase.count || units.some(u => u.clusterName !== phase.name)) throw new Error(`${phase.name} phase/parent source mismatch.`);
    const byName = new Map(sourceUnits.map(u => [u.unitNumber, u]));
    for (const u of units) if (byName.get(u.unitNumber)?.locationId !== u.locationId) throw new Error("Grounds phase identity differs from parent.");
    ordered.push(...units); pages.push({ slug: phase.slug, url, http: r.status, html: body, published });
    progress(`${phase.name}: ${units.length} official source records; phase page ${r.status}.`);
  }
  const details: Array<{ source: Source; detail: unknown; search: unknown; url: string; commercial: ReturnType<typeof readArdenDetail> }> = new Array(ordered.length);
  let cursor = 0, completed = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (cursor < ordered.length) {
      const i = cursor++; const source = ordered[i];
      const phase = GROUNDS_PHASES.find(p => p.name === source.clusterName)!;
      const query = new URLSearchParams({ location_id: String(source.locationId), kiosk: "false" });
      const [d, s] = await Promise.all([
        response(`https://world.aldar.com/api/unit-detail?${query}`, {}, fetchImpl),
        response("https://world.aldar.com/api/unitSearch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unitCode: String(source.unitNumber).replace(/^TheGrounds-/, ""), projectCode: "thegrounds", nationCode: "uae", cityCode: "dubai", clusterCode: phase.slug }) }, fetchImpl),
      ]);
      if (!d.ok || !s.ok) throw new Error(`Grounds detail/search unavailable: ${source.unitNumber}.`);
      const detail = await d.json(); const search = await s.json() as { url?: string };
      const url = search.url ? new URL(search.url, GROUNDS_PARENT_URL).toString() : "";
      if (url !== expectedGroundsUnitLink(String(source.unitNumber))) throw new Error(`Grounds exact search identity mismatch: ${source.unitNumber}.`);
      details[i] = { source, detail, search, url, commercial: readArdenDetail(detail, source) };
      completed++; if (completed % 100 === 0 || completed === ordered.length) progress(`The Grounds: ${completed}/${ordered.length} detail and exact search responses verified.`);
    }
  }));
  const buildings = GROUNDS_PHASES.map(phase => {
    const page = pages.find(p => p.slug === phase.slug)!;
    const units: ArdenUnit[] = details.filter(d => d.source.clusterName === phase.name).map(({ source, commercial, url }, i) => ({
      unit_name: String(source.unitNumber), aldar_link: page.published ? url : GROUNDS_PARENT_URL,
      unit_type: text(source.unitType), unit_category: text(source.unitCategory), unit_model: text(source.propertyName),
      bedrooms: String(source.bedroomCount), total_rooms: text(source.propertyName), status: null,
      source_unit_status: text(source.unitStatus), source_status_is_generic: generic,
      price_aed: commercial.price ?? publishedArdenPrice(source.price), reservation_amount: commercial.reservation,
      online_reservation_fee: null, plot_area_sqm: number(source.plotArea), saleable_area_sqm: number(source.saleableArea),
      total_area_sqm: number(source.suiteArea), balcony_area_sqm: number(source.balconyArea), garage_area_sqm: number(source.garageArea),
      terrace_area_sqm: null, service_charge_aed_sqm: null, service_charge_escalation_pct: null, car_parks: null,
      unit_finishes: source.isFurnished === true ? "Furnished" : source.isFurnished === false ? "Unfurnished" : null,
      features_spec: text(source.variantCode), inventory_category: "Official World of Aldar live capture", property_status: null,
      mandatory_pool: null, mandatory_premium: typeof source.isPremium === "boolean" ? source.isPremium : null,
      darna_applicable: null, virtual_tour: null, payment_plans: text(source.paymentPlan), building_section: phase.name,
      project_field: "Raw Aldar Available is a generic source label, not confirmed availability. Callback and reservation amounts are not selling prices.",
      source_location_id: String(source.locationId), source_sequence: i + 1, source_project_sequence: projectSequence.get(source.unitNumber),
      source_captured_at: capturedAt, source_detail_checked: true, source_link_verified: true, source_exact_link: url,
      source_phase_page_published: page.published, source_route: new URL(page.url).pathname,
      source_parent_route: new URL(GROUNDS_PARENT_URL).pathname, source_action: commercial.action,
      source_plex: text(source.plex), source_plex_code: text(source.plexCode), source_variant_type: text(source.variantType),
      source_variant_code: text(source.variantCode), source_display_name: text(source.displayName), source_property_number: number(source.propertyNumber),
      source_furnished: typeof source.isFurnished === "boolean" ? source.isFurnished : null,
      source_payment_plan: text(source.paymentPlan), source_down_payment_percentage: number(source.downPaymentPercentage),
      source_default_floor: text(source.defaultFloor), source_mirror: text(source.mirror), source_north_bearing: number(source.northBearing),
      source_facade_type: text(source.facadeType), source_unit_model: text(source.unitModel), source_unit_short_name: text(source.unitShortName),
      has_official_floorplan: source.hasFloorplan === true, has_official_interior: source.hasInterior === true,
      has_unique_view: source.hasUniqueView === true, source_visible: source.isVisible === true,
      source_explorable: source.isExplorable === true, source_interior_explorable: source.isInteriorExplorable === true,
      source_disable_unit: source.disableUnit === true, source_showhome: source.isShowhome === true,
      source_enable_for_kiosk: source.enableForKiosk === true, source_assigned_to_sales_agent: source.assignedToSalesAgent === true,
      source_bathroom_count: number(source.bathroomCount), source_parking_lot_url: text(source.parkingLotUrl),
      source_raw_unit: source,
    }));
    return { slug: phase.slug, name: phase.name, unit_count: units.length, available_count: 0, source_route: new URL(page.url).pathname, source_phase_page_published: page.published, units };
  });
  const project: GroundsProject = {
    slug: "the-grounds", name: "The Grounds", area: "dubai", community_name: "The Grounds", source_order: "api",
    source_route: new URL(GROUNDS_PARENT_URL).pathname, source_captured_at: capturedAt,
    source_file: "World of Aldar · The Grounds · complete Arden 1 / Arden 2 / Arden 3B source capture",
    unit_count: ordered.length, available_count: 0, building_count: buildings.length, buildings,
  };
  validateGroundsCompleteProject(project);
  return { project, html, pages, sourceUnits, details, capturedAt };
}

export function validateGroundsCompleteProject(value: unknown): GroundsProject {
  const p = value as GroundsProject;
  if (p?.slug !== "the-grounds" || p.name !== "The Grounds" || p.area !== "dubai" || p.source_order !== "api" || p.source_route !== new URL(GROUNDS_PARENT_URL).pathname || p.buildings?.length !== 3) throw new Error("Expected all3 Dubai > The Grounds phases in API order.");
  const names = new Set<string>(), ids = new Set<string>(), projectPositions = new Set<number>();
  for (const phase of GROUNDS_PHASES) {
    const b = p.buildings.find(b => b.slug === phase.slug);
    if (!b || b.name !== phase.name || b.units.length !== phase.count || b.unit_count !== b.units.length) throw new Error(`Incomplete ${phase.name} project coverage.`);
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i]; const m = pattern.exec(String(u.unit_name)); const exact = expectedGroundsUnitLink(String(u.unit_name));
      if (!m || m[1] !== phase.code || !u.source_location_id || names.has(String(u.unit_name)) || ids.has(String(u.source_location_id))) throw new Error("Duplicate or mismatched full Grounds identity.");
      if (u.source_sequence !== i + 1 || !Number.isInteger(u.source_project_sequence) || projectPositions.has(Number(u.source_project_sequence))) throw new Error("Grounds API source order mismatch.");
      if (u.source_exact_link !== exact || u.source_link_verified !== true || u.source_detail_checked !== true || u.source_route !== `/uae/dubai/thegrounds/${phase.slug}`) throw new Error("Grounds source links/details not verified.");
      if (u.aldar_link !== (u.source_phase_page_published ? exact : GROUNDS_PARENT_URL)) throw new Error("Grounds unpublished phase must retain safe parent link.");
      if (u.status !== null || !validStates.has(String(u.source_unit_status))) throw new Error("Captured Grounds operational status must stay separate.");
      if (u.price_aed !== null && publishedArdenPrice(u.price_aed) !== u.price_aed) throw new Error("Grounds invalid/placeholder selling price.");
      names.add(String(u.unit_name)); ids.add(String(u.source_location_id)); projectPositions.add(Number(u.source_project_sequence));
    }
  }
  if (p.unit_count !== names.size || p.unit_count !== 1601 || Array.from(projectPositions).some(n => n < 1 || n > p.unit_count)) throw new Error("Grounds full snapshot coverage/order mismatch.");
  return p;
}

/** Patch exact identities only; preserve all previous operational/owner/document data. */
export function mergeGroundsProject(previous: Record<string, any>, incoming: GroundsProject): GroundsProject {
  if (previous.slug !== incoming.slug) throw new Error("Grounds patch cannot target another project.");
  const old = new Map<string, any>();
  for (const b of previous.buildings ?? []) for (const u of b.units ?? []) { if (old.has(u.unit_name)) throw new Error("Duplicate prior Grounds identity."); old.set(u.unit_name, u); }
  const found = new Set<string>();
  const buildings = incoming.buildings.map(b => ({ ...b, units: b.units.map(u => {
    const prior = old.get(String(u.unit_name)); found.add(String(u.unit_name));
    if (prior?.source_location_id && prior.source_location_id !== u.source_location_id) throw new Error("Existing Grounds location identity changed.");
    const merged: ArdenUnit = { ...prior, ...u, status: prior?.status ?? null, price_aed: u.price_aed ?? prior?.price_aed ?? null };
    for (const [key, value] of Object.entries(u)) if (value === null && prior?.[key] != null && key !== "status") merged[key] = prior[key];
    return merged;
  }) }));
  if (Array.from(old.keys()).some(k => !found.has(k))) throw new Error("Full Grounds patch cannot remove an existing unit.");
  const result = { ...previous, ...incoming, buildings } as GroundsProject;
  const countAvailable = (units: ArdenUnit[]) => units.filter(u => String(u.status).toLowerCase() === "available").length;
  for (const b of result.buildings) b.available_count = countAvailable(b.units);
  result.available_count = result.buildings.reduce((s, b) => s + b.available_count, 0);
  return result;
}
