# Frontend Review: Findings and Reference

Reviewed 2026-12-22 against commit `34bb5ce`. Line numbers refer to that commit.

**Status (2026-12-22):** everything is done except these:

- **B1, backend part:** planned in [`backend/CALLSIGN_PLAN.md`](backend/CALLSIGN_PLAN.md)
- **P1:** needs profiling in a browser before choosing an approach
- **C4:** test data kept for now

The findings below describe the code as it was when reviewed.

**How this was checked:** by reading the code, running a clean install, `tsc -b` and `vite build` (all pass), and measuring real captures in Node. The app was not run in a browser, so UI behavior is inferred from the code.

## Summary

Effort: S = a few lines, M = one focused change, L = needs design.

| ID | Finding | Priority | Effort | Status |
| --- | --- | --- | --- | --- |
| [B1](#b1-wrong-callsigns-after-a-pilot-reconnects) | Wrong callsigns after a pilot reconnects | High | S | Frontend done, backend planned |
| [B2](#b2-switching-events-quickly-can-show-the-wrong-one) | Switching events quickly can show the wrong one | High | S | Done |
| [B3](#b3-load-failures-are-silent) | Load failures are silent | High | M | Done |
| [B4](#b4-clearing-the-ring-radius-produces-nan) | Clearing the ring radius produces `NaN` | High | S | Done |
| [B5](#b5-aircraft-without-a-flight-plan-are-never-shown) | Aircraft without a flight plan are never shown | High | S | Done |
| [U1](#u1-checkbox-text-is-not-clickable) | Checkbox text is not clickable | High | S | Done |
| [U2](#u2-controls-cannot-be-used-from-the-keyboard) | Controls cannot be used from the keyboard | High | M | Done |
| [U3](#u3-time-slider-is-announced-as-volume) | Time slider is announced as "Volume" | High | S | Done |
| [U4](#u4-play-does-nothing-at-the-end) | Play does nothing at the end | Low | S | Done |
| [P1](#p1-large-captures-block-the-main-thread) | Large captures block the main thread | Medium | L | To do |
| [P2](#p2-playback-timer-is-recreated-every-tick) | Playback timer is recreated every tick | Medium | S | Done |
| [P3](#p3-components-subscribe-to-the-whole-store) | Components subscribe to the whole store | Medium | S | Done |
| [P4](#p4-trails-are-built-by-mutating-refs-inside-usememo) | Trails are built by mutating refs inside `useMemo` | Medium | M | Done |
| [C1](#c1-dependencies-that-look-unused) | Dependencies that look unused | Low | S | Done |
| [C2](#c2-formatter-configuration) | Formatter configuration | Low | S | Done |
| [C3](#c3-no-frontend-linting-or-tests) | No frontend linting or tests | Medium | M | Done |
| [C4](#c4-large-test-data-in-git) | Large test data in git | Low | S | Kept for now |

## Bugs

### B1. Wrong callsigns after a pilot reconnects

**Where:** `backend/src/lib.rs:348`, `src/components/EventAutoLoader.tsx:36`

The optimized capture format stores static data once per CID, using `entry(...).or_insert_with(...)`. The first callsign seen is therefore used for that pilot throughout the event, even if they reconnect under another one.

**Measured** in `2026-12-18-home-for-the-holidays-fno.json`, by comparing the stored callsign with the one in each position's flight plan key:

- 112 of 817 pilots have at least one wrong position
- 36,212 of 315,461 positions that have a flight plan are wrong (11.5%)

History trails are keyed by `cid-callsign` (`App.tsx:145`), so separate flights by the same pilot are also joined into one trail.

Legacy captures store the callsign on every position and are not affected.

**Fix**

- **Frontend (done):** `src/utils/captures.ts` reads the callsign from the `fp` key (`{callsign}_{cid}_{revision}`) and applies it to the whole connection, identified by CID and logon time. This also corrects captures already published. In the capture above, no position with a flight plan is wrong any more, and 958 positions without one were corrected too.
- **Backend (planned):** connections that never file a flight plan can still show the pilot's first callsign, at most 0.6% of positions in that capture. See [`backend/CALLSIGN_PLAN.md`](backend/CALLSIGN_PLAN.md).

### B2. Switching events quickly can show the wrong one

**Where:** `EventAutoLoader.tsx:75-128`

The effect starts a download but has no cleanup. If event A is still loading when the user picks event B, A can finish last and replace B's data while the URL says B. Whichever request finishes first also hides the loading overlay for both.

In development, `StrictMode` runs the effect twice, so each capture is requested twice.

**Fix:** create an `AbortController` in the effect, pass its signal to `fetch`, and abort in the cleanup. Check `signal.aborted` after parsing and in `finally`, so a cancelled request neither writes data nor clears the new request's loading state. Do not log aborts as errors.

### B3. Load failures are silent

**Where:** `EventAutoLoader.tsx:79`, `EventAutoLoader.tsx:89`, `EventAutoLoader.tsx:120`, `App.tsx:45-59`

These cases show the user nothing:

- the slug matches no event
- the capture returns an HTTP error (not logged either)
- the capture request or JSON parsing throws (console only)
- the event list fails to load (HTTP errors are not logged)

After a failed switch, the previous event's traffic stays on the map under the new URL.

**Fix:** add an error value to the store and show it where the loading overlay appears, with a retry button. Show a "not found" message for unknown slugs, but only once the event list has loaded. A failed switch also clears the old traffic (decided 2026-12-22).

### B4. Clearing the ring radius produces `NaN`

**Where:** `Sidebar.tsx:188`, used at `App.tsx:275`

`parseFloat("")` is `NaN`, which goes into the store, back into the controlled input, and into the deck.gl radius. The `min` and `max` attributes also do not stop out-of-range values being typed.

**Fix:** keep the raw text in local state and update the store only with a finite number within 0-50.

### B5. Aircraft without a flight plan are never shown

**Where:** `App.tsx:76`

`filteredData` drops every position without a flight plan, even when no route filter is set. That was 2.5% and 2.7% of positions in the two captures measured. Trails treat the same aircraft as visible when there are no filters (`App.tsx:186`), so a trail can appear with no aircraft.

**Fix (decided 2026-12-22; hiding them was not intentional):** show them when there are no route filters, and hide them when there are.

Use one shared route-matching function for aircraft and trails; the logic is currently duplicated. Trails deliberately ignore the ground speed filter, according to the comment at `App.tsx:199`.

## Usability and accessibility

### U1. Checkbox text is not clickable

**Where:** `ui-core/Checkbox.tsx:24`

The `<label>` has no `htmlFor` and does not wrap the checkbox, so clicking the text does nothing and the checkbox has no accessible name.

**Fix:** link them with `useId()`. The `<form>` around each checkbox can probably go too. The Departure and Arrival inputs in `Sidebar.tsx:248` and `Sidebar.tsx:259` have the same unlinked labels.

### U2. Controls cannot be used from the keyboard

**Where:** `PlaybackBar.tsx:82-104`, `EventDrawer.tsx:114-126`, `EventDrawer.tsx:135`

Play, pause and step are icons with click handlers. Sort headers and event rows are clickable `<th>` and `<tr>` elements. None can take keyboard focus.

**Fix**

- Wrap playback icons in `<button type="button">` with an `aria-label`.
- Put a button inside each sort header and set `aria-sort`.
- Make the event name a router `Link`, which also allows opening it in a new tab.
- Add labels to the icon-only buttons that close the drawer, add a route filter and remove one.

### U3. Time slider is announced as "Volume"

**Where:** `PlaybackBar.tsx:177`

**Fix:** use `aria-label="Playback time"` and set `aria-valuetext` to the displayed time.

### U4. Play does nothing at the end

**Where:** `PlaybackBar.tsx:31-37`

At the last frame, play switches on and then off again one tick later.

**Fix:** if playback starts at the last frame, go back to index 0 first.

## Performance

### P1. Large captures block the main thread

**Where:** `EventAutoLoader.tsx:90-96`

| Capture | Format | Decompressed | Transfer | Frames | Positions | Parse | Convert |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2025-05-30 Rivers & Ranges FNO | Legacy | 186.9 MB | 15.6 MB | 937 | 286,688 | 758 ms | n/a |
| 2026-12-18 Home for the Holidays FNO | Optimized | 116.5 MB | 10.6 MB | 1,000 | 324,158 | 570 ms | 111 ms |

These are single runs in Node on the development machine. Convert was timed with an equivalent script, not the app's own function. Browser times will differ and slower devices will take longer.

**Options**

1. **Web Worker:** moves parsing off the main thread. Copying the resulting object graph back also takes main-thread time, so measure before committing.
2. **Compact format:** columnar data in typed arrays, which can be transferred without copying and suits deck.gl. The biggest gain, but it changes the collator and needs support for existing captures.
3. **Load frames in chunks:** building on event parts. More complex when seeking.

Profile in a browser first. If the pause is acceptable, this can wait.

### P2. Playback timer is recreated every tick

**Where:** `PlaybackBar.tsx:31-74`

`incrementTimeSlider` depends on `sliderIndex`, so each tick clears the interval and starts another. Render time is added to every tick, which matters most at 16x, where a tick is 62.5 ms.

**Fix:** read the index with `useStore.getState()` inside the timer, so the effect depends only on `isPlaying` and `playbackSpeed`. The effect already restarts on speed changes, so the `setTimeout` toggle at `PlaybackBar.tsx:112-115` can be removed.

### P3. Components subscribe to the whole store

**Where:** `App.tsx:36`, `PlaybackBar.tsx:20`, `Sidebar.tsx:47`, `EventDrawer.tsx:46`

`useStore()` without a selector re-renders the component on every store change. During playback, the sidebar and drawer re-render each tick; typing in a route filter re-renders the map component.

The effect on the map is limited, because deck.gl skips layers whose data has not changed.

**Fix:** use individual selectors, as `EventAutoLoader` already does, or `useShallow` for groups. The route filter inputs are used only by the sidebar and could be local state.

### P4. Trails are built by mutating refs inside `useMemo`

**Where:** `App.tsx:113-228`

- React expects `useMemo` to be pure. This one relies on running once per change, in order.
- The forward loop starts at `prevIndex + 1` with `prevIndex` initially 0, so frame 0 is never added to a trail.
- Each tick passes a new array to `PathLayer`, so deck.gl reprocesses every visible trail, and the cost grows as trails lengthen.

**Fix:** move the logic to a plain, tested module. The simplest version indexes each aircraft's full path when the event loads, then slices it to the current time. deck.gl's `TripsLayer` is worth evaluating as an alternative, though it requires adding `@deck.gl/geo-layers`.

## Cleanup

### C1. Dependencies that look unused

`@radix-ui/react-slider`, `@types/react-map-gl` and `globals` are not referenced outside `package.json` and the lockfile. The slider comes from `radix-ui`, and `react-map-gl` 8 ships its own types. Run a type-check and build after removing them.

### C2. Formatter configuration

- `biome.json` exists, but Biome is not installed or used by any script. Prettier stays (decided 2026-12-22), so remove `biome.json`.
- `.prettierrc` points `tailwindStylesheet` at `./source/styles.css`; the file is `./src/styles.css`.
- `prettier --check src` reports four files: `App.tsx`, `artccs.json`, `EventDrawer.tsx` and `types/vatsim-capture.ts`. Format them in a separate commit.
- `.prettierignore` lists `src/consolidated3.json`, which now lives in `src/test-data/`.

### C3. No frontend linting or tests

`eslint-plugin-react-hooks` would flag effects with missing dependencies, such as `App.tsx:59` and `EventAutoLoader.tsx:128`. Vitest fits the existing Vite setup. Useful first tests:

- normalizing captures, including a pilot who changes callsign (B1)
- route and ground speed filtering, including no flight plan (B5)
- trails going forward, backward and jumping, including frame 0 (P4)
- event and slug lookup, including events with parts

### C4. Large test data in git

**Decided 2026-12-22:** keep it for now.

`src/test-data` holds about 73 MiB in two files, and nothing in the repo imports them. Deleting them shrinks the checkout but not the history. Rewriting history would affect every clone and is probably not worth it. Small fixtures would serve tests better.

## Decisions

Made 2026-12-22:

| Finding | Decision |
| --- | --- |
| B1 | Fix the frontend now; plan the backend change separately |
| B3 | A failed event switch clears the old traffic and shows an error with a retry button |
| B5 | Show aircraft without a flight plan when there are no route filters |
| C2 | Keep Prettier, remove Biome |
| C4 | Keep the test data for now |

## Remaining work

1. **B1 (backend):** small, and only helps events collated afterwards
2. **P1:** profile loading a large event in a browser, then decide

## Appendix: moving to Solid 2.0

Considered and set aside. The app uses React 19, so this would be a port of about 1,400 lines, not an upgrade. Package status on npm as of 2026-12-22:

| Package | Status |
| --- | --- |
| `solid-js` | 2.0.6, stable |
| `@kobalte/core` (possible Radix replacement) | 2.1.1, supports Solid 2 |
| `@tanstack/solid-router` | Solid 2 support is a release candidate (2.0.0-rc.12) |
| `vite-plugin-solid` | Stable release targets Solid 1; 3.0 is a prerelease |
| `solid-map-gl` | Excludes Solid 2 |

None of the findings above require changing framework.
