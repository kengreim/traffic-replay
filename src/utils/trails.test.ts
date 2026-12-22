import { describe, expect, it } from "vitest";
import type { TrafficData } from "../types/vatsim-capture";
import { buildTracks, getTrails } from "./trails";

const plan = { departure: "KSFO", arrival: "KLAX" };

/** Aircraft 1 is always there, 2 leaves after frame 1, 3 files a plan in frame 2. */
const frames = [
  [{ cid: 1, flight_plan: plan }, { cid: 2, flight_plan: plan }, { cid: 3 }],
  [{ cid: 1, flight_plan: plan }, { cid: 2, flight_plan: plan }, { cid: 3 }],
  [
    { cid: 1, flight_plan: plan },
    { cid: 3, flight_plan: plan },
  ],
];
const timestamps = frames.map((_, i) => String(i));
const trafficData = Object.fromEntries(
  frames.map((pilots, i) => [
    String(i),
    {
      type: "FeatureCollection",
      features: pilots.map((p) => ({
        properties: { data: { ...p, callsign: `C${p.cid}`, longitude: i, latitude: p.cid } },
      })),
    },
  ]),
) as unknown as TrafficData;

const tracks = buildTracks(trafficData, timestamps);
const keys = (...args: Parameters<typeof getTrails>) => getTrails(...args).map((t) => t.key);
const toLax = [{ departure: "*", arrival: "KLAX" }];

describe("getTrails", () => {
  it("starts trails at the first frame", () => {
    expect(getTrails(tracks, 0, [], false)).toEqual([]);
    expect(getTrails(tracks, 2, [], false)[0]).toEqual({
      key: "1-C1",
      path: [
        [0, 1],
        [1, 1],
        [2, 1],
      ],
    });
  });

  it("gives the same trails after jumping forward and back", () => {
    const before = getTrails(tracks, 1, [], true);
    getTrails(tracks, 2, [], true);
    expect(getTrails(tracks, 1, [], true)).toEqual(before);
  });

  it("drops disconnected aircraft unless asked for", () => {
    expect(keys(tracks, 2, [], false)).toEqual(["1-C1", "3-C3"]);
    expect(keys(tracks, 2, [], true)).toEqual(["1-C1", "2-C2", "3-C3"]);
  });

  it("applies route filters to the flight plan at the time", () => {
    expect(keys(tracks, 1, toLax, false)).toEqual(["1-C1", "2-C2"]);
    expect(keys(tracks, 1, toLax, true)).toEqual(["1-C1", "2-C2"]);
    expect(keys(tracks, 2, toLax, false)).toEqual(["1-C1", "3-C3"]);
  });
});
