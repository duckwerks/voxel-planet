# FaunaWorldPublicationService — v0.6.95

## Purpose

Publish planetary fauna into the authoritative One World entity registry while leaving the existing ecology population store and movement loop intact.

## Ownership

- `ambientFauna` remains the sole authoritative live roster for Haven planetary wildlife.
- `FaunaWorldPublicationService` is a lifecycle adapter only: it publishes and removes each animal's world-entity record.
- World identity, transforms, spatial queries, revisions, and entity removal remain owned by `WorldService`.
- Fauna physiology, births, deaths, steering, locomotion, animation, and per-frame scheduling remain in their existing owners.
- Solar Commons animals and staff retain their existing ecological-resident records, with common `actor` and `living-actor` tags added to their world records.

## Lifecycle integration

- Initial Haven fauna are published when created.
- Offspring are published immediately after entering `ambientFauna`.
- Starvation, illness, and predation remove the world record when the animal leaves the live population.
- Rebuilding Haven clears prior fauna world records before resetting the existing array.

## Query contract

Planetary wildlife is discoverable through One World using the `fauna` or `living-actor` tag. Haven fauna use kind `fauna`; Solar Commons animals retain kind `ecological-resident` and habitat membership metadata.

## Compatibility

No fauna simulation formulas, population counts, IDs, random streams, movement, update cadence, or public ecology result schemas are changed. No second fauna registry or simulation loop is introduced.
