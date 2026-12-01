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

## Completed camera command audit

The camera command inventory is now documented in [CAMERA_COMMAND_CONTRACTS_v0.6.95.md](CAMERA_COMMAND_CONTRACTS_v0.6.95.md). It covers all direct `cameraMode` writes and every `recenterCamera()` / `toggleCameraMode()` call site in the 32-fragment manifest. The result is to keep `CameraService` read-only: the existing commands are already shared across touch UI, keyboard, agent actions and lifecycle code, while mode assignments remain tied to branch-specific transition side effects. A second command facade would currently be an alias rather than a meaningful ownership boundary.

## Haven resource registry consumer migration

`src/world/haven-settlement.js` now uses `WorldService` for its resource-entity operations:

- resource snapshots call `WorldService.getEntity()`;
- harvest removal calls `WorldService.removeEntity()`;
- resource-node creation calls `WorldService.registerEntity()`.

This removes that consumer's direct dependency on the registry's legacy wrapper functions while retaining the same authoritative registry, entity records, transform data, and lifecycle. The local `ecologyResourceNodes` and `ecologyResourceInventory` maps remain owned by the Haven resource/economy subsystem; they are domain state, not duplicate world-entity registries.

No harvest formula, distance check, inventory mutation, regrowth behavior, visual operation, or entity-registration payload was changed. This is a consumer migration only.

## Broader WorldService consumer migration

The registry-consumer audit has now migrated ordinary subsystem reads and writes to the existing facade:

| Consumer | Migrated operations |
|---|---|
| `src/world/haven-settlement.js` | resource lookup, registration and harvest removal |
| `src/world/orbital-stations.js` | habitat, flora, fauna and resident registration |
| `src/world/terrain-and-hydrology.js` | lake and river entity registration |
| `src/movement/surface-and-actors.js` | walkable support-surface registration |
| `src/runtime/state-and-ranch.js` | cultivation-plot registration and state updates |
| `src/core/physics.js` | solid collider and support-surface registration |
| `src/ui/base-and-panels.js` | entity lookup |
| `src/actors/ecology-visual-adapter.js` | entity lookup for visual appearance updates |
| `src/runtime/public-api-and-disposal.js` | internal entity queries, lookup, registration and removal |

These calls now use `WorldService` methods. The facade still delegates to the same registry functions; this migration changes the dependency path, not entity identity, indexing, lifecycle, collision, support, transform, or simulation behavior.

### Deliberately retained direct registry access

The registry implementation in `src/core/world-registry.js` remains the owner and necessarily accesses its own maps and functions directly. The public API in `src/runtime/public-api-and-disposal.js` also retains legacy `KeplerReach.world` aliases and a few low-level diagnostic counters for compatibility and detailed collision statistics. Those are intentional public/diagnostic surfaces, not ordinary subsystem consumers. Do not remove or reshape them as part of this migration.

## Locomotion state write inventory

The following is a static writer inventory across all 32 fragments for the bounded state group `onFoot`, `playerInSpaceFlight`, `playerGrounded`, `playerSupportFrame`, `playerHeading`, `playerUp`, and `playerFlightForward`.

