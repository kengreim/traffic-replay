import type { FlightPlan, PilotData, TrafficData } from "../types/vatsim-capture";
import { matchesRouteFilters, type RouteFilter } from "./filters";

/** Everywhere an aircraft was seen during the event. The arrays are parallel. */
export interface Track {
  key: string;
  /** Index of the frame each position is from, ascending */
  frames: number[];
  path: [number, number][];
  /**
   * An aircraft's flight plan can be absent at first contact or change over
   * time, so it is kept per position.
   */
  flightPlans: (FlightPlan | undefined)[];
}

export interface Trail {
  key: string;
  path: [number, number][];
}

export function buildTracks(trafficData: TrafficData, timestamps: string[]): Track[] {
  const tracks = new Map<string, Track>();
  timestamps.forEach((timestamp, frame) => {
    for (const feature of trafficData[timestamp]?.features ?? []) {
      const data = feature.properties?.data as PilotData | undefined;
      if (!data?.callsign) continue;
      const key = `${data.cid}-${data.callsign}`;
      let track = tracks.get(key);
      if (!track) {
        track = { key, frames: [], path: [], flightPlans: [] };
        tracks.set(key, track);
      }
      track.frames.push(frame);
      track.path.push([data.longitude, data.latitude]);
      track.flightPlans.push(data.flight_plan);
    }
  });
  return [...tracks.values()];
}

/** Number of positions up to and including `frame`. */
function countUntil(frames: number[], frame: number): number {
  let low = 0;
  let high = frames.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (frames[mid] <= frame) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * Trails up to `frame`, for aircraft in that frame that match the route filters.
 * With `showDisconnected`, also for any that matched at some point before it.
 * Ground speed is deliberately not considered.
 */
export function getTrails(
  tracks: Track[],
  frame: number,
  routeFilters: RouteFilter[],
  showDisconnected: boolean,
): Trail[] {
  const trails: Trail[] = [];
  for (const { key, frames, path, flightPlans } of tracks) {
    const count = countUntil(frames, frame);
    if (count < 2) continue;
    const visible = showDisconnected
      ? flightPlans.some((fp, i) => i < count && matchesRouteFilters(routeFilters, fp))
      : frames[count - 1] === frame && matchesRouteFilters(routeFilters, flightPlans[count - 1]);
    if (visible) trails.push({ key, path: path.slice(0, count) });
  }
  return trails;
}
