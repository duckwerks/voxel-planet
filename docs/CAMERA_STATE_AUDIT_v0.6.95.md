# Kepler Reach v0.6.95 — Camera State Read/Write Audit

**Branch:** `modularization/v0.6.95`  
**Audit type:** Static reference inventory and first observation-boundary increment  
**Gameplay algorithms changed:** No

## Camera state inventory

Camera state is currently declared in `src/core/physics.js`, with camera scratch vectors in `src/movement/flight-state.js`. Writers and readers are distributed across initialization, mobile controls, equipment/keyboard controls, surface/actor movement, Kinetic Field/flight, HUD, and the agent API.

| State | Declaration | Writers / transitions | Readers / consumers | Notes |
|---|---|---|---|---|
| `cameraMode` | `core/physics.js` | `toggleCameraMode()` in `ui/equipment-and-keyboard.js`; initialization; surface/vehicle/ship lifecycle transitions in `movement/surface-and-actors.js`; `returnHome()` in `movement/flight-state.js` | UI chrome and first-person HUD; surface/buggy/flight camera branches; agent state observation | Shared mode across walking, vehicle, and spacecraft camera contexts; lifecycle code also resets it |
| `cameraYaw` | `core/physics.js` | Pointer-look in `runtime/initialize.js`; recenter in `ui/equipment-and-keyboard.js`; look-pad accumulation in `surface-and-actors.js` and `kinetic-field-and-flight.js` | Surface/buggy camera placement and orientation; on-foot and station camera placement | Not a single independent orbit controller; movement modes apply different bases |
| `cameraPitch` | `core/physics.js` | Pointer-look in `runtime/initialize.js`; recenter; surface/station look-pad accumulation | Surface/buggy and on-foot/station camera placement | Distinct pitch bounds are applied by the relevant movement path |
| `flightCameraYaw` | `core/physics.js` | Pointer-look in `runtime/initialize.js`; recenter | Kinetic Field flight camera orbit | Separate from player/ship heading |
| `flightCameraPitch` | `core/physics.js` | Pointer-look in `runtime/initialize.js`; recenter | Kinetic Field flight camera placement | Separate from astronaut pitch/heading |
| `playerCameraTarget` | `core/physics.js` | Initialized with player vectors in `surface-and-actors.js`; recomputed by movement/camera paths in `kinetic-field-and-flight.js` | On-foot/station camera interpolation and look-at target | A mutable Three.js vector shared by movement paths |
| `lookInputX/Y` | `core/physics.js` | Look-pad pointer handlers in `ui/mobile-controls.js`; cleared by recenter and pointer release | Surface/actor and Kinetic Field/station camera update loops | Transient input deltas; not camera pose |
| `cameraOffset`, `desiredCamera`, `lookTarget` | `movement/flight-state.js` | Initialized in `runtime/initialize.js`; updated by spacecraft chase-camera path | Spacecraft camera positioning and look-at | Scratch vectors, not persistent user camera preferences |
| `cameraButton`, `lookPad` | `core/physics.js` | Created and wired by `ui/mobile-controls.js` | UI layout, visibility, lifecycle transitions, camera mode synchronization | DOM references, not camera model state |

## Ownership and coupling findings

1. **The camera is mode-dependent.** Surface walking, station interiors, Kinetic Field flight, buggy driving, and spacecraft flight each interpret the shared camera values differently. A single camera controller cannot be extracted by moving these variables alone.
2. **Mode transitions are distributed.** Boarding, disembarking, landing, entering/exiting vehicles, and returning home all set camera mode or button state as part of larger lifecycle operations. These are not merely camera UI actions.
3. **Input and pose are mixed.** `lookInputX/Y` and touch flight inputs are input channels; yaw/pitch are accumulated pose controls; `playerCameraTarget` and the scratch vectors are transform data. They should not be given one undifferentiated owner.
4. **Camera collision is a separate algorithmic concern.** `resolveCameraSafe()` lives in `movement/camera-and-ship-collision.js` and shares its fragment with ship terrain contact. It should remain unchanged until the collision adapter has a separate dependency audit.
5. **UI reads and writes state directly.** This is expected during the incremental migration. Do not pretend the camera is encapsulated while movement and UI paths still directly mutate the legacy variables.

## CameraService increment

A narrow read-only `CameraService` facade now lives in `src/core/physics.js`, after all of its camera-state declarations. It exposes:
- `mode`;
- `snapshot()`, returning primitive copies of camera mode, surface yaw/pitch, and flight yaw/pitch.

The agent/character observation API now reads camera mode through `CameraService.mode` instead of reaching directly into `cameraMode`. The facade owns no state, exposes no mutable Three.js objects, and does not change camera behavior.

The facade is deliberately read-only. Camera commands such as recentering and mode toggling remain in their existing owners because they are coupled to input reset, avatar visibility, UI labels, and movement lifecycle transitions.

## Next safe boundary

Before changing camera writers, map the lifecycle commands and their side effects:

- `recenterCamera()`: camera angles, look deltas, and touch-flight input reset;
- `toggleCameraMode()`: camera mode, avatar visibility, UI label, and HUD visibility;
- surface/vehicle transitions: camera mode plus avatar/vehicle visibility and control chrome;
- ship transitions: camera mode plus ship/landing state and camera target.

Only after those command contracts are explicit should a camera command facade be considered. Do not move the variables or rewrite the update loops yet.

## Validation status

Static source references were inspected across the relevant fragments. The `CameraService` facade was placed after its backing declarations and before later consumers in the concatenated program. The agent API consumer was migrated. This does not establish runtime correctness. A full concatenated build/syntax check and CyTube camera smoke test remain outstanding.
