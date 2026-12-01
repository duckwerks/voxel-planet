# Kepler Reach v0.6.95 — Dependency Audit

**Branch:** `modularization/v0.6.95`  
**Baseline:** `KEPLER-REACH_v0.6.95.js`  
**Audit type:** Static source inspection of the extracted fragments  
**Gameplay code modified:** No

## Executive finding

The first extraction created file boundaries, but the application is still one shared-scope program. The strongest coupling is not simply function-to-function calls. It is the combination of:

- mutable application state declared in broad files and read or written by many subsystems;
- direct function calls across UI, world, movement, and agent code;
- initialization and update ordering that relies on all declarations sharing one enclosing IIFE;
- domain behavior split across files that are not yet true subsystem boundaries.

This means the next step should **not** be converting all 30 files to ES modules. First we need a small set of stable runtime services and a measured migration of consumers.

## Confirmed high-coupling areas

### 1. Application state is not yet a coherent module

`src/runtime/state-and-ranch.js` currently combines:
- Three.js scene/camera/renderer references;
- ship, station, planet, moon, landing and avatar references;
- explorer model and equipment state;
- vehicle and habitat state;
- Ranch inventory, economy, market and cultivation state;
- voxel/mining world state;
- Kinetic Field flight flags and collision constants.

That is a large mixture of application-wide state and several domain-specific state groups. Other source fragments directly refer to these bindings.

`src/core/physics.js` also contains a significant block of player, camera, landing, ship, station, fauna, and lifecycle state declarations after the collision/support functions. Its current filename therefore understates its responsibility.

**Implication:** do not attempt to move the entire state file at once. First classify bindings by owner and access pattern. Keep state private to its owning subsystem where possible; expose narrow operations or read-only snapshots where cross-system access is required.

### 2. World registry and physics are foundational shared services

`src/core/world-registry.js` defines:
- world entity registration, snapshots, queries, transforms and removal;
- physical interaction discovery and actor physics evaluation;
- physical bodies, gravity fields and spherical boundaries;
- orbital/astronomy timing and core physics registration.

`src/core/physics.js` defines:
- solid collider indexing and collision resolution;
- walkable surface support and moving-support carry;
- the shared physical actor step;
- additional actor and player runtime state.

The world registry is already the closest thing to an authoritative domain service. The physical interaction query path is a major architectural invariant.

**Implication:** preserve the registry as the only authoritative entity index. A later interface should expose registration, removal, transform/state updates, spatial queries, gravity/boundary queries, and physical-interaction queries without introducing another store.

### 3. Movement and camera are coupled through shared state

The movement fragments include:
- `src/movement/flight-state.js`: camera/flight scratch state and return-home behavior;
- `src/movement/surface-and-actors.js`: surface sampling/support, player/avatar lifecycle, boarding/disembarking, buggy and fauna updates;
- `src/movement/kinetic-field-and-flight.js`: Kinetic Field flight, on-foot update, landing, flight camera and update dispatch;
- `src/movement/camera-and-ship-collision.js`: camera blocker resolution and ship terrain contact.

These are not independent modules today. They share player orientation, camera mode, landing state, ship state, surface support, and collision helpers. The camera and movement systems are especially sensitive to update order.

**Implication:** this is a later refactoring target, not the first extraction seam. Keep the existing movement functions and solvers unchanged while interfaces are introduced around them.

### 4. Agent API and character ownership form one connected boundary

`src/agents/control-system.js` owns intent normalization, human/agent input arbitration and control-mode state.

`src/agents/controllables.js` owns registered autonomous controllables and their update loop.

`src/agents/action-registry.js` owns validated actions, availability checks and execution. It directly uses game state such as on-foot, buggy and flight mode.

`src/agents/character-and-ecology-api.js` combines:
- character registration, claims, release and handoff;
- username bindings and local character ownership;
- agent observation, navigation and command API;
- habitat observations and habitat ecology controls.

