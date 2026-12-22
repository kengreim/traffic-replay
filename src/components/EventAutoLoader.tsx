import { useEffect } from "react";
import { useParams } from "@tanstack/react-router";
import { FlyToInterpolator } from "@deck.gl/core";
import { useStore } from "../store";
import type { EventCapture, OptimizedEventCapture, TrafficData } from "../types/vatsim-capture";
import { isOptimizedFormat } from "../types/vatsim-capture";
import { normalizeOptimizedFormat } from "../utils/captures";
import { findEventBySlug, findEventByUrl } from "../utils/events";
import { DEFAULT_ZOOM } from "../consts";

export function EventAutoLoader() {
  const { slug } = useParams({ from: "/$slug" });
  const eventsMetadata = useStore((s) => s.eventsMetadata);
  const setCurrentEventUrl = useStore((s) => s.setCurrentEventUrl);
  const setEventLoading = useStore((s) => s.setEventLoading);
  const setTrafficData = useStore((s) => s.setTrafficData);
  const setTimestamps = useStore((s) => s.setTimestamps);
  const setSliderIndex = useStore((s) => s.setSliderIndex);
  const stopPlayback = useStore((s) => s.stopPlayback);
  const clearRouteFilters = useStore((s) => s.clearRouteFilters);
  const setViewport = useStore((s) => s.setViewport);

  useEffect(() => {
    if (!slug || eventsMetadata.length === 0) return;

    const matched = findEventBySlug(eventsMetadata, slug);
    if (!matched) return;

    const previousUrl = useStore.getState().currentEventUrl;
    const isSameEvent =
      previousUrl !== "" && findEventByUrl(eventsMetadata, previousUrl) === matched.entry;

    const fetchEvent = async () => {
      setEventLoading(true);
      try {
        const response = await fetch(matched.url);
        if (response.ok) {
          const event = (await response.json()) as EventCapture | OptimizedEventCapture;
          setCurrentEventUrl(matched.url);

          // Handle both legacy and optimized formats
          let captures: TrafficData;
          if (isOptimizedFormat(event)) {
            captures = normalizeOptimizedFormat(event);
          } else {
            captures = event.captures;
          }

          setTrafficData(captures);
          const ts = Object.keys(captures).sort();
          setTimestamps(ts);
          setSliderIndex(0);
          stopPlayback();
          // Switching parts keeps the current view and route filters
          if (!isSameEvent) {
            clearRouteFilters();
            setViewport({
              longitude: event.viewport_center.x,
              latitude: event.viewport_center.y,
              pitch: 0,
              bearing: 0,
              zoom: DEFAULT_ZOOM,
              transitionInterpolator: new FlyToInterpolator({ speed: 2 }),
              transitionDuration: "auto",
            });
          }
        }
      } catch (error) {
        console.error("Failed to fetch event data:", error);
      } finally {
        setEventLoading(false);
      }
    };

    fetchEvent();
  }, [
    slug,
    eventsMetadata,
    clearRouteFilters,
    setCurrentEventUrl,
    setEventLoading,
    setSliderIndex,
    setTimestamps,
    setTrafficData,
    setViewport,
    stopPlayback,
  ]);

  return null;
}
