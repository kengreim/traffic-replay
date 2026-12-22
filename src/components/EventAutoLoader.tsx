import { useEffect } from "react";
import { useParams } from "@tanstack/react-router";
import { FlyToInterpolator } from "@deck.gl/core";
import { useStore } from "../store";
import { fetchCapture } from "../utils/captures";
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
  const clearTraffic = useStore((s) => s.clearTraffic);
  const setLoadError = useStore((s) => s.setLoadError);
  const loadAttempt = useStore((s) => s.loadAttempt);

  useEffect(() => {
    if (!slug || eventsMetadata.length === 0) return;

    const matched = findEventBySlug(eventsMetadata, slug);
    if (!matched) {
      clearTraffic();
      setCurrentEventUrl("");
      setLoadError({ message: "This event could not be found.", canRetry: false });
      return () => setLoadError(null);
    }

    const previousUrl = useStore.getState().currentEventUrl;
    const isSameEvent =
      previousUrl !== "" && findEventByUrl(eventsMetadata, previousUrl) === matched.entry;

    // Aborted when another event is picked, so a slow download can't replace it
    const controller = new AbortController();
    const { signal } = controller;

    const loadEvent = async () => {
      setEventLoading(true);
      try {
        const capture = await fetchCapture(matched.url, signal);
        setCurrentEventUrl(matched.url);
        setTrafficData(capture.trafficData);
        setTimestamps(capture.timestamps);
        setSliderIndex(0);
        stopPlayback();
        // Switching parts keeps the current view and route filters
        if (!isSameEvent) {
          clearRouteFilters();
          setViewport({
            longitude: capture.viewportCenter.x,
            latitude: capture.viewportCenter.y,
            pitch: 0,
            bearing: 0,
            zoom: DEFAULT_ZOOM,
            transitionInterpolator: new FlyToInterpolator({ speed: 2 }),
            transitionDuration: "auto",
          });
        }
      } catch (error) {
        if (signal.aborted) return;
        console.error("Failed to fetch event data:", error);
        clearTraffic();
        // Another part of the same event stays current, so that a retry keeps
        // the view and route filters
        setCurrentEventUrl(isSameEvent ? matched.url : "");
        setLoadError({ message: "This event could not be loaded.", canRetry: true });
      } finally {
        if (!signal.aborted) setEventLoading(false);
      }
    };

    loadEvent();

    return () => {
      controller.abort();
      setEventLoading(false);
      setLoadError(null);
    };
  }, [
    slug,
    eventsMetadata,
    loadAttempt,
    clearRouteFilters,
    clearTraffic,
    setCurrentEventUrl,
    setEventLoading,
    setLoadError,
    setSliderIndex,
    setTimestamps,
    setTrafficData,
    setViewport,
    stopPlayback,
  ]);

  return null;
}