**Implication:** separate the concepts eventually, but retain one public agent contract and one validated action execution path. Character ownership, control arbitration, observations and actions need explicit interfaces between them.

### 5. UI is an active consumer of game state, not just presentation

The UI fragments contain more than DOM rendering:
- `src/ui/base-and-panels.js` includes contextual interactions, NPC dialogue, ecology harvesting, Ranch/shop actions and UI construction;
- `src/ui/mobile-controls.js` writes movement, ship and equipment input state;
- `src/ui/equipment-and-keyboard.js` contains ray-gun behavior, camera controls and keyboard input;
- `src/ui/navigation-and-hud.js` computes navigation and status from world/player state.

For example, the base/panels fragment calls the action registry and reads world/player state; mobile controls write input state consumed by movement; equipment and keyboard code changes camera and equipment state.

**Implication:** do not move UI into an isolated package that cannot access game services. Instead, give UI explicit commands and read models: request an action, set an input intent, request a camera mode change, or read a navigation snapshot.

### 6. World generation is a connected domain

Terrain and hydrology share cached catalogues, regional features, climate descriptors, water networks, and landing-site construction. Vegetation, ecology resources, Haven settlement, habitats, destinations and orbital locations are related through generated world state and registration.

**Implication:** keep terrain sampling and its derived climate/hydrology queries together initially. Do not split every named destination into an independent service until its dependencies on world generation and registry registration are mapped.

## Initial dependency direction (target, not current reality)

The intended long-term direction is:

```text
                 Runtime / Composition Root
                           |
          +----------------+----------------+
          |                |                |
       World Core       Actor Core       Input & Control
          |                |                |
    Registry + Physics  Character API   Human / Agent Intent
          |                |                |
          +--------- Movement Services ----+
                           |
                     UI / Presentation
                           |
                  Public Agent API / Actions
```

World generation and location builders should depend on world-core registration/query interfaces. Movement and actors should depend on world-core spatial/physics interfaces. UI should issue commands and consume snapshots rather than directly owning domain state. The agent API should use the same action and control services as the UI/human player.

This is a direction to migrate toward, not a claim that the current code already follows it.

## Prioritized refactoring sequence

### Step 1 — Establish a baseline contract (next)

Record the externally visible contract before changing ownership:
- `window.KeplerReach` exported keys and method signatures;
- public world/agent schema versions;
- startup/disposal behavior;
- update-loop entry points;
- current build output identity.

Add a repeatable source build and static checks. Do not change gameplay behavior.

### Step 2 — Create a dependency inventory for shared state

Build a table of cross-file bindings:
- declaration owner;
- readers;
- writers;
- whether mutable;
- proposed owning subsystem;
- candidate accessor/command/snapshot interface.

Prioritize state declared in `state-and-ranch.js` and the player/camera block in `core/physics.js`.

### Step 3 — Introduce narrow service facades without moving behavior

Start with low-risk interfaces around existing authoritative functions:
- `WorldService`: entity registration, lookup, snapshots, spatial queries, transforms and removal;
- `PhysicsService`: solid movement, support-frame operations and actor-step resolution;
- `ControlService`: human/agent intent and controller arbitration;
- `ActionService`: validated action listing, availability and execution.

Initially these facades delegate to existing functions and own no duplicate state. Consumers can migrate one at a time. Do not expose the entire IIFE scope as a giant context object.

### Step 4 — Move one bounded consumer at a time

Good early candidates:
1. Read-only navigation/HUD queries to a navigation snapshot.
2. UI action buttons to `ActionService`.
3. UI input handlers to `ControlService`.
4. Agent observations to `WorldService` snapshots.

Avoid movement, camera, terrain-generation and physics algorithm changes during these steps.

### Step 5 — Only then consider true ES module boundaries

When a subsystem no longer relies on accidental outer-scope bindings, convert it to a real module with explicit imports/exports. Keep the final distribution as one bundled script for CyTube.

