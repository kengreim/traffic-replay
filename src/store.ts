import { create } from "zustand";
import type { MapViewState } from "@deck.gl/core";
import type { CheckedState } from "./components/ui-core/Checkbox";
import type { EventsMetadata, TrafficData } from "./types/vatsim-capture";
import { DEFAULT_VIEWPORT } from "./consts";

interface ViewportState {
  viewport: MapViewState;
  setViewport: (viewport: MapViewState) => void;
}

interface TrafficState {
  trafficData: TrafficData;
  timestamps: string[];
  sliderIndex: number;
  setTrafficData: (data: TrafficData) => void;
  setTimestamps: (timestamps: string[]) => void;
  clearTraffic: () => void;
  setSliderIndex: (index: number) => void;
  stepSlider: (step: 1 | -1) => void;
}

interface RouteFilterState {
  routeFilters: { arrival: string; departure: string }[];
  newArrivalAirport: string;
  newDepartureAirport: string;
  setNewArrivalAirport: (airport: string) => void;
  setNewDepartureAirport: (airport: string) => void;
  addRouteFilter: (filter: { arrival: string; departure: string }) => void;
  removeRouteFilter: (filter: { arrival: string; departure: string }) => void;
  clearRouteFilters: () => void;
}

interface LabelState {
  callsign: CheckedState;
  speed: CheckedState;
  altitude: CheckedState;
  departure: CheckedState;
  destination: CheckedState;
  setCallsign: (state: CheckedState) => void;
  setSpeed: (state: CheckedState) => void;
  setAltitude: (state: CheckedState) => void;
  setDeparture: (state: CheckedState) => void;
  setDestination: (state: CheckedState) => void;
}

interface PlaybackState {
  isPlaying: boolean;
  playbackSpeed: number;
  togglePlayback: () => void;
  advancePlayback: () => void;
  setPlaybackSpeed: (speed: number) => void;
  stopPlayback: () => void;
}

export interface LoadError {
  message: string;
  canRetry: boolean;
}

interface EventState {
  eventsMetadata: EventsMetadata;
  currentEventUrl: string;
  isEventDrawerOpen: boolean;
  isEventLoading: boolean;
  loadError: LoadError | null;
  // Incremented to load again whatever failed
  loadAttempt: number;
  setEventsMetadata: (metadata: EventsMetadata) => void;
  setCurrentEventUrl: (url: string) => void;
  setEventDrawerOpen: (open: boolean) => void;
  setEventLoading: (loading: boolean) => void;
  setLoadError: (error: LoadError | null) => void;
  retryLoad: () => void;
}

interface FilterState {
  hideSlowAircraft: CheckedState;
  setHideSlowAircraft: (state: CheckedState) => void;
}

interface RingState {
  rings: CheckedState;
  ringsDistance: number;
  setRings: (state: CheckedState) => void;
  setRingsDistance: (distance: number) => void;
}

interface TrailState {
  historyTrails: CheckedState;
  showDisconnected: CheckedState;
  setHistoryTrails: (state: CheckedState) => void;
  setShowDisconnected: (state: CheckedState) => void;
}

type StoreState = ViewportState &
  TrafficState &
  RouteFilterState &
  LabelState &
  PlaybackState &
  EventState &
  FilterState &
  RingState &
  TrailState;

const sameRouteFilter = (
  a: { arrival: string; departure: string },
  b: { arrival: string; departure: string },
) => a.arrival === b.arrival && a.departure === b.departure;

export const isAtEnd = (state: Pick<TrafficState, "sliderIndex" | "timestamps">) =>
  state.sliderIndex >= state.timestamps.length - 1;

