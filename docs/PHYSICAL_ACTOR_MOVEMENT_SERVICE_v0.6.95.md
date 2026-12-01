# Physical actor movement service — v0.6.95

## Eleventh modularization increment

The world-space actor step resolver was previously defined inside `src/core/physics.js`. It composed several lower-level mechanisms into a stable operation, but its placement mixed the low-level physics implementation with the actor-facing movement contract.

The resolver now lives in `src/actors/physical-actor-movement-service.js` as `PhysicalActorMovementService.resolveStep(options)`.

## Contract

The service accepts the existing options without renaming or changing them:

- finite world-space `from` and `to` positions;
- optional `up` vector (otherwise gravity-derived up, then world up);
- capsule `radius`, `height`, `maxSubstepDistance`, and `skin`;
- collider `exclude` and `strictOverlap`;
- optional `boundaries` and `support` behavior, including `maxRise` and `maxDrop`.

It returns the same `position`, `requested`, `resolved`, `blocked`, `boundaryAdjusted`, `gravity`, `support`, and `profile` fields.

## Consumers migrated

- Rover movement in `src/movement/surface-and-actors.js`.
- Fauna locomotion in `src/movement/surface-and-actors.js`.

Both callers now use `PhysicalActorMovementService.resolveStep`. Their inputs and surrounding movement calculations are unchanged.

## Ownership boundaries

- `physics.js` retains the authoritative solid collision sweep, gravity-field query, spherical-boundary resolver, and support primitives.
- `PhysicalActorMovementService` composes those primitives; it owns no collision geometry, actor registry, transform state, update loop, or independent physics.
- `surface-and-actors.js` retains rover and fauna movement scheduling, steering, terrain projection, orientation, and animation.
- The fauna observation service remains independent and continues to use `evaluateActorPhysics`.

## Compatibility and validation

The resolver body was moved without changing its formulas, defaults, validation messages, result shape, or call ordering. Static syntax and symbol checks are required; a full concatenated build and CyTube runtime test remain separate validation steps.
