/**
 * Aldar Other Projects router (Yas Island / Reeman / Al Ghadeer / etc.).
 *
 * Visibility: ONLY users with role="master" can call any procedure here.
 * Even regular "admin" users are blocked.
 *
 * Data source: server-side JSON at /server/data/aldar_other.json
 * (loaded once at import time so requests are O(lookup)).
 */
import { TRPCError } from "@trpc/server";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { masterProcedure, router } from "../_core/trpc";
import { areaForProject, orderedAreas, type AreaKey } from "../aldarAreas";
import { mergeImportedAldarProjects } from "../importedAldarProjects";

// ---------------------------------------------------------------------------
// Types (mirror the JSON shape produced by consolidate_other.py)
// ---------------------------------------------------------------------------
export type AldarOtherUnit = {
  unit_name: string | null;
  aldar_link: string | null;
  unit_type: string | null;
  unit_category: string | null;
  unit_model: string | null;
  bedrooms: string | null;
  total_rooms: string | null;
  status: string | null;
  price_aed: number | null;
  reservation_amount: number | null;
  online_reservation_fee: number | null;
  plot_area_sqm: number | null;
  saleable_area_sqm: number | null;
  total_area_sqm: number | null;
  terrace_area_sqm: number | null;
  balcony_area_sqm: number | null;
  service_charge_aed_sqm: number | null;
  service_charge_escalation_pct: number | null;
  car_parks: number | null;
  unit_finishes: string | null;
  features_spec: string | null;
  inventory_category: string | null;
  property_status: string | null;
  mandatory_pool: boolean | null;
  mandatory_premium: boolean | null;
  darna_applicable: boolean | null;
  virtual_tour: string | null;
  payment_plans: string | null;
  building_section: string | null;
  project_field: string | null;
  /** Raw static explorer label; this is deliberately not an operational availability state. */
  source_unit_status?: string | null;
  /** True when the source label is a generic capture label, not confirmed availability. */
  source_status_is_generic?: boolean | null;
  source_phase_page_published?: boolean | null;
  source_location_id?: string | null;
  source_project_sequence?: number | null;
  garage_area_sqm?: number | null;
  source_plot_type?: string | null;
  source_variant_type?: string | null;
  source_variant_code?: string | null;
  source_display_name?: string | null;
  source_view_area?: string | null;
  source_scheme?: string | null;
  source_property_number?: string | number | null;
  source_furnished?: string | boolean | null;
  source_payment_plan?: string | null;
  has_official_floorplan?: boolean | null;
  has_official_interior?: boolean | null;
  has_unique_view?: boolean | null;
  source_plex_code?: string | null;
  source_default_floor?: string | null;
  source_mirror?: string | null;
  /** ISO date of the manually captured official World of Aldar source. */
  source_captured_at?: string | null;
  /** Original World of Aldar cluster route used for this captured source row. */
  source_route?: string | null;
  /** Public source action, not a selling price or NAS availability. */
  source_action?: string | null;
  source_sequence?: number | null;
  source_plex?: string | null;
};

export type AldarOtherBuilding = {
  slug: string;
  name: string;
  unit_count: number;
  available_count: number;
  units: AldarOtherUnit[];
  source_phase_page_published?: boolean | null;
  source_route?: string | null;
};

export type OfficialStartingPrice = {
  unit_type: string;
  bedrooms: number;
  starting_price_aed: number;
};

export type OfficialStartingPrices = {
  label: string;
  source: string;
  source_url: string;
  captured_at: string;
  payment_plan: string;
  prices: OfficialStartingPrice[];
};

export type AldarOtherProjectSourceMetadata = {
  /** Preserve the API array order across the entire phase, not per section. */
  source_order?: "api" | null;
  source_route?: string | null;
  community_name?: string | null;
  source_phase_page_published?: boolean | null;
};

export type AldarOtherProject = AldarOtherProjectSourceMetadata & {
  slug: string;
  name: string;
  area: AreaKey;
  source_file: string;
  unit_count: number;
  available_count: number;
  building_count: number;
  buildings: AldarOtherBuilding[];
  /** Published project/type starting prices. These must never be read as unit prices. */
  published_starting_prices?: OfficialStartingPrices | null;
};

type Dataset = {
  exported_at: string;
  area: "other";
  project_count: number;
  total_units: number;
  total_available: number;
  projects: AldarOtherProject[];
};

// ---------------------------------------------------------------------------
// Loader (cached for the lifetime of the process)
// ---------------------------------------------------------------------------
const __dirname = dirname(fileURLToPath(import.meta.url));
let DATA: Dataset | null = null;

