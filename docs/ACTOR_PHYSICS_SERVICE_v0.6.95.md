# ActorPhysicsService — v0.6.95

## Purpose

Provide one actor-facing contract for physical observation and requested movement. Built-in wildlife, external controllers, and the public world simulation API can use the same operations without creating a second physics implementation.

## API

- `ActorPhysicsService.observe(options)` delegates to `WorldService.evaluateActorPhysics(options)` and preserves its existing observation result.
- `ActorPhysicsService.resolveStep(options)` delegates to `PhysicalActorMovementService.resolveStep(options)` and preserves its existing movement result.

## Ownership

This service is a composition boundary only. The world registry remains authoritative for actor physics observations and nearby physical-interaction queries. `PhysicalActorMovementService` remains responsible for composing movement primitives. Low-level collision, gravity, boundary, and support implementations remain in their existing owners. The service owns no actor records, geometry, timers, caches, or simulation loop.

## Migration

- Fauna physics probes now call `ActorPhysicsService.observe`.
- The public `KeplerReach.world.simulation.evaluateActor` and `probeActor` methods call `ActorPhysicsService.observe`.
- The public `resolveActorStep` and `moveActor` methods call `ActorPhysicsService.resolveStep`, repairing stale references to the pre-extraction `resolvePhysicalActorStep` function while preserving the public method names and options/result contract.

## Compatibility constraints

No formulas, defaults, validation, query limits, probe cadence, update order, movement behavior, or public method names are changed. The service only routes existing operations through a common actor-facing boundary.
