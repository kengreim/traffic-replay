# Callsign Plan: Correct Callsigns After a Reconnect

**Status:** implemented 2026-12-22. It applies to events collated once the backend is deployed. For the earlier frontend part, see B1 in [`FRONTEND_REVIEW.md`](../FRONTEND_REVIEW.md).

## Problem

Captures store each pilot's name and callsign once, in `pilots`, keyed by CID. `pilots_to_optimized_feature_collection` (`src/lib.rs`) fills it with `entry(...).or_insert_with(...)`, so it keeps the first callsign seen. A pilot who disconnects and reconnects under another callsign during the event keeps the first one in the capture.

The frontend now recovers the right callsign from flight plan keys (`{callsign}_{cid}_{revision}`) and applies it to the whole connection, identified by CID and `logon_time`. It cannot do this for a connection that never files a flight plan, because the capture does not contain that callsign anywhere.

## Size of the remaining gap

In `2026-12-18-home-for-the-holidays-fno.json`, out of 324,158 positions:

| Positions | Count |
| --- | --- |
| On a connection that never files a flight plan | 4,832 |
| Of those, from a pilot with more than one connection, so possibly wrong | 1,819 (0.6%) |

The second figure is an upper limit: some of those pilots will have reconnected under the same callsign.

## Change

Write the callsign on a position only when it differs from the one in `pilots`:

```json
{ "cid": 123, "callsign": "GTI765", "logon_time": "..." }
```

1. Add an optional field to `PilotDynamic`:

   ```rust
   /// Set only when it differs from the pilot's `PilotStatic` callsign
   #[serde(default, skip_serializing_if = "Option::is_none")]
   pub callsign: Option<String>,
   ```

2. In `pilots_to_optimized_feature_collection`, keep the entry returned by `or_insert_with` and compare:

   ```rust
   let known = pilots_static.entry(cid_str).or_insert_with(/* unchanged */);
   let callsign = (known.callsign != pilot.callsign).then(|| pilot.callsign.clone());
   ```

3. In the frontend's `normalizeOptimizedFormat` (`src/utils/captures.ts`), prefer that field, then the existing lookup, then `pilots`. Keep the lookup, since captures already published need it.

### Why this approach

- **Compatible both ways:** existing captures still load, and a frontend without step 3 ignores the new field.
- **Small:** in the capture above, roughly 11% of positions would gain a short field, which should compress well.
- **Alternative considered:** keying `pilots` by connection is tidier, but changes the meaning of an existing field and would break older frontends.

## Tests

- One pilot across two frames with the same callsign: neither position has a `callsign` field.
- One pilot reconnecting under a new callsign without a flight plan: later positions have the new callsign, and `pilots` keeps the first.
- Returning to the first callsign: the field is absent again.

## Rollout

Deploy the backend and frontend in either order. Only captures collated afterwards benefit. An older event can be re-collated only while its raw datafeeds exist, which is 7 days by default (`DATAFEED_RETENTION_DAYS`).