## Do not do these things

- Do not create a second world registry or physics/collision implementation.
- Do not create a global `appContext` containing every variable and pass it everywhere.
- Do not convert all files to ES modules in one pass.
- Do not move mutable state to a new owner while old consumers can still mutate it.
- Do not change gameplay algorithms as part of a dependency cleanup.
- Do not claim runtime correctness from syntax/build checks alone.

## Validation for every dependency refactor

1. Build is deterministic.
2. Baseline public API keys and schemas remain compatible unless explicitly approved.
3. No duplicate authoritative state is introduced.
4. The changed consumer uses the new interface, not a parallel legacy path.
5. Static and syntax checks pass.
6. CyTube smoke test is performed for the affected interaction.
7. Relevant gameplay acceptance tests pass before release.

## First interface increment completed

A thin `WorldService` facade has now been added at the end of `src/core/world-registry.js`. It delegates to the existing authoritative functions and owns no duplicate state. Its initial surface covers entity registration/lookup/list/query/update/removal, spatial queries, physical interaction discovery, actor physics evaluation, snapshots, gravity fields, physical bodies and spherical boundaries.

The agent/character API consumer in `src/agents/character-and-ecology-api.js` has been migrated to use the facade for:
- gravity-field queries;
- physical-interaction and actor-physics observations;
- entity lookup and listing;
- entity-state updates.

This is the first consumer migration. It does **not** move the registry implementation, alter the world data model, or change physics behavior. A remaining direct read of the internal world entity map for an ecology visual-state detail is intentionally left visible as technical debt; the facade should not expose raw Three.js objects merely to eliminate every direct read.

The two changed source fragments pass independent JavaScript syntax parsing. A full concatenated-bundle build and CyTube runtime test have not yet been run in this environment.

## Second interface increment completed

A thin `ActionService` facade has been added immediately after the existing action-registry functions in `src/agents/action-registry.js`. It delegates to the existing registry and exposes:
- `register(name, spec)`;
- `list(includeUnavailable)`;
- `execute(name, params)`;
- `has(name)`;
- `unregister(name)`.

The facade owns no second registry and does not change availability checks, parameter handling, action execution, or error results. The controllables registration path now registers and unregisters its actions through the facade. The agent observation/command API now lists and executes actions through it, and the public `KeplerReach.actions` API delegates through the same facade.

The fragment order was checked: `action-registry.js` precedes `controllables.js`, `character-and-ecology-api.js`, and `runtime/public-api-and-disposal.js`, so the facade is initialized before those consumers execute. The earlier `control-system.js` fragment does not directly reference the facade.

This is a source-level migration only. No full concatenated-bundle syntax/build check or CyTube runtime/gameplay test has been performed for this increment.

## Third interface increment completed

A thin `ControlService` facade has been added at the end of `src/agents/control-system.js`. It delegates to the existing human/agent intent arbitration and exposes:
- `setIntent(raw, options)` and `clearIntent()`;
- read-only `mode`, `frameIntent`, and `agentIntent` snapshots;
- `snapshot()` for the active controller and current agent intent.

The agent/character API now uses this boundary for control-mode reads, agent intent submission/clearing, and its controller-intent observation. The public `KeplerReach.input` API also delegates through it. The frame-loop orchestration (`applyAgentControls` / `restoreAgentControls`) remains internal and unchanged; UI keyboard/touch handlers continue writing their existing input channels directly for now.

The source order was checked: `control-system.js` appears before the agent API and public API fragments, so the facade is initialized before those consumers. The facade returns copies of mutable intent objects rather than exposing the internal objects.

This increment does not move control state, alter intent normalization, change the watchdog, or change human/agent arbitration. At this checkpoint, the character API still reaches into control timing/lock internals; the follow-on ownership-boundary migration below closes that leak without moving the timer or changing its 20-second grace period.

