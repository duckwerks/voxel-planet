# Kepler Reach v0.6.95 — Modularization Architecture Map

**Status:** Initial extraction complete; service boundaries introduced incrementally; character ownership, habitat ecology, planetary ecology, and fauna ecology domains isolated; runtime validation outstanding  
**Baseline:** `KEPLER-REACH_v0.6.95.js`  
**Baseline commit:** `146ab8756fd7fe26b6097e516e95b8b0aa365a57`  
**Baseline blob:** `e0115a20922e1d0c4093906abcf78920742bf2bd`  
**Source size:** 787,698 bytes in GitHub; 12,895 lines  
**Working branch:** `modularization/v0.6.95`

## Objective

Organize the existing game into maintainable source modules while preserving its current behavior and retaining one complete browser-ready JavaScript file for CyTube/jsDelivr.

This is a structural migration, not a gameplay phase. No feature redesign, physics changes, balance changes, UI changes, or world-content changes are part of the extraction.

## Findings from the first inspection

1. The entire application is currently enclosed in one IIFE: `(() => { "use strict"; ... })();`.
2. Most functions and mutable state are declared in that shared lexical scope. Subsystems call one another directly and often read/write shared variables.
3. The file is already organized into recognizable sections, but section headings do not necessarily represent independent modules.
4. The existing modular model system (GLB model registration/loading and attachment sockets) is a gameplay asset feature, not the source-code modularization architecture.
5. The One World registry, spatial queries, physics adapters, and action/agent APIs are cross-cutting foundations. They must not be duplicated or given competing sources of truth.
6. The source file is the production artifact. It must remain usable as one script without requiring CyTube to load a collection of files.

## Recommended migration strategy

### Stage A — behavior-preserving source extraction

First split the existing IIFE body into ordered source files that are concatenated by a deterministic build script into the same single IIFE.

These first-generation source files are **ordered source fragments**, not independently executing ES modules. They deliberately share the same lexical scope after concatenation. This is the safest way to establish real file boundaries without prematurely rewriting every dependency.

The build must:
- preserve the IIFE and strict mode;
- preserve source statement order;
- preserve all existing identifiers and direct cross-system calls;
- emit one self-contained browser script;
- require no runtime module loader, network imports, or additional CyTube script tags;
- be deterministic and reproducible.

### Stage B — explicit subsystem interfaces

After extraction is stable, reduce accidental coupling gradually. Introduce explicit interfaces for genuinely shared services, beginning with the One World registry and physical interaction services. Move consumers onto those interfaces only when behavior can be verified.

Do not force every subsystem into a separate namespace merely for appearance. The goal is understandable boundaries and controlled dependencies, not abstraction for its own sake.

### Stage C — optional true ES modules

Only consider native ES modules or import/export-based source after the dependency graph is understood and the build/test pipeline is proven. The shipped CyTube artifact remains a single bundle either way.

## Proposed source layout

```text
src/
  runtime/
    bootstrap.js
    state.js
    lifecycle.js
  core/
    random.js
    world-registry.js
    world-spatial.js
    gravity-boundaries.js
    physics-collision.js
    support-frames.js
  world/
    geometry.js
    terrain.js
    hydrology.js
    climate-regions.js
    settlements.js
    vegetation.js
    ecology-resources.js
    planetary-ecology.js
    habitats.js
  locations/
    haven.js
    polar-destinations.js
    solar-commons.js
    last-stop.js
    orbital-stations.js
    luna.js
    asteroid-belt.js
    starfield.js
    sun.js
  actors/
    character.js
    explorer-models.js
    animation.js
    fauna.js
    character-claims.js
  movement/
    surface-movement.js
    kinetic-field.js
    vehicles.js
    flight.js
    camera.js
  interaction/
    equipment.js
    ray-gun.js
    actions.js
    controllables.js
    agent-controls.js
    agent-api.js
  ui/
    root.js
    mobile-controls.js
    control-chrome.js
    status.js
    panels.js
    navigation-hud.js
  integrations/
    model-workshop.js
  entry/
    initialize.js
build/
  build.mjs
dist/
  KEPLER-REACH_vX.js
```

This is a target grouping, not a claim that every listed file can be extracted independently today. Some closely related areas may be combined or divided differently after the dependency audit.

## Source map from v0.6.95

Line numbers refer to the untouched baseline file.

