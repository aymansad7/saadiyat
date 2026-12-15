import type { Request, Response } from "express";
import { getSaadiyatDataset } from "./routers/aldarSaadiyat";
import { getDataset as getOtherDataset } from "./routers/aldarOther";
import { ARDEN1_ROUTE, officialArdenUnitUrl } from "./theGroundsArdenOfficialCapture";

const ALDAR_HOST = "world.aldar.com";
const TIMEOUT_MS = 12_000;

const CURRENT_UNIT_QUERY = "unitstate=floorplan&scheme=S1&furnished=true";
const GROUNDS_PARENT_ROUTE = "https://world.aldar.com/uae/dubai/thegrounds";
const GROUNDS_PHASE_ROUTES: Record<string, string> = {
  arden1: ARDEN1_ROUTE,
  arden2: `${GROUNDS_PARENT_ROUTE}/arden2`,
  arden3b: `${GROUNDS_PARENT_ROUTE}/arden3b`,
};

type GroundsUnitMetadata = {
  unit_name?: string | null;
  aldar_link?: string | null;
  source_exact_link?: string | null;
  source_link_verified?: boolean;
  source_phase_page_published?: boolean;
};

function groundsIdentity(unitName: string) {
  const match = /^TheGrounds-(arden1|arden2|arden3b)-(TH|SV|V)-(\d{3})_(\d{2})$/i.exec(unitName.trim());
  if (!match) return null;
  const phase = match[1].toLowerCase();
  const type = match[2].toUpperCase();
  const prefix = type === "TH" ? "" : type.toLowerCase();
  return {
    phase,
    type,
    selectedUnit: `thegrounds_${phase}_${prefix}${match[3]}_${match[4]}`,
    route: GROUNDS_PHASE_ROUTES[phase],
  };
}