Static reference checks confirm the migrated consumers no longer call `setAgentIntent`, `clearAgentIntent`, or `getControlMode` directly and no longer read `agentControl` / `controlFrameIntent` directly. A full bundle syntax check and CyTube runtime/gameplay test have not been run in this environment.

## Fourth interface increment completed

A read-only `CameraService` facade now follows the camera-state declarations in `src/core/physics.js`. It exposes the current camera mode and a primitive snapshot of surface and flight yaw/pitch. It owns no state, exposes no mutable Three.js objects, and does not change camera algorithms.

The agent/character API now observes camera mode through `CameraService.mode`. UI and movement code continue using their existing internal camera variables because they also own mode transitions, pointer/touch input accumulation, avatar visibility, HUD synchronization, and per-mode camera placement.

The camera read/write matrix is documented in [CAMERA_STATE_AUDIT_v0.6.95.md](CAMERA_STATE_AUDIT_v0.6.95.md). The audit shows that camera mode is coupled to lifecycle transitions, while yaw/pitch are interpreted differently by surface, station, buggy, Kinetic Field, and spacecraft paths. A command facade should not be introduced until those transition side effects are mapped.

Static checks confirmed there is exactly one `CameraService` declaration, it appears after the backing camera-state declarations, and the agent API no longer directly references `cameraMode`. A full concatenated-bundle build/syntax check and CyTube runtime/camera test have not been run.

## Next recommendation

Map the lifecycle command contracts for `recenterCamera()`, `toggleCameraMode()`, surface/vehicle transitions, and ship transitions. Record all side effects before changing writers. Keep the camera and movement algorithms frozen; do not move mutable camera state yet.


## Fifth interface increment completed — controller ownership timing

The character/ownership API no longer reads or writes the control system's private watchdog bindings. `ControlService` now exposes two narrow operations:

- `noteControllerActivity()` records a claim/handoff activity timestamp using the existing private timer.
- `ownershipSnapshot(controller)` reports the controller, human-lock state, and remaining grace period using the existing 20-second constant.

The two ownership transitions (claim and handoff) now notify the service, and `controlOwnerInfo()` delegates its read to the service. The API fragment contains no remaining references to `lastAgentInputAt`, `HUMAN_LOCK_GRACE_MS`, or `humanInputLocked`.

No watchdog, timing, controller selection, human/agent arbitration, or input-merging logic was moved or altered. The service does not own a second timer or duplicate ownership state.

Static source inspection confirms the API's private-control references are gone. The two modified source fragments have not yet received a full concatenated-bundle syntax check or live CyTube gameplay test.


## Sixth interface increment completed — character ownership ledger

A new ordered fragment, `src/agents/character-ownership.js`, now owns the single character-identity ledger:
- roster registration and lookup;
- claim records and claim timestamps;
- held markers;
- active local character identity;
- username bindings and alias resolution;
- controller-type resolution for the active character.

The character API remains the lifecycle coordinator. It still validates claim readiness/conflicts, releases a previous active character, hides/restores NPC bodies, invokes the existing spawn callbacks, moves and reorients the player, updates the name tag, and writes HUD status. Those effects were deliberately not moved into the ledger.

`control-system.js` now obtains the active controller type from `CharacterOwnershipService.controllerType()` instead of reading the claim map and active-character variable directly. The character API and public `KeplerReach.characters.list()` surface also use the service rather than accessing its maps.

The ledger keeps its maps private; it does not expose mutable collections or introduce a second registry. The service fragment is ordered before `control-system.js`, `character-and-ecology-api.js`, and `runtime/public-api-and-disposal.js`.

This is a source-level ownership-boundary migration. Claim validation, force behavior, controller selection, timestamps, username normalization, spawn callback order, NPC visibility, player placement, name tags, status messages, and the 20-second control grace logic were kept in their existing coordinator paths. Full bundle syntax/build validation and CyTube runtime/gameplay validation remain outstanding.


