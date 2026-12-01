# Fauna physics observation boundary — v0.6.95

## Tenth modularization increment

The fauna loop previously mixed animal-specific behavior and steering, authoritative per-frame movement and animation, and read-only physics observations sampled at 4 Hz.

This increment extracts only the observation responsibility into `src/actors/fauna-physics-observation-service.js`.

## Service contract

- `update(time, creatures)` retains the existing 250 ms sampling gate and writes the same `physicsObservation` record onto each visible creature.
- It calls the shared `evaluateActorPhysics` API with the existing species-specific capsule dimensions, look-ahead distance, support flag, probe limit, and preferred support object.
- `snapshot()` returns the existing diagnostics: `probeRateHz: 4` and `lastProbeCount`.

## Ownership deliberately unchanged

- `ambientFauna` remains the single authoritative live-fauna collection.
- `surface-and-actors.js` still owns behavior, steering, feeding approach, threat response, movement integration, heading, animation, and update ordering.
- `physics.js` remains the owner of shared solid sweeps, support sampling, gravity, boundaries, and `evaluateActorPhysics`.
- The new service does not move actors, resolve collisions, create models, or run its own timer.

## Compatibility constraints

The probe interval, timestamp conversion, visible-actor filtering, orientation derivation, species profiles, support query options, error record shape, public schema `kepler-ecology/8`, and reported probe rate/count are preserved. The update call remains at the same location in the fauna update sequence.

## Validation limits

Static syntax and symbol checks do not establish a complete concatenated build or CyTube runtime/gameplay validation.