| State | Declaration | Writers / mutation sites | Ownership observation |
|---|---|---|---|
| `onFoot` | `src/core/physics.js:410` | `src/movement/flight-state.js:20`; `src/movement/surface-and-actors.js:777, 796, 816, 853, 910`; `src/agents/character-and-ecology-api.js:37`; `src/runtime/initialize.js:167` | Mode flag is changed by home, disembark, boarding/vehicle transitions, character API and initialization. Not movement-file-owned. |
| `playerInSpaceFlight` | `src/runtime/state-and-ranch.js:818` | `src/movement/surface-and-actors.js:778, 797, 817, 857, 911`; `src/movement/kinetic-field-and-flight.js:108, 169`; `src/vehicles/spacecraft.js` (vehicle/boat transitions); `src/agents/character-and-ecology-api.js:31` | Mode is coordinated with grounding, avatar visibility, vehicle and flight velocity state. |
| `playerGrounded` | `src/core/physics.js:421` | `src/movement/surface-and-actors.js:776, 793, 813, 841, 912`; `src/movement/kinetic-field-and-flight.js:106, 111, 228, 237, 248, 261, 279`; `src/vehicles/spacecraft.js` (boarding/docking); `src/agents/character-and-ecology-api.js:30`; `src/runtime/initialize.js:167` | Shared support/physics state; writers span surface support, flight, landing, vehicle transitions and API lifecycle. |
| `playerSupportFrame` | `src/core/physics.js:423` | `src/movement/surface-and-actors.js:162, 172` | Narrower ownership: support-frame capture/reset lives with surface support handling, though the value is declared in the broad physics state block. |
| `playerHeading` | `src/core/physics.js:426` | `src/core/world-registry.js:490` (gravity-frame rotation); `src/movement/surface-and-actors.js:766-767, 775, 792, 812, 849, 997`; `src/movement/kinetic-field-and-flight.js:104-105`; `src/vehicles/spacecraft.js` (vehicle/station orientation transitions); `src/agents/character-and-ecology-api.js:57, 68`; `src/runtime/initialize.js:166` | Orientation is shared across gravity-frame changes, movement, vehicles and character API. |
| `playerUp` | `src/core/physics.js:428` | `src/core/world-registry.js:490`; `src/movement/surface-and-actors.js:767, 775, 791, 811, 840, 995`; `src/movement/kinetic-field-and-flight.js:28, 67, 76, 86, 99, 197, 254, 259, 281, 305`; `src/vehicles/spacecraft.js` (vehicle/station orientation transitions); `src/agents/character-and-ecology-api.js:52, 64`; `src/runtime/initialize.js:166` | Core gravity-relative orientation vector; mutated by world gravity changes, movement, landing, vehicles and API lifecycle. |
| `playerFlightForward` | `src/core/physics.js:427` | `src/core/world-registry.js:491`; `src/movement/surface-and-actors.js:766, 775, 792, 812, 850, 998`; `src/movement/kinetic-field-and-flight.js:26, 31, 37, 170`; `src/agents/character-and-ecology-api.js:57, 68`; `src/runtime/initialize.js:166` | Flight heading is coupled to gravity-frame changes and both surface/flight orientation initialization. |

### Locomotion boundary decision

Do not introduce a mutable `LocomotionService` yet. The state group is not owned by one behavior cluster: `onFoot` and `playerInSpaceFlight` are lifecycle mode flags; grounded/support state is shared with the authoritative physics/support implementation; orientation vectors are changed by movement and by world-registry gravity-frame updates; vehicles and the character API also initialize them. A facade that only republishes these live mutable values would violate the existing no-broad-PlayerService constraint, while a write-command facade would need to absorb multiple lifecycle transitions and preserve their current ordering.

The safe next seam is narrower: keep the existing `WorldService` as the authority for spatial/support/actor-physics queries, and keep lifecycle orchestration in its existing owners. Before extracting any locomotion commands, audit the frame-loop order and the full boarding/disembarking/landing state transitions. Candidate future work is a read-only locomotion snapshot only if a real consumer needs a stable observation contract; do not add it speculatively.

## Next bounded investigation

The transition and frame-order contracts are now documented in [LOCOMOTION_TRANSITION_CONTRACTS_v0.6.95.md](LOCOMOTION_TRANSITION_CONTRACTS_v0.6.95.md). The audit covers spacecraft boarding/disembarking, Kinetic Field takeoff/landing, walking/jumping/support, gravity-frame carry, maritime vehicles, buggy transitions, and the authoritative animation-loop order. The conclusion remains to avoid a new locomotion facade: state writes are distributed across lifecycle owners and shared world/physics code, and frame ordering is part of the contract.

A first consumer migration is complete: agent world diagnostics now obtain schema/revision/entity-count through the primitive-only `WorldService.summary()` method instead of reading `WORLD_SCHEMA_VERSION`, `worldRevision`, and `worldEntities.size` directly. The facade owns no data and returns a fresh summary object.

The two render-specific registry accesses have now been isolated in `src/actors/ecology-visual-adapter.js`, exposed through the narrow `EcologyVisualService` interface. The adapter owns only the visual side effects and the visual-state observation; it does not own entity identity, simulation state, or lifecycle. The ecology API now calls `EcologyVisualService.apply()` for flora/fauna appearance updates and `EcologyVisualService.getState()` for reported visual state. The latter returns a shallow copy so callers do not receive the mutable `userData` object.

Static source checks confirm that the character/ecology API no longer references `worldEntities` directly, that the old local visual mutator was removed, and that the adapter is ordered before its consumer in the 32-fragment manifest. This is a genuine render-adapter boundary, not a new world registry or duplicate simulation.

Next, inspect other consumer modules for direct reads of registry internals or Three.js object fields that can be migrated to existing snapshot/query interfaces. Avoid broadening `WorldService` with raw-object accessors. Do not move locomotion state or alter movement algorithms.

## Validation status

This audit is based on static source inspection. It does not establish runtime correctness. The ControlService facade and consumer migration have been committed on the modularization branch, but a full concatenated build/syntax check and CyTube runtime/gameplay test remain outstanding.


## Character ownership and actor-lifecycle audit

