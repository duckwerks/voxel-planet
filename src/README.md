# Kepler Reach source modules

These files are the v0.6.95 application split into ordered source fragments.

They are intentionally **not standalone ES modules yet**. The original application depends on one shared IIFE lexical scope. The build concatenates the fragments in the exact order in `build/modules.json`, preserving that scope and original statement order.

Do not add imports, exports, wrapper functions, renamed variables, or behavior changes during this first extraction. The purpose is to create maintainable file boundaries without changing the program.

From the repository root:

```sh
node build/build.mjs --verify
node build/build.mjs --verify-baseline
node build/build.mjs
```

`--verify` parses the concatenated source for JavaScript syntax. `--verify-baseline` is a historical check that passes only while the fragments are byte-identical to the original v0.6.95 file; it is expected to fail after intentional refactors. The build command writes a local candidate under `dist/`; it is not a production release.

See [the architecture map](../docs/MODULARIZATION_v0.6.95.md).


## Service facades

The current dependency boundaries are thin facades over existing implementations:

- `WorldService` delegates to the authoritative world registry and physics-query functions, including a compact primitive-only `summary()` for registry diagnostics.
  Ordinary world-building, movement, actor-visual, UI, Ranch, and public-API consumers now use this facade for entity registration, lookup, queries, state updates, and removal. The registry itself remains the sole owner; legacy public API aliases and low-level diagnostics are retained intentionally.
- `ActionService` delegates to the existing validated action registry for registration, listing, execution and removal.
- `ControlService` delegates to the existing human/agent intent arbiter and exposes intent commands plus copied read snapshots.
- `CharacterOwnershipService` owns the single character roster/claim/held/username ledger and active-character identity; actor spawning, player placement, NPC visibility, name-tag rendering and HUD lifecycle remain in the character API coordinator.
- `CameraService` exposes copied camera-state observations; camera commands and mutable state remain in their existing owners.
- `EcologyVisualService` isolates Three.js appearance updates and visual-state reads for ecological entities; the ecology simulation and public agent API no longer reach into registry-owned render objects.
- `HabitatEcologyService` owns habitat observation, environment patches, explicit-step simulation, and ecological-state snapshots; it delegates entity state to `WorldService` and visual feedback to `EcologyVisualService`.

These facades do not own duplicate state. Consumers are migrated incrementally; the source fragments remain one ordered shared-scope program until explicit module dependencies can be introduced safely.

The preliminary player/movement state inventory is in [STATE_OWNERSHIP_AUDIT_v0.6.95.md](../docs/STATE_OWNERSHIP_AUDIT_v0.6.95.md), with the more detailed camera read/write matrix in [CAMERA_STATE_AUDIT_v0.6.95.md](../docs/CAMERA_STATE_AUDIT_v0.6.95.md).
Camera lifecycle command side effects are mapped in [CAMERA_COMMAND_CONTRACTS_v0.6.95.md](../docs/CAMERA_COMMAND_CONTRACTS_v0.6.95.md). Locomotion transition and frame-order contracts are mapped in [LOCOMOTION_TRANSITION_CONTRACTS_v0.6.95.md](../docs/LOCOMOTION_TRANSITION_CONTRACTS_v0.6.95.md).

## Planetary ecology service

`src/actors/planetary-ecology-service.js` owns the regional planetary ecology state and explicit-step observation/simulation API. It is ordered immediately before `src/runtime/public-api-and-disposal.js`, after the world, terrain, fauna, resource, and placement dependencies it currently consumes. The service is an incremental boundary, not yet a standalone package: it still adapts shared-scope Three.js objects and existing terrain/fauna/resource runtime state. No ecological formulas or update ordering were intentionally changed.


## Fauna ecology service

`src/actors/fauna-ecology-service.js` owns explicit-step animal population and physiology operations: regional fauna counts, food availability, feeding/resource consumption, needs and hydration, offspring creation, and predation. It mutates the existing `ambientFauna` records; it does not create a second animal registry or take over frame-by-frame steering, collision-resolved locomotion, or animation. It calls `PlanetaryEcologyService.regionIdentity()` for consistent regional classification. The service is ordered immediately after `PlanetaryEcologyService` and before public API consumers. Its live Three.js/world/resource dependencies remain transitional shared-scope dependencies.
