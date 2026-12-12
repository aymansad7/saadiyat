import { describe, expect, it } from "vitest";
import { getPropertyScope, resolvePropertyPermissions } from "../shared/propertyAccess";

// These tests exercise shared classification only; they never load the DB router.
describe("The Grounds property scope", () => {
  it("maps the exact canonical project to Dubai without matching similarly named projects", () => {
    expect(getPropertyScope("the-grounds")).toEqual({ areaKey: "dubai", projectKey: "the-grounds" });
    expect(getPropertyScope("the-grounds-annex")).toEqual({ areaKey: "other", projectKey: "the-grounds-annex" });
    expect(getPropertyScope("grounds")).toEqual({ areaKey: "other", projectKey: "grounds" });
    expect(getPropertyScope("arden1")).toEqual({ areaKey: "other", projectKey: "arden1" });
  });

  it("does not create any implicit non-master permissions", () => {
    const scope = { ...getPropertyScope("the-grounds"), buildingKey: "arden1" };
    expect(resolvePropertyPermissions("master", [], scope).canAccess).toBe(true);
    expect(resolvePropertyPermissions("admin", [], scope).canAccess).toBe(false);
    expect(resolvePropertyPermissions("user", [], scope).canAccess).toBe(false);
    expect(resolvePropertyPermissions(null, [], scope).canAccess).toBe(false);
  });
});