**Audit scope:** `src/agents/character-and-ecology-api.js`, `src/agents/control-system.js`, `src/runtime/initialize.js`, `src/runtime/public-api-and-disposal.js`, `src/agents/action-registry.js`, and `src/agents/controllables.js`.

### Current ownership map

| Concern | Current owner | Observed behavior / coupling |
|---|---|---|
| Character roster | `character-and-ecology-api.js` | `characterRoster` stores metadata plus `getBody` and `spawn` callbacks. |
| Claims and claimant identity | `character-and-ecology-api.js` | `characterClaims` stores claimant, controller type and claim timestamp. |
| Active local character | `character-and-ecology-api.js` | `localCharacterId` selects the player identity and is read by the control system. |
| AI-held marker | `character-and-ecology-api.js` | `characterHeld` is changed on claim/release and exposed as `aiSuspended`; the inspected fragment defines `characterAIHeld()` but does not call it. |
| Username mapping | `character-and-ecology-api.js` | Explicit bindings plus roster username aliases resolve the local CyTube username during initialization. |
| Controller arbitration | `control-system.js` | `localControllerType()` directly reads `characterClaims` and `localCharacterId`; human-input lockout and its 20-second grace timer remain here. |
| Actor spawn / placement | `character-and-ecology-api.js` | Character callbacks call station/surface placement routines that reset vehicle state, attach the player avatar, set gravity-relative orientation, and complete on-foot entry. |
| NPC visibility | `character-and-ecology-api.js` | Claim hides the registered NPC body; release makes it visible again. |
| Player name tag | `character-and-ecology-api.js` | Creates/disposes a Three.js sprite and texture attached to `playerAvatar`. |
| Public API | `character-and-ecology-api.js` and `public-api-and-disposal.js` | The API exposes list/get-active/claim/release/handoff/reclaim/register/bind/auto-claim and agent commands can claim a character. |
| Automatic claim | `runtime/initialize.js` | Calls `autoClaimCharacter()` after world generation and before the runtime reports fully online. |

### Important findings

1. **The ownership ledger has a direct reverse dependency.** The control system reads `characterClaims` and `localCharacterId` directly to determine the active controller. The recent ControlService timing methods encapsulate the watchdog timer and grace constant, but they do not yet encapsulate this character-ownership lookup.
2. **Claiming is also a player lifecycle transition.** It may release a previous character, update the claim, mark the NPC as held, hide its body, invoke a spawn callback, reposition and reorient the player, reset vehicle/flight state, change camera/on-foot state, create a name tag, and write HUD status.
3. **Release has asymmetric side effects.** It removes the claim and held marker, restores the NPC body's visibility, resets the active character to Explorer, removes the name tag, and optionally writes status. It does not run a general player despawn or restore a saved prior transform.
4. **Handoff is a controller change, not a character switch.** It preserves the active identity, updates the claim timestamp/controller, notes controller activity, clears agent intent when handing to a human, and updates status.
5. **The roster is extensible but callbacks are game-specific.** The built-in Benis, Moon Man and Sancho entries use scene references and player-placement functions. Moving these callbacks into a generic registry module would simply relocate the same shared-scope coupling.
6. **Public compatibility matters.** Agent command accepts a character claim; `KeplerReach.characters` exposes the current operations; initialization performs username auto-claim. These contracts must remain stable during any extraction.

### Boundary decision

A standalone `CharacterService` that merely wraps the existing maps and functions would be cosmetic. A service that also owns spawning, scene visibility, player placement, camera, name-tag rendering and HUD status would be too broad and would absorb unrelated actor/runtime responsibilities.

The viable future seam is a **character-ownership ledger** that owns only roster metadata, claim records, held markers, username bindings and active-character identity. The existing character API should remain the lifecycle coordinator and invoke explicit ledger operations before/after its existing side effects. The control system should query the ledger through a narrow read method rather than reading its maps directly.

Before implementing that seam, preserve these contracts explicitly:
- Claim validation order and exact error payloads (`UNKNOWN_CHARACTER`, `NOT_READY`, `ALREADY_CLAIMED`).
- Forced-claim behavior and release of a previously active non-Explorer character.
- Claim timestamp updates on both claim and handoff.
- Human/agent/script controller values and the existing 20-second input-lock grace behavior.
- NPC visibility, spawn callback order, player transform/orientation, name tag and status effects.
- Username matching normalization and initialization timing.
- The public `KeplerReach.characters` and `agent.command({character})` surfaces.

At the time of this audit, no character-ownership code had been moved. The follow-on implementation has now introduced the ledger boundary described above: roster/claim/held/username state and active identity live in `CharacterOwnershipService`; actor lifecycle effects remain in the current coordinator; and the control system no longer reads the ledger's private maps directly. The spawn/placement routines and name-tag renderer remain deliberately unextracted.

