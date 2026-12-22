import { afterEach, describe, expect, it, vi } from "vitest";
import type { FlightPlan, OptimizedEventCapture, PilotData } from "../types/vatsim-capture";
import { fetchCapture, normalizeOptimizedFormat } from "./captures";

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

  it("uses a callsign stored on the position when a connection never files", () => {
    const reconnected = position("t2");
    Object.assign(reconnected.properties.data, { callsign: "GTI765" });
    const data = normalize([position("t1", "AAL765_1_1"), reconnected]);
    expect(data.map((d) => d.callsign)).toEqual(["AAL765", "GTI765"]);
  });

  it("keeps underscores in callsigns", () => {
    expect(normalize([position("t1", "MY_CALL_1_2")])[0].callsign).toBe("MY_CALL");
  });
});

describe("fetchCapture", () => {
  afterEach(() => vi.unstubAllGlobals());

  const legacy = {
    captures: { "2": { features: [] }, "1": { features: [] } },
    viewport_center: { x: -122, y: 37 },
  };

  it("loads legacy captures with sorted timestamps", async () => {
    vi.stubGlobal("fetch", async () => Response.json(legacy));
    const capture = await fetchCapture("a.json", new AbortController().signal);
    expect(capture.timestamps).toEqual(["1", "2"]);
    expect(capture.viewportCenter).toEqual({ x: -122, y: 37 });
  });

  it("rejects on HTTP errors", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(fetchCapture("a.json", new AbortController().signal)).rejects.toThrow("HTTP 404");
  });

  it("rejects when aborted while the body is being read", async () => {
    const controller = new AbortController();
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => {
        controller.abort();
        return legacy;
      },
    }));
    await expect(fetchCapture("a.json", controller.signal)).rejects.toThrow();
  });
});
