/** Presentation rules for The Grounds source rows.
 *
 * Aldar's current Grounds payload labels every row "Available" even when the
 * operational/NAS status is null. That raw label is evidence, not confirmed
 * availability, so it must not receive the normal green Available treatment.
 */
export type GroundsStatusInput = {
  projectSlug?: string | null;
  status?: string | null;
  source_unit_status?: string | null;
  source_status_is_generic?: boolean | null;
};

export function isGroundsGenericSourceAvailability(unit: GroundsStatusInput): boolean {
  return unit.projectSlug === "the-grounds" && unit.source_status_is_generic === true;
}

export function operationalStatusForPresentation(unit: GroundsStatusInput): string | null {
  if (isGroundsGenericSourceAvailability(unit)) return unit.status ?? null;
  return unit.source_unit_status ?? unit.status ?? null;
}

export function presentationStatusLabel(unit: GroundsStatusInput): string {
  return operationalStatusForPresentation(unit)
    ?? (isGroundsGenericSourceAvailability(unit) ? "Unverified" : "Availability not confirmed");
}

export function isGroundsConfirmedAvailable(unit: GroundsStatusInput): boolean {
  return operationalStatusForPresentation(unit)?.trim().toLowerCase() === "available";
}