| Source range | Existing responsibility | Proposed destination |
|---|---|---|
| 1–270 | IIFE wrapper, release history, environment checks | runtime/bootstrap |
| 271–773 | Seeded random, One World entities, spatial queries, gravity, boundaries, astronomy | core |
| 774–1603 | Application state, mineable voxel props, Ranch market/cultivation state and actions | runtime/state; world/ecology |
| 1604–2064 | Solid collision index, capsule movement, support-frame capture/carry, shared actor step | core/physics-collision and core/support-frames |
| 2065–2590 | Root container, shared action strip, contextual controls, Ranch/shop panels | ui |
| 2591–2650 | Status and error display | ui/status |
| 2651–3089 | Mobile movement/look pads, equipment buttons, touch controls, ship input helpers | ui/mobile-controls |
| 3090–3537 | Unified control chrome, equipment HUD, ray gun, camera-mode controls | ui/control-chrome and interaction/equipment |
| 3538–3605 | Keyboard controls | ui/keyboard-controls |
| 3606–3847 | Three.js loader and modular GLB model registry/socket attachment | actors/explorer-models |
| 3848–3933 | Geometry helpers and surface settlements | world/geometry and world/settlements |
| 3934–5125 | Planet/moon terrain, named features, regions, hydrology, water, climate, terrain sampling and landing site | world/terrain, hydrology, climate-regions |
| 5126–6060 | Ecology resource nodes and Haven settlement generation | world/ecology-resources and locations/haven |
| 6061–6454 | Polar destinations, performers, Solar Commons life, habitat placement/clearance | locations and world/habitats |
| 6455–6701 | Biome-driven vegetation and planet assembly | world/vegetation |
| 6702–6945 | Maritime infrastructure, ship construction and vehicle behavior | locations/haven and movement/vehicles |
| 6946–7123 | Local GLB model workshop | integrations/model-workshop |
| 7124–7503 | Orbital station, Solar habitat, Last Stop diner and dock | locations/orbital-stations and locations/last-stop |
| 7504–7886 | Starfield, asteroid belt/mining, Luna and central star | locations |
| 7887–7936 | Flight-related shared scratch state and return-home control | movement/flight |
| 7937–9325 | Surface sampling/support, character movement/models, ship/buggy, ambient fauna and fauna physics observations | movement, actors |
| 9326–9794 | Kinetic Field flight, on-foot update, landing and flight-camera update | movement |
| 9795–10174 | Haven navigation and HUD updates | ui/navigation-hud |
| 10175–10485 | Main initialization and scene assembly | entry/initialize |
| 10486–10628 | Camera collision/safety and ship terrain contact | movement/camera and movement/vehicles |
| 10629–11173 | Shared input schema, agent control, pluggable controllables, action registry and settlement actions | interaction |
| 11174–11846 | Character roster/claims, agent observations and command API, habitat and planetary ecology simulation | actors/character-claims, interaction/agent-api, world/ecology |
| 11847–end | Public API publication, lifecycle/disposal and final startup call | runtime/lifecycle and entry |

The ranges above are an initial map. Several sections contain mixed responsibilities and will need finer-grained boundaries before extraction.

## Architectural invariants

These are non-negotiable during the first extraction:

- **One World remains authoritative.** Do not introduce parallel registries for terrain, structures, objects, actors, gravity, boundaries, or physical supports.
- **One shared physical interaction path remains authoritative.** Characters, fauna, vehicles, and external controllers must continue using the existing shared physics/observation services.
- **One player/action contract remains authoritative.** UI and agent actions must continue to route through the same validated action implementations.
- **Existing movement solvers remain intact.** Do not alter arcade flight response, walking behavior, collision tolerances, camera behavior, or vehicle handling during file extraction.
- **Initialization order remains intact.** World construction, registration, UI creation, API publication, and update-loop startup must retain their required ordering.
- **Public API compatibility remains intact.** Existing `window.KeplerReach` methods, fields, schemas, and lifecycle behavior must be preserved.
- **The production artifact remains one file.** No requirement for users to change their CyTube installation or load additional scripts.
- **v0.6.95 remains immutable.** All migration work happens on the modularization branch and generated outputs use new version identifiers.

## Dependency risks to resolve before extracting

