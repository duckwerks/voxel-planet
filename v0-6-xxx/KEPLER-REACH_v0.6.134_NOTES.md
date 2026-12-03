# Kepler Reach v0.6.134 — World-Space Movement Telemetry Fix

## Release intent
A diagnostics-only correction for the Winged Space Semi. Vehicle steering, speed, route execution, collision profile, gravity, and controller arbitration are unchanged.

## Root cause
Three.js `Object3D.worldToLocal(vector)` mutates the supplied vector. v0.6.133 passed the resolved world-space position directly into that method and then measured the vector afterward. The measurement therefore compared a parent-local position with a world-space starting position, producing implausible accumulated distances.

## Changes
- Measure requested and resolved displacement while both endpoints are still in world space.
- Convert the resolved world position to parent-local space using a clone, preserving the world-space vector for telemetry.
- Add `requestedCoordinateSpace: "world"` and `resolvedCoordinateSpace: "world"` to the latest resolver record.
- Clarify that `last.requested` and `last.resolved` are world-space vectors.
- Add `KeplerReach.vehicles.wingedSpaceSemi.movementTelemetryAcceptanceCheck()`, which verifies parent transform round-tripping, preservation of the world input vector, and preservation of world-distance measurement.

## Acceptance procedure
1. Load `KEPLER-REACH_v0.6.134.js` in the CyTube test room.
2. Run `KeplerReach.vehicles.wingedSpaceSemi.movementTelemetryAcceptanceCheck()`; require `pass: true`.
3. Run the v0.6.133 route-diagnostics acceptance suite against v0.6.134.
4. Confirm all four controller identities complete their three-waypoint routes, ownership/cancellation/timeout/human-preemption checks remain green, and the final vehicle is idle and operational.
5. Compare `resolvedWorldUnits` with actual world-position displacement. It must no longer contain the approximately 716-unit per-frame coordinate-frame artifact.

## Scope and caveats
This is a source-level fix plus a callable transform regression check. A live CyTube acceptance run is still required to certify route behavior and the corrected cumulative telemetry. No claim of live gameplay acceptance is made by this release commit alone.
