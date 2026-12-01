# Kepler Reach v0.6.95 — Player / Movement State Ownership Audit

**Branch:** `modularization/v0.6.95`  
**Baseline:** `KEPLER-REACH_v0.6.95.js`  
**Audit type:** Preliminary static declaration and consumer-boundary inventory  
**Gameplay code modified:** No in this audit

## Purpose

Identify where player, camera, flight, ship, landing, vehicle, and support state currently lives before introducing another service or moving any mutable state. This is an ownership map, not a refactoring proposal to relocate every variable immediately.

## Executive finding

Player/movement state is split across three broad owners:

1. `src/runtime/state-and-ranch.js` contains scene/object references and a subset of movement-mode and vehicle state.
2. `src/core/physics.js` contains the shared support/collision implementation **and** a large block of player, camera, input, landing, and ship-control state.
3. Movement fragments consume and mutate both groups, while also owning some local camera scratch state and camera/ship collision state.

The current dependency graph is therefore not a clean "movement owns movement" structure. State ownership and behavior ownership are interleaved. The next safe step is to document readers and writers around one small state group, not move these declarations wholesale.

## Declaration inventory

| State group | Current declaration location | Representative bindings | Main consumers / writers observed | Candidate long-term owner |
|---|---|---|---|---|
| Scene/rendering | `src/runtime/state-and-ranch.js` | `THREE`, `scene`, `camera`, `renderer` | initialization, all world builders, movement/camera and UI | Runtime / rendering |
| Player object and vehicle references | `src/runtime/state-and-ranch.js` | `playerAvatar`, `ship`, `havenBuggy`, `maritimeBoat`, `maritimeJetski` | initialization, surface/actor movement, Kinetic Field/flight, agent API, UI | Actor / vehicle runtime, with narrow references exposed to movement |
| Planet and landing references | `src/runtime/state-and-ranch.js` | `planetWorld`, `moonWorld`, landing markers, `landingMarker`, `landingTarget` | world generation, landing, navigation/HUD, movement and ship collision | World/location services; landing state owned by travel/vehicle controller |
| Player movement mode | `src/runtime/state-and-ranch.js` | `playerInSpaceFlight`, `playerFlightVelocity`, `buggyMode`, `onFoot` (the latter in `core/physics.js`) | control-mode resolver, surface movement, flight, vehicle transitions, agent API and UI | Actor locomotion / control mode |
| Surface support and player orientation | `src/core/physics.js` | `playerGrounded`, `playerSupportFrame`, `playerVerticalSpeed`, `playerAirHeight`, `playerHeading`, `playerFlightForward`, `playerUp`, `playerRight`, `playerMove` | `surface-and-actors.js`, `kinetic-field-and-flight.js`, camera and actor systems | Actor locomotion state; support-frame implementation remains in shared physics |
| Camera state | `src/core/physics.js` and `src/movement/flight-state.js` | `playerCameraTarget`, `cameraYaw`, `cameraPitch`, `cameraMode`, `flightCameraYaw`, `flightCameraPitch`, `cameraOffset`, `desiredCamera`, `lookTarget` | surface/buggy/flight camera updates, UI controls, camera collision, public API | Camera controller |
| Human input scratch | `src/core/physics.js` | `keys`, `lookInputX/Y`, `touchFlightYaw/Pitch/Thrust/Strafe` | keyboard/mobile UI writers, `ControlService`, movement and flight readers | Input adapter / ControlService |
| Ship motion and parking | `src/core/physics.js` | `velocity`, `shipParked`, `parkedShipPosition`, `parkedShipQuaternion` | spacecraft update, flight update, brake/park controls, public API | Spacecraft controller |
| Landing lifecycle | `src/core/physics.js` | `landingState`, `landingNormal`, `landingQuaternion`, `landingDestination` | flight/landing update, boarding/disembarking, UI and action registry | Landing / spacecraft controller |
| Camera collision cache | `src/movement/camera-and-ship-collision.js` | `cameraBlockerCache`, `cameraRaycaster` | shared camera-safe positioning and camera collision | Camera collision adapter |
| Ship terrain contact | `src/movement/camera-and-ship-collision.js` | `shipTerrainContact`, `SHIP_MIN_ALTITUDE` | ship terrain resolver, agent observation and diagnostics | Spacecraft collision adapter |
| Local flight/camera scratch | `src/movement/flight-state.js` | `forward`, `shipChaseHeading`, `planetCenter` | return-home and flight/camera routines | Flight/camera controller |
| Vehicle state | `src/runtime/state-and-ranch.js` | `buggySpeed/Heading`, `maritimeDriving/Type/Heading`, `maritimeOnBoat` | vehicle movement, boarding and UI interaction | Vehicle controllers |