function groundsStoredExactLink(unitName: string, rawUrl: string | null | undefined) {
  const identity = groundsIdentity(unitName);
  if (!identity || !rawUrl) return null;
  const project = getOtherDataset().projects.find(p => p.slug === "the-grounds");
  const stored = project?.buildings.flatMap(b => b.units).find(u => u.unit_name === unitName) as GroundsUnitMetadata | undefined;
  if (!stored || stored.source_link_verified !== true) return null;
  const recorded = stored.source_exact_link ?? stored.aldar_link;
  if (!recorded || rawUrl !== recorded) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.hostname !== ALDAR_HOST || url.pathname !== new URL(identity.route).pathname) return null;
    if (url.searchParams.get("selectedUnit") !== identity.selectedUnit || Array.from(url.searchParams.keys()).some(key => key !== "selectedUnit")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Official project explorers used only when Aldar does not publish an exact
 * unit route any longer. Every entry below was checked against a live World of
 * Aldar response on 3 October 2026. The fallback never pretends to be an exact
 * unit URL.
 */
const OFFICIAL_PROJECT_FALLBACKS: Record<string, { city: "abudhabi" | "dubai"; project: string }> = {
  "louvreresidences": { city: "abudhabi", project: "louvreresidences" },
  "grove": { city: "abudhabi", project: "grove" },
  "manaratresidences3": { city: "abudhabi", project: "manarat" },
  "haven": { city: "dubai", project: "haven" },
  // Official new-phase project page checked on 17 November 2026. Its exact
  // public unit pages are not published yet; never fabricate a unit locator.
  "the-canopies-sanctuary": { city: "abudhabi", project: "thecanopies2" },
};
const WITHDRAWN_CURRENT_UNIT_KEYS = new Set([
  "the-row-saadiyat:therowsaadiyat-b1-01-15",
  "the-row-saadiyat:therowsaadiyat-b2-01-05",
  "the-row-saadiyat:therowsaadiyat-b5-01-04",
  "the-row-saadiyat:therowsaadiyat-b6-01-03",
  "the-row-saadiyat:therowsaadiyat-b7-01-11",
  "almarjan:almarjan-b2-16-09",
  "the-canopies:thecanopies-b1-02-04",
  "the-canopies:thecanopies-b3-02-08",
  "the-canopies:thecanopies-b6-02-08",
  "fahidbeachresidences:fahidbeachresidences-b5-01-04",
  "louvreresidences:grove-r16-05-09",
]);

type SeiSourceUnit = { unit_name: string | null; aldar_link: string | null };

/**
 * Sei currently publishes a project-interactive URL with an opaque, per-unit
 * query parameter. Resolve that parameter from the server-side source snapshot
 * so callers cannot pair an arbitrary Sei URL with a different unit code.
 */
function verifiedSeiSourceLocator(unitName: string) {
  const project = getSaadiyatDataset().projects.find(item => item.slug === "sei-saadiyat");
  const unit = project?.buildings
    .flatMap(building => building.units)
    .find(item => item.unit_name?.toLowerCase() === unitName.toLowerCase()) as SeiSourceUnit | undefined;
  const raw = unit?.aldar_link;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (
      url.protocol !== "https:" ||
      url.hostname !== ALDAR_HOST ||
      url.pathname !== "/uae/abudhabi/seisaadiyat" ||
      !url.searchParams.get("unit")
    ) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Current URLs verified against a live World of Aldar response on 27 Aug 2026.
 * A rule is deliberately scoped by both the internal project slug and the
 * documented unit-code pattern, so a code from another project cannot acquire
 * an arbitrary Aldar URL.
 */
function currentAldarUnitUrl(projectSlug: string | null | undefined, unitName: string) {
  const project = (projectSlug || "").trim().toLowerCase();
  const unit = unitName.trim();
  if (project === "the-grounds") {
    const identity = groundsIdentity(unit);
    if (!identity || identity.phase !== "arden1") return null;
    const expected = officialArdenUnitUrl(unit);
    const stored = getOtherDataset().projects.find(p => p.slug === "the-grounds")?.buildings
      .flatMap(b => b.units).find(u => u.unit_name === unit) as GroundsUnitMetadata | undefined;
    const recorded = stored?.source_exact_link ?? stored?.aldar_link;
    return stored?.source_link_verified === true && recorded === expected ? expected : null;
  }
  if (WITHDRAWN_CURRENT_UNIT_KEYS.has(`${project}:${unit.toLowerCase()}`)) return null;
  let path: string | null = null;
  let code: string | null = null;

  const prefixed = (prefix: RegExp, projectPath: string) => {
    const match = prefix.exec(unit);
    if (!match) return null;
    return { projectPath, code: match[1] };
  };

  const result =
    project === "gardenia-bay"
      ? (() => {
          const match = /^gardenia-([^-]+)-b\d+-(.+)$/i.exec(unit);
          return match ? { projectPath: "gardenia", code: `${match[1]}-${match[2]}` } : null;
        })()
      : project === "al-deem-townhomes"
        ? (() => {
            const match = /^aldeemtownhomes-aldeem-th-(\d+)$/i.exec(unit);
            return match ? { projectPath: "aldeemtownhomes", code: `AlDeem-${match[1]}-01` } : null;
          })()
      : project === "almarjan"
      ? prefixed(/^almarjan-(.+)$/i, "almarjan")
      : project === "rosso-bay-residences"
        ? prefixed(/^almarjan-(.+)$/i, "almarjan")
        : project === "al-ghadeer-gardens"
          ? (() => {
            const match = /^alghadeergardens-((?:r|n)\d+-(?:v|th)-\d+(?:-[a-z]+)?(?:-\d+)?)$/i.exec(unit);
            if (!match) return null;
            const code = /-\d{2}$/i.test(match[1]) ? match[1] : `${match[1]}-01`;
            return { projectPath: "alghadeergardens", code };
            })()
          : project === "al-ghadeer-parks-1"
            ? prefixed(/^alghadeerparks1-(nc-(?:v|th)-\d+-\d+)$/i, "alghadeerparks1")
            : project === "al-ghadeer-parks-2"
              ? prefixed(/^alghadeerparks2-(nd-(?:v|th)-\d+-\d+)$/i, "alghadeerparks2")
        : project === "nobu-residences"
          ? (() => {
              const match = /^noburesidences-b2-east-(\d{2}-\d{2})$/i.exec(unit);
              return match ? { projectPath: "noburesidences", code: `B2E-${match[1]}`, query: "scheme=S1&unitstate=interior&furnished=true" } : null;
            })()
        : project === "athlon"
          ? (() => {
              const match = /^athlon-(.+?)-(?:th|v)-(.+)$/i.exec(unit);
              return match ? { projectPath: "athlon", code: `${match[1]}-${match[2]}` } : null;
            })()
          : project === "fahidbeachresidences"
            ? prefixed(/^fahidbeachresidences-(.+)$/i, "fahidbeachresidences")
            : project === "fahidbeachterraces"
              ? prefixed(/^fahidbeachterraces-(.+)$/i, "fahidbeachterraces")
              : project === "fountainviewresidences"
                ? prefixed(/^fountainviewresidences-(.+)$/i, "fountainviewresidences")
                : project === "onesaadiyat"
                  ? prefixed(/^onesaadiyat-(.+)$/i, "onesaadiyat")
                  : project === "the-canopies"
                    ? prefixed(/^thecanopies-(.+)$/i, "thecanopies")
                    : project === "thearthouse"
                      ? prefixed(/^thearthouse-(.+)$/i, "thearthouse")
                      : project === "thebeachhouse"
                        ? prefixed(/^thebeachhouse-(.+)$/i, "thebeachhouse")
                        : project === "verdes"
                          ? prefixed(/^verdes-(.+)$/i, "verdes")
                          : project === "wilds"
                            ? (() => {
                                const match = /^thewilds-(.+)-v-(.+)$/i.exec(unit);
                                return match ? { projectPath: "wilds", code: `${match[1]}-${match[2]}`, cityPath: "dubai" } : null;
                              })()
      : ["rise-by-athlon-1", "rise-by-athlon-2", "rise-by-athlon-3", "rise-by-athlon-4"].includes(project)
        ? prefixed(/^risebyathlon-(.+)$/i, "risebyathlon")
          : project === "the-sustainable-city-yas-island"
          ? (() => {
              const match = /^sc-yn7-th-(\d+)$/i.exec(unit);
              return match ? { projectPath: "sc", code: `YN7-${match[1]}-01` } : null;
            })()
          : project === "yas-riva-reserve"
            ? (() => {
                const match = /^yasrivareserve-(il|wf)-v-(\d{3})-01$/i.exec(unit);
                return match ? { projectPath: "yasrivareserve", code: `${match[1].toUpperCase()}-${match[2]}-01` } : null;
              })()
          : project === "sama-yas"
            ? prefixed(/^samayas-(.+)$/i, "samayas")
          : project === "yas-links-luxury-living"
            ? prefixed(/^yaslinksluxury-(.+)$/i, "yaslinksluxury")
            : project === "yas-park-place"
              ? prefixed(/^yasparkplace-(.+)$/i, "yasparkplace")
              : project === "faya-al-saadiyat"
                ? prefixed(/^(fayaalsaadiyat-.+)$/i, "fayaalsaadiyat")
      : project === "faya-al-saadiyat-ii"
                    ? (() => {
                        const match = /^fayaalsaadiyatii-(.+?)-v-(.+)$/i.exec(unit);
                        return match ? { projectPath: "fayaalsaadiyatii", code: `${match[1]}-${match[2]}` } : null;
                      })()
                    : project === "talay-at-marsa-al-saadiyat"
                      ? (() => {
                          // Verified from the official Talay unit page: the card's
                          // canonical code retains MarsaAlSaadiyat but omits Talay-V.
                          const match = /^talay-marsaalsaadiyat-v-(\d{3}-01)$/i.exec(unit);
                          return match ? { projectPath: "talay", code: `MarsaAlSaadiyat-${match[1]}` } : null;
                        })()
                      : project === "talay-beach-villas"
                        ? (() => {
                            const match = /^talaybeach-marsaalsaadiyat-v-(\d{3}-01)$/i.exec(unit);
                            return match ? { projectPath: "talaybeach", code: `MarsaAlSaadiyat-${match[1]}` } : null;
                          })()
                        : project === "louvreresidences"
                          ? prefixed(/^grove-(r\d+-\d+-\d+)$/i, "louvreresidences")
                          : project === "grove"
                            ? prefixed(/^grove-(.+)$/i, "grove")
                            : project === "manaratresidences3"
                              ? prefixed(/^manaratiii-(b\d+-\d+-\d+)$/i, "manarat")
                              : project === "haven"
                                ? (() => {
                                    const match = /^haven-(.+?)-(?:v|th)-(\d+)[_-](\d+)$/i.exec(unit);
                                    return match ? { projectPath: "haven", code: `${match[1]}-${match[2]}-${match[3]}`, cityPath: "dubai" } : null;
                                  })()
                    : project === "mamsha-gardens"
                      ? prefixed(/^mamshagarden-(.+)$/i, "mamshagarden")
                    : project === "mamsha-palm"
                      ? prefixed(/^mamshapalm-(.+)$/i, "mamshapalm")
                      : project === "the-row-saadiyat"
                        ? prefixed(/^therowsaadiyat-(.+)$/i, "therowsaadiyat")
                          : project === "the-source-terraces"
                            ? prefixed(/^thesourceterraces-(r\d+-\d+-\d+)$/i, "thesourceterraces")
                            : null;
  if (!result) return null;
  path = result.projectPath;
  code = result.code;
  const city = "cityPath" in result ? result.cityPath : "abudhabi";
  const query = "query" in result ? result.query : CURRENT_UNIT_QUERY;
  return `https://world.aldar.com/uae/${city}/${path}/property/${encodeURIComponent(code)}/0?${query}`;
}

function isLegacyExactAldarUnitUrl(rawUrl: string, unitName: string) {
  try {
    const url = new URL(rawUrl);
    const pathParts = url.pathname.split("/").filter(Boolean);
    const propertyCode = decodeURIComponent(pathParts.at(-1) ?? "");
    return url.protocol === "https:" && url.hostname === ALDAR_HOST && pathParts.at(-2) === "property" && propertyCode.toLowerCase() === unitName.toLowerCase();
  } catch {
    return false;
  }
}

function isCurrentVerifiedAldarUnitUrl(rawUrl: string, unitName: string, projectSlug?: string | null) {
  const current = currentAldarUnitUrl(projectSlug, unitName);
  if (!current) return false;
  try {
    const raw = new URL(rawUrl);
    const expected = new URL(current);
    if (raw.protocol !== expected.protocol || raw.hostname !== expected.hostname || raw.pathname !== expected.pathname) return false;
    const canonicalEntries = (url: URL) => Array.from(url.searchParams.entries())
      .sort(([keyA, valueA], [keyB, valueB]) => keyA.localeCompare(keyB) || valueA.localeCompare(valueB));
    return JSON.stringify(canonicalEntries(raw)) === JSON.stringify(canonicalEntries(expected));
  } catch {
    return false;
  }
}

/** Returns a checked World of Aldar project explorer when exact unit routing is unavailable. */
export function getOfficialAldarProjectFallbackUrl(
  projectSlug: string | null | undefined,
  rawUrl?: string | null,
) {
  // Preserve a published nested Arden phase; unpublished phases use the parent
  // explorer because their nested route is known to return 404.
  if ((projectSlug ?? "").trim().toLowerCase() === "the-grounds") {
    let phase: string | null = null;
    if (rawUrl) {
      try {
        const match = new URL(rawUrl).pathname.match(/\/thegrounds\/(arden1|arden2|arden3b)$/i);
        phase = match?.[1]?.toLowerCase() ?? null;
      } catch {
        // Fall through to the stable parent route.
      }
    }
    if (phase === "arden1" || phase === "arden2") return GROUNDS_PHASE_ROUTES[phase];
    if (!rawUrl) return ARDEN1_ROUTE;
    return GROUNDS_PARENT_ROUTE;
  }
  if (rawUrl) {
    try {
      const url = new URL(rawUrl);
      const parts = url.pathname.split("/").filter(Boolean);
      if (
        url.protocol === "https:" &&
        url.hostname === ALDAR_HOST &&
        parts[0] === "uae" &&
        (parts[1] === "abudhabi" || parts[1] === "dubai") &&
        parts[2]
      ) {
        return `https://${ALDAR_HOST}/uae/${parts[1]}/${parts[2]}`;
      }
    } catch {
      // Fall through to the strictly controlled project map.
    }
  }
  const fallback = OFFICIAL_PROJECT_FALLBACKS[(projectSlug ?? "").trim().toLowerCase()];
  return fallback ? `https://${ALDAR_HOST}/uae/${fallback.city}/${fallback.project}` : null;
}

/**
 * Accept only the captured World of Aldar property URL whose terminal property
 * code is exactly the supplied unit name, or a documented current project
 * format whose project/unit code pair was independently verified.
 */
export function getExactOfficialAldarUnitUrl(
  rawUrl: string | null | undefined,
  unitName: string | null | undefined,
  projectSlug?: string | null,
) {
  if (!unitName) return null;
  if ((projectSlug || "").trim().toLowerCase() === "sei-saadiyat") {
    const stored = verifiedSeiSourceLocator(unitName);
    if (!stored || !rawUrl) return null;
    try {
      return new URL(rawUrl).toString() === stored ? stored : null;
    } catch {
      return null;
    }
  }
  if ((projectSlug || "").trim().toLowerCase() === "the-grounds") {
    const identity = groundsIdentity(unitName);
    if (!identity) return null;
    const project = getOtherDataset().projects.find(p => p.slug === "the-grounds");
    const stored = project?.buildings.flatMap(b => b.units).find(u => u.unit_name === unitName) as GroundsUnitMetadata | undefined;
    // Explicitly unpublished phases (currently Arden 3B) must never expose a
    // fabricated nested or exact-unit URL; the handler will use the parent.
    if (stored?.source_phase_page_published === false) return null;
    return groundsStoredExactLink(unitName, rawUrl);
  }
  const current = currentAldarUnitUrl(projectSlug, unitName);
  if ((projectSlug || "").trim().toLowerCase() === "the-grounds" && !current) return null;
  if (current) {
    if (!rawUrl || isCurrentVerifiedAldarUnitUrl(rawUrl, unitName, projectSlug) || isLegacyExactAldarUnitUrl(rawUrl, unitName)) {
      return current;
    }
    return null;
  }
  if (!rawUrl || !isLegacyExactAldarUnitUrl(rawUrl, unitName)) return null;
  return new URL(rawUrl).toString();
}

export function isGeneratedCurrentAldarUnitUrl(
  target: string | null | undefined,
  unitName: string | null | undefined,
  projectSlug?: string | null,
) {
  return Boolean(target && unitName && target === currentAldarUnitUrl(projectSlug, unitName));
}

function unavailableHtml(title: string, detail: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>body{margin:0;background:#fbfaf7;color:#1d2823;font-family:Arial,sans-serif}.wrap{max-width:620px;margin:10vh auto;padding:32px}.eyebrow{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#98703d}h1{font-family:Georgia,serif;font-size:34px;font-weight:400;line-height:1.15;margin:12px 0}p{color:#58615c;line-height:1.6}a{display:inline-block;margin-top:12px;color:#896225;text-decoration:underline}</style></head><body><main class="wrap"><div class="eyebrow">Saadiyat Resale Hub · Aldar source</div><h1>${title}</h1><p>${detail}</p><a href="javascript:window.close()">Close this tab</a></main></body></html>`;
}

/**
 * Validates an exact source-backed unit URL, then checks it before redirecting.
 * A withdrawn World of Aldar page stays a documented source record but no
 * longer sends a client directly to Aldar's generic 404 screen.
 */
export async function aldarOfficialLinkHandler(req: Request, res: Response) {
  const rawUrl = typeof req.query.url === "string" ? req.query.url : null;
  const unitName = typeof req.query.unit === "string" ? req.query.unit : null;
  const projectSlug = typeof req.query.project === "string" ? req.query.project : null;
  const target = getExactOfficialAldarUnitUrl(rawUrl, unitName, projectSlug);
  if (!target) {
    const fallback = getOfficialAldarProjectFallbackUrl(projectSlug, rawUrl);
    if (fallback) return res.redirect(302, fallback);
    return res.status(404).type("html").send(unavailableHtml(
      "Official unit link unavailable",
      "This unit does not currently have a verified official Aldar URL format that matches its recorded project and unit code. No replacement link has been guessed.",
    ));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: { accept: "text/html,application/xhtml+xml" },
    });
    await response.body?.cancel().catch(() => undefined);
    if (response.status >= 200 && response.status < 400) {
      return res.redirect(302, target);
    }
    const withdrawn = response.status === 404 || response.status === 410;
    const fallback = withdrawn ? getOfficialAldarProjectFallbackUrl(projectSlug, rawUrl) : null;
    if (fallback) return res.redirect(302, fallback);
    return res.status(withdrawn ? 410 : 502).type("html").send(unavailableHtml(
      withdrawn ? "Aldar no longer publishes this unit page" : "Official Aldar page could not be verified",
      withdrawn
        ? "The exact official unit URL stored with this record now responds as unavailable at Aldar. The internal Saadiyat card remains available; no alternative unit URL has been substituted."
        : "The exact official unit URL could not be verified right now. Please try again later; no replacement URL has been guessed.",
    ));
  } catch {
    return res.status(502).type("html").send(unavailableHtml(
      "Official Aldar page could not be verified",
      "The exact official unit URL could not be verified right now. Please try again later; no replacement URL has been guessed.",
    ));
  } finally {
    clearTimeout(timeout);
  }
}
