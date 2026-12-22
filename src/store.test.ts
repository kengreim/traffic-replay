import { beforeEach, describe, expect, it } from "vitest";
import { useStore } from "./store";

const state = () => useStore.getState();

describe("playback", () => {
  beforeEach(() => {
    useStore.setState({ timestamps: ["1", "2", "3"], sliderIndex: 0, isPlaying: false });
  });

  it("advances to the last frame and stops there", () => {
    state().togglePlayback();
    state().advancePlayback();
    expect(state()).toMatchObject({ sliderIndex: 1, isPlaying: true });
    state().advancePlayback();
    expect(state()).toMatchObject({ sliderIndex: 2, isPlaying: false });
  });

  it("starts over when played from the end", () => {
    state().setSliderIndex(2);
    state().togglePlayback();
    expect(state()).toMatchObject({ sliderIndex: 0, isPlaying: true });
  });

  it("keeps the position when paused", () => {
    state().togglePlayback();
    state().advancePlayback();
    state().togglePlayback();
    expect(state()).toMatchObject({ sliderIndex: 1, isPlaying: false });
  });

  it("does not step past either end", () => {
    state().stepSlider(-1);
    expect(state().sliderIndex).toBe(0);
    state().setSliderIndex(2);
    state().stepSlider(1);
    expect(state().sliderIndex).toBe(2);
  });
});