1. Shared mutable state is declared across the whole IIFE; identify which modules read and write each state variable.
2. Function declarations are relied upon across distant source sections. Preserve declaration semantics and avoid changing declarations into order-sensitive expressions.
3. Initialization calls functions defined much later in the file. Preserve the existing complete-scope behavior.
4. Some functions combine scene construction, registry registration, and UI wiring. Do not split them until their lifecycle and dependencies are understood.
5. Terrain, hydrology, ecology, fauna, settlements, and the agent API have substantial cross-dependencies. Treat these as a connected domain, not as unrelated folders.
6. The update loop and disposal path may reference nearly every subsystem. They must be mapped as integration points.

## Validation gates

Each extraction increment must pass:
- deterministic build (same source produces same output);
- JavaScript syntax check;
- no unresolved identifiers or missing source fragments;
- baseline/public API surface comparison;
- checks for preserved initialization and disposal calls;
- structural comparison against v0.6.95;
- browser/CyTube smoke test before accepting the modularized release.

A successful syntax check is not a gameplay test. A successful build is not evidence that camera, physics, controls, world generation, or ecology behave correctly.

## First implementation increment

1. Add the build tool and source-fragment directory.
2. Copy the baseline into fragments without rewriting function bodies.
3. Build a candidate single-file artifact.
4. Compare the candidate against the baseline after normalizing only the intentional generated header/build metadata.
5. Do not publish to `main`, update jsDelivr baseline references, or call the migration complete until the comparison and runtime tests pass.

**Current status:** 35 ordered source fragments are committed. The original 31-fragment extraction was initially verified against its exact v0.6.95 source ranges; the current tree also includes two later, deliberate service extractions. Thin `WorldService`, `ActionService`, and `ControlService` facades delegate to existing authoritative implementations. `CharacterOwnershipService` owns the character roster/claim ledger while actor lifecycle remains in its coordinator. `HabitatEcologyService` owns habitat observation, environment patches, explicit-step simulation, and ecological-state snapshots, delegating entity state to `WorldService` and appearance changes to `EcologyVisualService`. Selected agent/public API consumers have been migrated. A read-only `CameraService` exposes camera observations without moving mutable state. Player/movement and camera ownership inventories are documented in [STATE_OWNERSHIP_AUDIT_v0.6.95.md](STATE_OWNERSHIP_AUDIT_v0.6.95.md) and [CAMERA_STATE_AUDIT_v0.6.95.md](CAMERA_STATE_AUDIT_v0.6.95.md). The later service changes have not yet passed a full concatenated-bundle syntax/build check or CyTube runtime/gameplay test. No gameplay algorithms were intentionally changed.


## Eighth modularization increment — planetary ecology domain boundary

Added `src/actors/planetary-ecology-service.js` and moved the planetary open-world ecology implementation out of `src/runtime/public-api-and-disposal.js`. `PlanetaryEcologyService` now provides regional observation, explicit-step simulation, copied regional snapshots, region count, and the vegetation visual capability used by the acceptance audit. The public ecology API delegates through the service. The ordered manifest now contains 34 fragments, with the new service immediately before the public API.

This boundary is intentionally documented as transitional rather than fully isolated: the service still uses shared-scope terrain/climate/hydrology functions, Three.js, live planet/fauna/resource objects, settlement placement checks, and the existing fauna offspring sequence. Extracting those adapters or moving mutable world ownership would be a separate, higher-risk change. No gameplay formulas, simulation timing, update ordering, or public API names were intentionally changed. Full concatenated build and CyTube runtime validation remain outstanding.


## Ninth modularization increment — fauna ecology boundary

Added `src/actors/fauna-ecology-service.js` after `PlanetaryEcologyService` and before the public API. The service now owns regional animal counts, food coverage, explicit-step feeding/resource consumption, offspring creation, herbivore needs and reproduction, mortality, and predation. `PlanetaryEcologyService` delegates those operations and exposes its regional identity function to keep the same 30-degree region mapping. The offspring sequence counter moved out of `src/core/physics.js` into the fauna population service.

The existing `ambientFauna` array remains the sole live animal registry. Animal creation remains in `haven-settlement.js`; per-frame movement, steering, flock/herd response, feeding approach, collision-resolved locomotion, animation, and physics probes remain in `surface-and-actors.js`. The new service is therefore a bounded slow-timescale ecology owner, not an actor runtime or renderer. Its dependencies on live Three.js objects, terrain, resource records, and the shared world remain explicit and transitional. No gameplay formulas or simulation ordering were intentionally changed. The manifest now contains 35 ordered fragments. Full concatenated build and CyTube runtime validation remain outstanding.
