import { describe, expect, it } from "vitest";
import type { FlightPlan, OptimizedEventCapture, PilotData } from "../types/vatsim-capture";
import { normalizeOptimizedFormat } from "./captures";

const flightPlan = (departure: string, arrival: string) => ({ departure, arrival }) as FlightPlan;

const position = (logon_time: string, fp?: string, cid = 1) => ({
  type: "Feature" as const,
  geometry: { type: "Point" as const, coordinates: [-122, 37] },
  properties: { data: { cid, logon_time, fp, latitude: 37, longitude: -122 } },
});

function normalize(positions: ReturnType<typeof position>[], callsign = "AAL765"): PilotData[] {
  const capture = {
    pilots: { "1": { name: "A Pilot", callsign } },
    flightPlans: { AAL765_1_1: flightPlan("KSFO", "KLAX"), GTI765_1_1: flightPlan("KLAX", "KJFK") },
    frames: Object.fromEntries(
      positions.map((p, i) => [String(i), { type: "FeatureCollection", features: [p] }]),
    ),
  } as unknown as OptimizedEventCapture;
  return Object.values(normalizeOptimizedFormat(capture)).map(
    (fc) => fc.features[0].properties?.data as PilotData,
  );
}

describe("normalizeOptimizedFormat", () => {
  it("expands pilots and flight plans", () => {
    const [data] = normalize([position("t1", "AAL765_1_1")]);
    expect(data).toMatchObject({
      name: "A Pilot",
      callsign: "AAL765",
      flight_plan: { departure: "KSFO", arrival: "KLAX" },
    });
  });

  it("uses the new callsign after a reconnect, including before a flight plan is filed", () => {
    const data = normalize([
      position("t1", "AAL765_1_1"),
      position("t2"),
      position("t2", "GTI765_1_1"),
    ]);
    expect(data.map((d) => d.callsign)).toEqual(["AAL765", "GTI765", "GTI765"]);
    expect(data[1].flight_plan).toBeUndefined();
  });

  it("falls back to the pilot's callsign when a connection never files", () => {
    expect(normalize([position("t1")])[0].callsign).toBe("AAL765");
  });

  it("keeps underscores in callsigns", () => {
    expect(normalize([position("t1", "MY_CALL_1_2")])[0].callsign).toBe("MY_CALL");
  });
});
