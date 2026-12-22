import type { FlightPlan } from "../types/vatsim-capture";

export interface RouteFilter {
  arrival: string;
  departure: string;
}

/** Without filters everything matches; otherwise a matching flight plan is needed. */
export function matchesRouteFilters(
  filters: RouteFilter[],
  flightPlan: Pick<FlightPlan, "departure" | "arrival"> | undefined,
): boolean {
  if (filters.length === 0) return true;
  if (!flightPlan) return false;
  return filters.some(
    (filter) =>
      (filter.arrival === "*" || filter.arrival === flightPlan.arrival) &&
      (filter.departure === "*" || filter.departure === flightPlan.departure),
  );
}
