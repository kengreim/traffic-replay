import { describe, expect, it } from "vitest";
import { matchesRouteFilters } from "./filters";

const plan = { departure: "KSFO", arrival: "KLAX" };

describe("matchesRouteFilters", () => {
  it("matches everything without filters, even without a flight plan", () => {
    expect(matchesRouteFilters([], plan)).toBe(true);
    expect(matchesRouteFilters([], undefined)).toBe(true);
  });

  it("needs a flight plan once there is a filter", () => {
    expect(matchesRouteFilters([{ departure: "*", arrival: "*" }], undefined)).toBe(false);
  });

  it("matches airports and wildcards", () => {
    expect(matchesRouteFilters([{ departure: "KSFO", arrival: "KLAX" }], plan)).toBe(true);
    expect(matchesRouteFilters([{ departure: "KSFO", arrival: "*" }], plan)).toBe(true);
    expect(matchesRouteFilters([{ departure: "KLAX", arrival: "KSFO" }], plan)).toBe(false);
  });

  it("matches if any filter does", () => {
    const filters = [
      { departure: "KJFK", arrival: "*" },
      { departure: "*", arrival: "KLAX" },
    ];
    expect(matchesRouteFilters(filters, plan)).toBe(true);
  });
});