export const useStore = create<StoreState>()((set, get) => ({
  // Viewport state
  viewport: DEFAULT_VIEWPORT,
  setViewport: (viewport: MapViewState) => set({ viewport }),

  // Traffic state
  trafficData: {},
  timestamps: [],
  sliderIndex: 0,
  setTrafficData: (trafficData: TrafficData) => set({ trafficData }),
  setTimestamps: (timestamps: string[]) => set({ timestamps }),
  clearTraffic: () => set({ trafficData: {}, timestamps: [], sliderIndex: 0, isPlaying: false }),
  setSliderIndex: (sliderIndex: number) => set({ sliderIndex }),
  stepSlider: (step: 1 | -1) =>
    set((state: StoreState) => ({
      sliderIndex: Math.max(0, Math.min(state.sliderIndex + step, state.timestamps.length - 1)),
    })),

  // Route filter state
  routeFilters: [],
  newArrivalAirport: "",
  newDepartureAirport: "",
  setNewArrivalAirport: (newArrivalAirport: string) => set({ newArrivalAirport }),
  setNewDepartureAirport: (newDepartureAirport: string) => set({ newDepartureAirport }),
  addRouteFilter: (filter: { arrival: string; departure: string }) =>
    set((state: StoreState) => ({
      routeFilters: state.routeFilters.some((r) => sameRouteFilter(r, filter))
        ? state.routeFilters
        : [...state.routeFilters, filter],
      newArrivalAirport: "",
      newDepartureAirport: "",
    })),
  removeRouteFilter: (filter: { arrival: string; departure: string }) =>
    set((state: StoreState) => ({
      routeFilters: state.routeFilters.filter((r) => !sameRouteFilter(r, filter)),
    })),
  clearRouteFilters: () => set({ routeFilters: [] }),

  // Label state
  callsign: true,
  speed: false,
  altitude: false,
  departure: false,
  destination: false,
  setCallsign: (callsign: CheckedState) => set({ callsign }),
  setSpeed: (speed: CheckedState) => set({ speed }),
  setAltitude: (altitude: CheckedState) => set({ altitude }),
  setDeparture: (departure: CheckedState) => set({ departure }),
  setDestination: (destination: CheckedState) => set({ destination }),

  // Playback state
  isPlaying: false,
  playbackSpeed: 1,
  // Playing from the last frame starts over
  togglePlayback: () =>
    set((state: StoreState) => ({
      isPlaying: !state.isPlaying,
      sliderIndex: !state.isPlaying && isAtEnd(state) ? 0 : state.sliderIndex,
    })),
  advancePlayback: () => {
    get().stepSlider(1);
    if (isAtEnd(get())) set({ isPlaying: false });
  },
  stopPlayback: () => set({ isPlaying: false }),
  setPlaybackSpeed: (playbackSpeed: number) => set({ playbackSpeed }),

  // Event state
  eventsMetadata: [],
  currentEventUrl: "",
  isEventDrawerOpen: false,
  isEventLoading: false,
  loadError: null,
  loadAttempt: 0,
  setEventsMetadata: (eventsMetadata: EventsMetadata) => set({ eventsMetadata }),
  setCurrentEventUrl: (currentEventUrl: string) => set({ currentEventUrl }),
  setEventDrawerOpen: (isEventDrawerOpen: boolean) => set({ isEventDrawerOpen }),
  setEventLoading: (isEventLoading: boolean) => set({ isEventLoading }),
  setLoadError: (loadError: LoadError | null) => set({ loadError }),
  retryLoad: () =>
    set((state: StoreState) => ({ loadError: null, loadAttempt: state.loadAttempt + 1 })),

  // Filter state
  hideSlowAircraft: false,
  setHideSlowAircraft: (hideSlowAircraft: CheckedState) => set({ hideSlowAircraft }),

  // Ring state
  rings: false,
  ringsDistance: 3,
  setRings: (rings: CheckedState) => set({ rings }),
  setRingsDistance: (ringsDistance: number) => set({ ringsDistance }),

  // Trail state
  historyTrails: false,
  showDisconnected: false,
  setHistoryTrails: (historyTrails: CheckedState) => set({ historyTrails }),
  setShowDisconnected: (showDisconnected: CheckedState) => set({ showDisconnected }),
}));
