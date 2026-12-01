# Character Ownership Service — v0.6.95

## Responsibility

The service is the sole roster, claim, held-state, active-character identity, and username-alias ledger. Scene visibility, spawning, player placement, name tags, HUD effects, and embodied actor publication remain in the character API lifecycle coordinator.

## Roster and username-binding integrity

Roster registration rejects duplicate character IDs instead of silently replacing an existing identity while claims, held state, or username bindings may still refer to that ID. Character reads return immutable descriptors (including a protected username list); claim reads and writes use immutable snapshots. Username bindings use a `Map` with normalized, trimmed, lowercase keys, avoiding object-prototype key collisions and ensuring bound and roster-declared aliases resolve consistently. Character spawning callbacks and the public character API remain unchanged.