## Seventh interface increment — habitat ecology domain extraction

Habitat ecology has been moved out of `character-and-ecology-api.js` into the ordered fragment `src/actors/habitat-ecology-service.js`.

The new `HabitatEcologyService` groups the existing habitat domain operations:
- `observe(id, options)` — live resident/food-web observation;
- `environmentSnapshot(habitat)` and `setEnvironment(id, patch)` — bounded habitat environment state;
- `simulate(id, options)` — explicit caller-supplied ecological steps, capped at 24 game-hours;
- `state(id)` — ecological state summary.

The service delegates entity reads/writes to the existing `WorldService` and visual changes to `EcologyVisualService`. It owns no duplicate entity registry, renderer, timer, or autonomous simulation loop.

The public `KeplerReach.ecology` methods now call the service. The phase acceptance capability check also tests the service's simulation method. Public method names, argument defaults, result schemas, error reasons, numerical formulas, explicit-step timing, and visual update calls are preserved. No habitat simulation algorithm was intentionally changed.

The service is ordered immediately after `EcologyVisualService` and before the agent/public API consumers. Full concatenated-bundle syntax/build validation and live CyTube habitat tests remain outstanding.


## Eighth interface increment — planetary ecology service

The regional planetary ecology implementation has been extracted from `src/runtime/public-api-and-disposal.js` into `src/actors/planetary-ecology-service.js`. The service now owns the regional state map and exposes `observe`, `simulateRegion`, `regions`, `regionCount`, and the vegetation visual update capability used by the phase acceptance audit. Public `KeplerReach.ecology.planetary` methods and the phase capability checks delegate through this service.

This is a real domain/file boundary, but not yet an independent runtime package. The implementation still depends on shared-scope terrain/climate/hydrology functions, Three.js, live `planetWorld` and `ambientFauna` objects, ecology resource records, settlement placement checks, and the existing fauna offspring sequence. Those dependencies are intentionally retained rather than introducing adapter layers or moving mutable runtime ownership in the same increment. The service fragment is ordered after the agent/character API and immediately before the public API, so all existing runtime dependencies are initialized before the service and all public consumers run after it.

The extracted function bodies and ecological formulas were moved without intentional changes. Regional cell identity, state initialization, observation schemas, explicit-step timing/cap, water and nutrient proxies, feeding, reproduction, predation, mortality, resource regrowth, and vegetation visual response remain as before. Static syntax/reference checks are being performed; full bundle build and CyTube ecological gameplay validation remain outstanding.


## Ninth modularization increment — fauna ecology boundary

Extracted the animal population/physiology operations from `PlanetaryEcologyService` into `src/actors/fauna-ecology-service.js`: regional population counting, edible-resource coverage, explicit-step feeding and resource depletion, offspring cloning/registration in the existing live array, herbivore needs/hydration/reproduction/mortality, and predator/prey events. `PlanetaryEcologyService` delegates these operations to `FaunaEcologyService`; its regional identity function is exposed read-only for consistent classification. The offspring sequence counter moved from `src/core/physics.js` into the fauna service because it is only used by offspring creation.

The authoritative live animal collection remains `ambientFauna`; no parallel registry was introduced. Frame-by-frame movement, steering, threat/feeding approach behavior, collision-resolved locomotion, leg/wing animation, and physics observation remain in `src/movement/surface-and-actors.js`. Initial animal model construction remains in `src/world/haven-settlement.js`. This is an intentional boundary between slow ecological population simulation and per-frame actor behavior, not a claim that fauna is fully independent: the service still uses shared-scope Three.js objects, terrain profiles, resource-node records, world services, and live actor records. No formulas, explicit-step order, frame-loop behavior, or public API schemas were intentionally changed.

Static syntax and symbol-reference checks are required after this extraction. Full concatenated bundle validation and live CyTube testing remain outstanding.
