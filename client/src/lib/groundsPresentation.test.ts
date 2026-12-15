import { describe, expect, it } from "vitest";
import {
  isGroundsGenericSourceAvailability,
  operationalStatusForPresentation,
  presentationStatusLabel,
} from "./groundsPresentation";

describe("The Grounds generic source availability presentation", () => {
  it("keeps flagged raw Available neutral and exposes the raw label separately", () => {
    const unit = { projectSlug: "the-grounds", status: null, source_unit_status: "Available", source_status_is_generic: true };
    expect(isGroundsGenericSourceAvailability(unit)).toBe(true);
    expect(operationalStatusForPresentation(unit)).toBeNull();
    expect(presentationStatusLabel(unit)).toBe("Unverified");
  });

  it("preserves a confirmed operational status even when a source label exists", () => {
    const unit = { projectSlug: "the-grounds", status: "Sold", source_unit_status: "Available", source_status_is_generic: true };
    expect(operationalStatusForPresentation(unit)).toBe("Sold");
    expect(presentationStatusLabel(unit)).toBe("Sold");
  });

  it("does not change other projects", () => {
    const unit = { projectSlug: "mayan", status: null, source_unit_status: "Available" };
    expect(isGroundsGenericSourceAvailability(unit)).toBe(false);
    expect(presentationStatusLabel(unit)).toBe("Available");
  });
});
