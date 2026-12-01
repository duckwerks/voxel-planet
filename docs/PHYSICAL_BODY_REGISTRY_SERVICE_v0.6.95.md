# PhysicalBodyRegistryService — v0.6.95

## Purpose

Separate the physical-body ledger from the general One World entity registry. Physical-body records carry mass, density, structural strength, material, and optional instanced-mesh identity; they are not a second world-entity registry.

## Ownership

- `PhysicalBodyRegistryService` owns the physical-body Map and its register/remove/list operations.
- Every registered body is still published through `WorldService.registerEntity`, so stable identity, metadata, transforms, tags, lifecycle, and world revision remain owned by the authoritative world registry.
- Removing a world entity also removes its physical-body record.
- The public physics diagnostics read their body list from this service.

## Compatibility

The original registration defaults, normalization, record shape, Object3D `userData.krPhysics` annotation, world-entity publication, and public diagnostic fields are preserved. Existing public `registerBody` and internal core-physics registration paths retain their behavior.

## Boundaries

This service does not own collision geometry, gravity fields, support surfaces, movement, actor spawning, or simulation timing. Those remain in their existing systems. It intentionally does not attempt to unify actor creation/lifecycle routines that have different responsibilities.