/** The Canopies export names buildings B1–B6 but leaves their slug blank. */
function normalizeKnownBuildingSlugs(data: Dataset) {
  const canopies = data.projects.find(project => project.slug === "the-canopies");
  if (!canopies) return;
  for (const building of canopies.buildings) {
    if (!building.slug && /^B[1-6]$/i.test(building.name || "")) {
      building.slug = building.name.toLowerCase();
    }
  }
}

export function getDataset(): Dataset {
  if (DATA) return DATA;
  // Try multiple plausible locations so the file is found both in
  // development (tsx + server/data) and after esbuild bundling (dist/data).
  const candidates = [
    resolve(__dirname, "..", "data", "aldar_other.json"),
    resolve(__dirname, "data", "aldar_other.json"),
    resolve(process.cwd(), "server", "data", "aldar_other.json"),
    resolve(process.cwd(), "dist", "data", "aldar_other.json"),
    resolve(process.cwd(), "data", "aldar_other.json"),
  ];
  let raw: string | null = null;
  let lastErr: unknown = null;
  for (const p of candidates) {
    try {
      raw = readFileSync(p, "utf-8");
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!raw) {
    console.error("[aldarOther] Failed to load aldar_other.json from any of:", candidates, lastErr);
    throw new Error("Aldar Other dataset not found on server");
  }
  DATA = JSON.parse(raw) as Dataset;
  normalizeKnownBuildingSlugs(DATA);
  return DATA;
}

export function statusGroup(status: string | null): string {
  const s = (status || "").trim().toLowerCase();
  if (s === "available") return "available";
  if (s === "new") return "new";
  if (s === "booked") return "booked";
  if (s === "blocked") return "blocked";
  if (s === "reserved") return "reserved";
  if (s === "sold") return "sold";
  return "other";
}

/** Prefer a live World of Aldar explorer label for presentation only. */
export function isGenericGroundsAvailability(unit: Pick<AldarOtherUnit, "status" | "source_unit_status" | "source_status_is_generic">): boolean {
  return unit.source_status_is_generic === true;
}

export function displayStatus(unit: Pick<AldarOtherUnit, "status" | "source_unit_status" | "source_status_is_generic">): string | null {
  return isGenericGroundsAvailability(unit) ? unit.status ?? null : unit.source_unit_status ?? unit.status;
}

type StatusBreakdown = {
  available: number;
  new: number;
  booked: number;
  blocked: number;
  reserved: number;
  sold: number;
  other: number;
  total: number;
};

export function breakdown(units: Array<Pick<AldarOtherUnit, "status" | "source_unit_status" | "source_status_is_generic">>): StatusBreakdown {
  const out: StatusBreakdown = {
    available: 0,
    new: 0,
    booked: 0,
    blocked: 0,
    reserved: 0,
    sold: 0,
    other: 0,
    total: 0,
  };
  for (const u of units) {
    const k = statusGroup(displayStatus(u)) as keyof Omit<StatusBreakdown, "total">;
    out[k] += 1;
    out.total += 1;
  }
  return out;
}

const LIVE_STATUSES = new Set(["available", "new", "booked", "blocked", "reserved"]);
export function isLive(s: string | null) {
  return LIVE_STATUSES.has(statusGroup(s));
}

async function getMergedProjects() {
  return mergeImportedAldarProjects("other", getDataset().projects);
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
export const aldarOtherRouter = router({
  /**
   * Projects grouped by Area, with optional filters applied to the per-project
   * aggregates. Each project carries a documented original-price range over
   * units with a source price; live/available counts remain operational only.
   * and filter without fetching unit-level detail.
   *
   * Filters:
   *  - availableOnly: keep only projects that have >=1 available unit
   *  - priceMin/priceMax (AED): keep projects whose live price range overlaps
   *  - q: case-insensitive match on project name
   */
  listByArea: masterProcedure
    .input(
      z
        .object({
          availableOnly: z.boolean().optional().default(false),
          priceMin: z.number().int().min(0).optional(),
          priceMax: z.number().int().min(0).optional(),
          q: z.string().max(128).optional(),
        })
        .optional()
        .default(() => ({ availableOnly: false })),
    )
    .query(async ({ input }) => {
      const data = getDataset();
      const importedRows = await getMergedProjects();
      const q = (input.q || "").trim().toLowerCase();

      type ProjectCard = {
        slug: string;
        name: string;
        area: AreaKey;
        unit_count: number;
        building_count: number;
        breakdown: ReturnType<typeof breakdown>;
        live_count: number;
        available_count: number;
        price_min: number | null;
        price_max: number | null;
        official_starting_price_min: number | null;
      };

      const cards: ProjectCard[] = [];
      for (const p of importedRows) {
        const allUnits = p.buildings.flatMap(b => b.units);
        const liveUnits = allUnits.filter(u => isLive(displayStatus(u)));
        const documentedPrices = allUnits
          .map(u => u.price_aed)
          .filter((n): n is number => typeof n === "number" && n > 0);
        const priceMin = documentedPrices.length ? Math.min(...documentedPrices) : null;
        const priceMax = documentedPrices.length ? Math.max(...documentedPrices) : null;
        const startingPrices = p.published_starting_prices?.prices
          .map(price => price.starting_price_aed)
          .filter(price => typeof price === "number" && price > 0) ?? [];
        const officialStartingPriceMin = startingPrices.length ? Math.min(...startingPrices) : null;
        const availableCount = allUnits.filter(u => statusGroup(u.status) === "available").length;

        // Apply filters at the project level.
        if (input.availableOnly && availableCount === 0) continue;
        if (q && !p.name.toLowerCase().includes(q)) continue;
        if (input.priceMin != null || input.priceMax != null) {
          // Need a documented source price range to compare.
          if (priceMin == null || priceMax == null) continue;
          if (input.priceMin != null && priceMax < input.priceMin) continue;
          if (input.priceMax != null && priceMin > input.priceMax) continue;
        }

        cards.push({
          slug: p.slug,
          name: p.name,
          area: areaForProject(p.slug),
          unit_count: p.unit_count,
          building_count: p.building_count,
          breakdown: breakdown(allUnits),
          live_count: liveUnits.length,
          available_count: availableCount,
          price_min: priceMin,
          price_max: priceMax,
          official_starting_price_min: officialStartingPriceMin,
        });
      }

      // Group into ordered areas; drop empty areas.
      const areas = orderedAreas()
        .map(meta => {
          const projects = cards
            .filter(c => c.area === meta.key)
            .sort(
              (a, b) =>
                b.available_count - a.available_count ||
                b.live_count - a.live_count ||
                a.name.localeCompare(b.name),
            );
          const areaAvailable = projects.reduce((s, c) => s + c.available_count, 0);
          const areaLive = projects.reduce((s, c) => s + c.live_count, 0);
          const areaUnits = projects.reduce((s, c) => s + c.unit_count, 0);
          return {
            key: meta.key,
            name: meta.name,
            nameAr: meta.nameAr,
            project_count: projects.length,
            unit_count: areaUnits,
            live_count: areaLive,
            available_count: areaAvailable,
            projects,
          };
        })
        .filter(a => a.project_count > 0);

      return {
        exported_at: data.exported_at,
        total_units: cards.reduce((sum, project) => sum + project.unit_count, 0),
        total_available: cards.reduce((sum, project) => sum + project.available_count, 0),
        matched_projects: cards.length,
        areas,
      };
    }),

  /** Lightweight summary across all projects (no per-unit detail). */
  listProjects: masterProcedure.query(async () => {
    const data = getDataset();
    const projects = (await getMergedProjects()).map(p => {
      // Aggregate breakdown across all buildings
      const allUnits = p.buildings.flatMap(b => b.units);
      return {
        slug: p.slug,
        name: p.name,
        unit_count: p.unit_count,
        building_count: p.building_count,
        breakdown: breakdown(allUnits),
        live_count: allUnits.filter(u => isLive(displayStatus(u))).length,
        available_count: allUnits.filter(u => statusGroup(u.status) === "available").length,
      };
    });
    projects.sort((a, b) => b.live_count - a.live_count || a.name.localeCompare(b.name));
    return {
      exported_at: data.exported_at,
      project_count: projects.length,
      total_units: projects.reduce((sum, project) => sum + project.unit_count, 0),
      total_available: projects.reduce((sum, project) => sum + project.breakdown.available, 0),
      projects,
    };
  }),

  /** Project details: buildings (with breakdowns) but no per-unit detail. */
  getProject: masterProcedure
    .input(z.object({ slug: z.string().min(1).max(128) }))
    .query(async ({ input }) => {
      const p = (await getMergedProjects()).find(pp => pp.slug === input.slug);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      return {
        slug: p.slug,
        name: p.name,
        area: areaForProject(p.slug),
        source_order: p.source_order ?? null,
        source_route: p.source_route ?? null,
        community_name: p.community_name ?? null,
        source_file: p.source_file,
        published_starting_prices: p.published_starting_prices ?? null,
        unit_count: p.unit_count,
        building_count: p.building_count,
        buildings: p.buildings.map(b => ({
          slug: b.slug,
          name: b.name,
          unit_count: b.unit_count,
          breakdown: breakdown(b.units),
          live_count: b.units.filter(u => isLive(displayStatus(u))).length,
          price_min: (() => {
            const prices = b.units.map(u => u.price_aed).filter((value): value is number => typeof value === "number" && value > 0);
            return prices.length ? Math.min(...prices) : null;
          })(),
          price_max: (() => {
            const prices = b.units.map(u => u.price_aed).filter((value): value is number => typeof value === "number" && value > 0);
            return prices.length ? Math.max(...prices) : null;
          })(),
          source_phase_page_published: b.source_phase_page_published ?? null,
          source_route: b.source_route ?? p.source_route ?? null,
        })),
      };
    }),

  /** Building details: full unit list. */
  getBuilding: masterProcedure
    .input(
      z.object({
        projectSlug: z.string().min(1).max(128),
        buildingSlug: z.string().min(1).max(128),
      }),
    )
    .query(async ({ input }) => {
      const p = (await getMergedProjects()).find(pp => pp.slug === input.projectSlug);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      const b = p.buildings.find(bb => bb.slug === input.buildingSlug);
      if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "Building not found" });
      return {
        project: {
          slug: p.slug,
          name: p.name,
          area: areaForProject(p.slug),
          source_order: p.source_order ?? null,
          source_route: p.source_route ?? null,
          community_name: p.community_name ?? null,
          ...(p.source_phase_page_published != null ? { source_phase_page_published: p.source_phase_page_published } : {}),
        },
        slug: b.slug,
        name: b.name,
        ...(b.source_phase_page_published != null ? { source_phase_page_published: b.source_phase_page_published } : {}),
        ...(b.source_route != null || p.source_route != null ? { source_route: b.source_route ?? p.source_route } : {}),
        unit_count: b.unit_count,
        breakdown: breakdown(b.units),
        units: b.units,
      };
    }),

  /** Single unit. */
  getUnit: masterProcedure
    .input(
      z.object({
        projectSlug: z.string().min(1).max(128),
        buildingSlug: z.string().min(1).max(128),
        unitName: z.string().min(1).max(256),
      }),
    )
    .query(async ({ input }) => {
      const p = (await getMergedProjects()).find(pp => pp.slug === input.projectSlug);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      const b = p.buildings.find(bb => bb.slug === input.buildingSlug);
      if (!b) throw new TRPCError({ code: "NOT_FOUND", message: "Building not found" });
      const u = b.units.find(uu => uu.unit_name === input.unitName);
      if (!u) throw new TRPCError({ code: "NOT_FOUND", message: "Unit not found" });
      return {
        project: { slug: p.slug, name: p.name },
        building: { slug: b.slug, name: b.name },
        unit: u,
      };
    }),

  /**
   * Cross-project search by unit name. Returns up to 100 matches with the
   * minimum fields needed to render a result card and navigate.
   */
  searchUnits: masterProcedure
    .input(
      z.object({
        query: z.string().min(1).max(128),
        liveOnly: z.boolean().optional().default(false),
        limit: z.number().int().min(1).max(200).optional().default(100),
      }),
    )
    .query(async ({ input }) => {
      const projects = await getMergedProjects();
      const q = input.query.trim().toLowerCase();
      const hits: Array<{
        projectSlug: string;
        projectName: string;
        buildingSlug: string;
        buildingName: string;
        unitName: string;
        status: string | null;
        price_aed: number | null;
        aldar_link: string | null;
        bedrooms: string | null;
        plot_area_sqm: number | null;
        total_area_sqm: number | null;
        source_unit_status?: string | null;
        source_status_is_generic?: boolean | null;
      }> = [];

      outer: for (const p of projects) {
        for (const b of p.buildings) {
          for (const u of b.units) {
            if (!u.unit_name) continue;
            if (!u.unit_name.toLowerCase().includes(q)) continue;
            if (input.liveOnly && !isLive(displayStatus(u))) continue;
            hits.push({
              projectSlug: p.slug,
              projectName: p.name,
              buildingSlug: b.slug,
              buildingName: b.name,
              unitName: u.unit_name,
              status: displayStatus(u),
              source_unit_status: u.source_unit_status,
              source_status_is_generic: u.source_status_is_generic,
              price_aed: u.price_aed,
              aldar_link: u.aldar_link,
              bedrooms: u.bedrooms,
              plot_area_sqm: u.plot_area_sqm,
              total_area_sqm: u.total_area_sqm,
            });
            if (hits.length >= input.limit) break outer;
          }
        }
      }
      return { hits };
    }),
});
