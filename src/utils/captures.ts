import type { Feature, FeatureCollection, Point } from "geojson";
import type { OptimizedEventCapture, PilotData, TrafficData } from "../types/vatsim-capture";

function connectionKey(data: Record<string, unknown>): string {
  return `${data.cid}|${data.logon_time}`;
}

/** Flight plan keys look like `{callsign}_{cid}_{revision}`. */
function callsignFromFlightPlanKey(fpKey: string, cid: string): string | undefined {
  const end = fpKey.lastIndexOf(`_${cid}_`);
  return end > 0 ? fpKey.slice(0, end) : undefined;
}

/**
 * Callsign of each connection (a CID and its logon time) that filed a flight plan.
 *
 * `pilots` only has the first callsign seen for each CID, which is wrong once a
 * pilot reconnects under another one. A callsign can't change mid-connection, so
 * one flight plan is enough to identify all of a connection's positions.
 */
function findConnectionCallsigns(frames: TrafficData): Map<string, string> {
  const callsigns = new Map<string, string>();
  for (const fc of Object.values(frames)) {
    for (const feature of fc.features) {
      const data = feature.properties?.data as Record<string, unknown> | undefined;
      if (!data?.fp) continue;
      const key = connectionKey(data);
      if (callsigns.has(key)) continue;
      const callsign = callsignFromFlightPlanKey(data.fp as string, String(data.cid));
      if (callsign) callsigns.set(key, callsign);
    }
  }
  return callsigns;
}

/**
 * Normalize optimized format to legacy format for internal use.
 * Expands flight plan references and adds static pilot data to each feature.
 */
export function normalizeOptimizedFormat(data: OptimizedEventCapture): TrafficData {
  const captures: TrafficData = {};
  const connectionCallsigns = findConnectionCallsigns(data.frames);

  for (const [timestamp, fc] of Object.entries(data.frames)) {
    const normalizedFeatures = fc.features.map((feature) => {
      const props = feature.properties as { data: Record<string, unknown> } | null;
      if (!props?.data) return feature;

      const dynamicData = props.data;
      const cid = String(dynamicData.cid);
      const fpKey = dynamicData.fp as string | undefined;

      // Build full PilotData by combining dynamic data with static lookups
      const pilotData: PilotData = {
        cid: dynamicData.cid as number,
        name: data.pilots[cid]?.name ?? "",
        callsign:
          connectionCallsigns.get(connectionKey(dynamicData)) ?? data.pilots[cid]?.callsign ?? "",
        latitude: dynamicData.latitude as number,
        longitude: dynamicData.longitude as number,
        altitude: dynamicData.altitude as number,
        groundspeed: dynamicData.groundspeed as number,
        transponder: dynamicData.transponder as string,
        heading: dynamicData.heading as number,
        flight_plan: fpKey ? data.flightPlans[fpKey] : undefined,
        logon_time: dynamicData.logon_time as string,
        last_updated: dynamicData.last_updated as string,
      };

      return {
        ...feature,
        properties: { data: pilotData },
      } as Feature<Point>;
    });

    captures[timestamp] = {
      type: "FeatureCollection",
      features: normalizedFeatures,
    } as FeatureCollection;
  }

  return captures;
}
