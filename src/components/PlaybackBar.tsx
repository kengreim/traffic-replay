import { useShallow } from "zustand/react/shallow";
import { Pause, Play, StepBack, StepForward } from "lucide-react";
import { Slider } from "radix-ui";
import { useNavigate } from "@tanstack/react-router";
import { isAtEnd, useStore } from "../store";
import { useEffect, useMemo, useRef } from "react";
import { findEventByUrl, formatPartWindow, getSlugFromEventUrl } from "../utils/events";

const iconButtonClass = "cursor-pointer hover:scale-105";

export function PlaybackBar() {
  const {
    trafficData,
    timestamps,
    sliderIndex,
    setSliderIndex,
    isPlaying,
    togglePlayback,
    playbackSpeed,
    setPlaybackSpeed,
    stepSlider,
    advancePlayback,
    stopPlayback,
    eventsMetadata,
    currentEventUrl,
  } = useStore(
    useShallow((s) => ({
      trafficData: s.trafficData,
      timestamps: s.timestamps,
      sliderIndex: s.sliderIndex,
      setSliderIndex: s.setSliderIndex,
      isPlaying: s.isPlaying,
      togglePlayback: s.togglePlayback,
      playbackSpeed: s.playbackSpeed,
      setPlaybackSpeed: s.setPlaybackSpeed,
      stepSlider: s.stepSlider,
      advancePlayback: s.advancePlayback,
      stopPlayback: s.stopPlayback,
      eventsMetadata: s.eventsMetadata,
      currentEventUrl: s.currentEventUrl,
    })),
  );
  const navigate = useNavigate();

  const parts = useMemo(
    () => findEventByUrl(eventsMetadata, currentEventUrl)?.parts ?? [],
    [eventsMetadata, currentEventUrl],
  );

  const pointerDownSuspendedPlay = useRef(false);

  const step = (direction: 1 | -1) => {
    stopPlayback();
    stepSlider(direction);
  };

  const resumeAfterDrag = () => {
    if (!pointerDownSuspendedPlay.current) return;
    pointerDownSuspendedPlay.current = false;
    // Dragging to the end shouldn't start over
    if (!isAtEnd(useStore.getState())) togglePlayback();
  };

  const timestampString = useMemo(() => {
    if (timestamps !== undefined && sliderIndex !== undefined && timestamps.length > 0) {
      const s = timestamps[sliderIndex];
      return `${s.substring(8, 10)}:${s.substring(10, 12)}:${s.substring(12, 14)}`;
    } else {
      return "";
    }
  }, [timestamps, sliderIndex]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(advancePlayback, 1000 / playbackSpeed);
    return () => window.clearInterval(interval);
  }, [isPlaying, playbackSpeed, advancePlayback]);

  return (
    <div className="absolute bottom-5 z-20 w-full p-5">
      {Object.keys(trafficData).length > 0 && (
        <div className="flex items-end rounded bg-neutral-50/90 px-5 py-2 shadow">
          <div className="flex flex-col items-center">
            <div className="flex">
              <button
                type="button"
                className={iconButtonClass}
                aria-label="Step back"
                onClick={() => step(-1)}
              >
                <StepBack />
              </button>
              <button
                type="button"
                className={iconButtonClass}
                aria-label={isPlaying ? "Pause" : "Play"}
                onClick={togglePlayback}
              >
                {isPlaying ? <Pause /> : <Play />}
              </button>
              <button
                type="button"
                className={iconButtonClass}
                aria-label="Step forward"
                onClick={() => step(1)}
              >
                <StepForward />
              </button>
            </div>
            <div className="mt-2">
              <select
                id="playback-speed"
                value={playbackSpeed}
                aria-label="Playback speed"
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                className="rounded border border-gray-300 px-2 py-1 text-sm"
              >
                <option value={1}>1x</option>
                <option value={2}>2x</option>
                <option value={4}>4x</option>
                <option value={8}>8x</option>
                <option value={16}>16x</option>
              </select>
            </div>
            {parts.length > 1 && (
              <div className="mt-2">
                <select
                  id="event-part"
                  aria-label="Event part"
                  value={currentEventUrl}
                  onChange={(e) =>
                    navigate({
                      to: "/$slug",
                      params: { slug: getSlugFromEventUrl(e.target.value) },
                    })
                  }
                  className="rounded border border-gray-300 px-2 py-1 text-sm"
                >
                  {parts.map((part, i) => (
                    <option key={part.url} value={part.url}>
                      Part {i + 1} of {parts.length} · {formatPartWindow(part)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="mb-5 ml-6 grow">
            <form className="px-4">
              <Slider.Root
                className="relative flex h-5 w-full touch-none items-center pt-7 select-none"
                defaultValue={[0]}
                min={0}
                max={timestamps.length - 1}
                step={1}
                value={[sliderIndex]}
                onValueChange={(v) => setSliderIndex(v[0])}
                onPointerDown={() => {
                  if (isPlaying) {
                    togglePlayback();
                    pointerDownSuspendedPlay.current = true;
                  }
                }}
                onPointerUp={resumeAfterDrag}
                onPointerCancel={resumeAfterDrag}
              >
                <Slider.Track className="relative h-[3px] grow rounded-full bg-neutral-300">
                  <Slider.Range className="absolute h-full rounded-full bg-slate-700" />
                </Slider.Track>
                <Slider.Thumb
                  className="block size-5 rounded-[10px] bg-white shadow-[0_2px_10px] shadow-black transition-colors hover:bg-sky-600 focus:bg-sky-600 focus:shadow-[0_0_0_5px] focus:shadow-black focus:outline-none"
                  aria-label="Playback time"
                  aria-valuetext={timestampString}
                >
                  <div className="relative -top-8 -left-6 font-mono">{timestampString}</div>
                </Slider.Thumb>
              </Slider.Root>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
