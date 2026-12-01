# Character Ownership Service — v0.6.95

## Responsibility

The service is the sole roster, claim, held-state, active-character identity, and username-alias ledger. Scene visibility, spawning, player placement, name tags, HUD effects, and embodied actor publication remain in the character API lifecycle coordinator.

## Roster and username-binding integrity

Roster registration rejects duplicate character IDs instead of silently replacing an existing identity while claims, held state, or username bindings may still refer to that ID. Character reads return immutable descriptors (including a protected username list); claim reads and writes use immutable snapshots. Username bindings use a `Map` with normalized, trimmed, lowercase keys, avoiding object-prototype key collisions and ensuring bound and roster-declared aliases resolve consistently. Character spawning callbacks and the public character API remain unchanged.


## Lifecycle control-session isolation

The lifecycle coordinator clears shared agent intent when releasing the active
character, claiming a character, or handing control to another controller.
This prevents stale agent/script movement from crossing character or controller
boundaries. The new agent/script controller must submit a fresh intent.

Human keyboard/touch arbitration, the controller grace period, character
identity, and movement routing are unchanged. Releasing a non-active character
does not disturb the active character's intent.


Spawn failure is a failed claim, not a successful partial transition. If a
character's spawn callback throws, the coordinator removes its claim, clears
the held marker, restores the NPC body, returns the active identity to Explorer,
refreshes vehicle occupancy, removes any partial character publication, and
returns `SPAWN_FAILED`.