## Important cross-boundary observations

### Physics file is not just physics

`src/core/physics.js` contains shared collision/support algorithms near its beginning, then declares station, player, camera, input, landing, ship parking, lifecycle, velocity and key state. This makes it both a foundational physics implementation and a de facto state container for unrelated runtime systems.

**Do not split or relocate it yet.** First distinguish collision/support-owned state from actor locomotion, camera, input and spacecraft state.

### Movement files are behavior clusters, not independent modules yet

- `surface-and-actors.js` owns surface sampling/support adapters, avatar creation and movement, vehicle transitions, and fauna movement.
- `kinetic-field-and-flight.js` combines Kinetic Field movement, landing, on-foot movement, camera placement and spacecraft flight update paths.
- `flight-state.js` contains scratch values but also `returnHome()`, which mutates player mode, ship transform, camera, landing, vehicle and UI state.
- `camera-and-ship-collision.js` contains camera blocker caching and ship terrain contact in the same fragment.

These files share player transforms, orientation vectors, camera mode, landing state, vehicle mode and physics support. Their update order is part of the current runtime contract.

### ControlService is intentionally narrow

The new `ControlService` owns no state and does not replace keyboard/touch input adapters. It exposes agent intent commands and copied snapshots. Human input still enters through the existing `keys` and touch scratch channels, and the movement loop still performs the same arbitration. This is deliberate until the UI input writers and frame-loop readers have been fully mapped.

## Refactoring constraints

- Keep all walking, Kinetic Field, spacecraft, vehicle, camera and collision algorithms unchanged.
- Do not move `playerAvatar`, orientation vectors, `velocity`, landing state or camera state while existing consumers still read/write them directly.
- Do not create a second player transform, vehicle state, camera state or movement mode.
- Do not make a broad `PlayerService` that simply republishes every mutable variable.
- Preserve the single shared support/collision implementation.
- Treat `returnHome()` and boarding/disembarking as lifecycle commands crossing several domains; do not split them casually.
- Preserve the current ordered-fragment build and single-file CyTube artifact.

## Next bounded investigation

The camera cluster now has its own read/write matrix in [CAMERA_STATE_AUDIT_v0.6.95.md](CAMERA_STATE_AUDIT_v0.6.95.md), and a read-only `CameraService` observation seam has been added. Do not move camera state or change camera writers yet.

Next, map the lifecycle command contracts around recentering, camera-mode toggling, surface/vehicle transitions, and ship transitions. After those side effects are explicit, continue with a detailed read/write matrix for player locomotion state (`onFoot`, `playerInSpaceFlight`, `playerGrounded`, `playerSupportFrame`, `playerHeading`, `playerUp`, and `playerFlightForward`) and spacecraft/landing state (`velocity`, `shipParked`, `landingState`, `landingDestination`, and `shipTerrainContact`). For each, record every reader, writer, lifecycle transition, and frame-loop ordering dependency before proposing a facade.

## Validation status

This audit is based on static source inspection. It does not establish runtime correctness. The ControlService facade and consumer migration have been committed on the modularization branch, but a full concatenated build/syntax check and CyTube runtime/gameplay test remain outstanding.
