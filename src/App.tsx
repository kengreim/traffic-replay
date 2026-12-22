import { useShallow } from "zustand/react/shallow";
import { useEffect, useMemo } from "react";
import DeckGL from "@deck.gl/react";
import { GeoJsonLayer, IconLayer, PathLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { Map as MapboxMap } from "react-map-gl/mapbox";
import { Outlet } from "@tanstack/react-router";
import artccs from "./artccs.json";
import "mapbox-gl/dist/mapbox-gl.css";
import type { FeatureCollection, Feature, Point } from "geojson";
import type { EventsMetadata, PilotProperties, TrafficData } from "./types/vatsim-capture.ts";
import { matchesRouteFilters } from "./utils/filters.ts";
import { getAircraftIcon } from "./utils/icons.ts";
import { buildTracks, getTrails, type Trail } from "./utils/trails.ts";
import { Sidebar } from "./components/Sidebar.tsx";
import { PlaybackBar } from "./components/PlaybackBar.tsx";
import { EventDrawer } from "./components/EventDrawer.tsx";
import { LoadErrorOverlay } from "./components/LoadErrorOverlay.tsx";
import { EVENTS_METADATA_URL, MAPBOX_ACCESS_TOKEN } from "./consts.ts";
import { useStore } from "./store";

function App() {
  const {
    viewport,
    trafficData,
    timestamps,
    sliderIndex,
    routeFilters,
    setEventsMetadata,
    setLoadError,
    loadAttempt,
    callsign,
    speed,
    altitude,
    departure,
    destination,
    hideSlowAircraft,
    rings,
    ringsDistance,
    isEventLoading,
    historyTrails,
    showDisconnected,
  } = useStore(
    useShallow((s) => ({
      viewport: s.viewport,
      trafficData: s.trafficData,
      timestamps: s.timestamps,
      sliderIndex: s.sliderIndex,
      routeFilters: s.routeFilters,
      setEventsMetadata: s.setEventsMetadata,
      setLoadError: s.setLoadError,
      loadAttempt: s.loadAttempt,
      callsign: s.callsign,
      speed: s.speed,
      altitude: s.altitude,
      departure: s.departure,
      destination: s.destination,
      hideSlowAircraft: s.hideSlowAircraft,
      rings: s.rings,
      ringsDistance: s.ringsDistance,
      isEventLoading: s.isEventLoading,
      historyTrails: s.historyTrails,
      showDisconnected: s.showDisconnected,
    })),
  );

  const showRings = useMemo(() => {
    if (rings === "indeterminate") {
      return false;
    }
    return rings;
  }, [rings]);

  useEffect(() => {
    // A retry may be for an event rather than the list
    if (useStore.getState().eventsMetadata.length > 0) return;

    const controller = new AbortController();
    const { signal } = controller;

    const fetchEventsMetadata = async () => {
      try {
        const response = await fetch(EVENTS_METADATA_URL, { signal });
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${EVENTS_METADATA_URL}`);
        const metadata = (await response.json()) as EventsMetadata;
        setEventsMetadata(metadata);
      } catch (error) {
        if (signal.aborted) return;
        console.error("Failed to fetch events metadata:", error);
        setLoadError({ message: "The list of events could not be loaded.", canRetry: true });
      }
    };

    fetchEventsMetadata();

    return () => controller.abort();
  }, [loadAttempt, setEventsMetadata, setLoadError]);

  const currentData = useMemo(
    () => (trafficData as TrafficData)[timestamps[sliderIndex]],
    [sliderIndex, timestamps, trafficData],
  );

  const filteredData: FeatureCollection = useMemo(() => {
    if (!currentData) return currentData;

    const filteredFeatures = currentData.features.filter((feature) => {
      if (feature.properties?.data?.groundspeed !== undefined) {
        if (hideSlowAircraft && feature.properties.data.groundspeed < 30) {
          return false;
        }
      }

      return matchesRouteFilters(routeFilters, feature.properties?.data?.flight_plan);
    });

    return {
      type: "FeatureCollection",
      features: filteredFeatures,
    };
  }, [currentData, routeFilters, hideSlowAircraft]);

  // Indexed once per event, and only if trails are used
  const showTrails = !!historyTrails;
  const tracks = useMemo(
    () => (showTrails ? buildTracks(trafficData, timestamps) : []),
    [showTrails, trafficData, timestamps],
  );

  const trailPaths = useMemo(
    () => getTrails(tracks, sliderIndex, routeFilters, !!showDisconnected),
    [tracks, sliderIndex, routeFilters, showDisconnected],
  );

  const layers = [
    new PathLayer({
      id: "trail-layer",
      data: trailPaths,
      getPath: (d: Trail) => d.path,
      getColor: [255, 140, 0, 180],
      getWidth: 2,
      widthMinPixels: 1,
      widthMaxPixels: 3,
      billboard: false,
      visible: showTrails,
    }),
    new IconLayer({
      id: "aircraft-layer",
      data: filteredData?.features ?? [],
      pickable: true,
      iconAtlas: "/atlas.png",
      iconMapping: "/iconMapping.json",
      getIcon: (d: Feature<Point, PilotProperties>) => {
        const aircraftType = d.properties.data.flight_plan?.aircraft_short?.toLowerCase();
        return getAircraftIcon(aircraftType).icon;
      },
      getPosition: (d: Feature<Point, PilotProperties>) => [
        d.properties.data.longitude,
        d.properties.data.latitude,
      ],
      getColor: [255, 0, 0],
      billboard: false,
      getAngle: (d: Feature<Point, PilotProperties>) =>
        Math.max(360 - d.properties.data.heading, 0),
      sizeMinPixels: 70,
      sizeMaxPixels: 150,
    }),
    new ScatterplotLayer({
      id: "ring-layer",
      data: filteredData?.features ?? [],
      pickable: false,
      getPosition: (d: Feature<Point, PilotProperties>) => [
        d.properties.data.longitude,
        d.properties.data.latitude,
      ],
      billboard: false,
      stroked: true,
      filled: false,
      getLineColor: [100, 100, 100],
      getRadius: ringsDistance * 1852,
      radiusUnits: "meters",
      lineWidthMinPixels: 1,
      visible: showRings,
      updateTriggers: { getRadius: [ringsDistance] },
    }),
    new TextLayer({
      id: "label-layer",
      data: filteredData?.features ?? [],
      pickable: false,
      getPosition: (d: Feature<Point, PilotProperties>) => [
        d.properties.data.longitude,
        d.properties.data.latitude,
      ],
      getText: (d: Feature<Point, PilotProperties>) => {
        const lines = [];
        if (callsign) {
          lines.push(d.properties.data.callsign);
        }
        if (speed) {
          lines.push(`${d.properties.data.groundspeed}kts`);
        }
        if (altitude) {
          lines.push(`${d.properties.data.altitude}ft`);
        }
        if (departure && d.properties.data.flight_plan) {
          lines.push(d.properties.data.flight_plan.departure);
        }
        if (destination && d.properties.data.flight_plan) {
          lines.push(d.properties.data.flight_plan.arrival);
        }

        return lines.join("\n");
      },
      getSize: 12,
      getColor: [0, 0, 0],
      getAlignmentBaseline: "top",
      getPixelOffset: (d: Feature<Point, PilotProperties>) => {
        const aircraftType = d.properties.data.flight_plan?.aircraft_short?.toLowerCase();
        return [0, Math.round(getAircraftIcon(aircraftType).width)];
      },
      updateTriggers: { getText: [callsign, speed, altitude, destination, departure] },
    }),
    new GeoJsonLayer({
      id: "boundaries-layer",
      data: artccs as unknown as FeatureCollection,
      stroked: true,
      filled: false,
      getLineColor: [0, 0, 0],
      getLineWidth: 5,
      lineWidthMinPixels: 2,
    }),
  ];

  return (
    <div className="flex h-dvh min-w-dvw font-manrope">
      <Sidebar />
      <div style={{ flex: 1, position: "relative" }}>
        <DeckGL initialViewState={viewport} controller={true} layers={layers}>
          <MapboxMap
            mapboxAccessToken={MAPBOX_ACCESS_TOKEN}
            mapStyle="mapbox://styles/mapbox/light-v11"
            projection="mercator"
          />
        </DeckGL>
        <PlaybackBar />
        {isEventLoading && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50">
            <div className="rounded-lg bg-slate-800 px-6 py-4 text-white shadow-lg">
              Loading event...
            </div>
          </div>
        )}
        <LoadErrorOverlay />
        <EventDrawer />
      </div>
      <Outlet />
    </div>
  );
}

export default App;
