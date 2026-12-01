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


## Character publication failure handling

Character claims are accepted only when the One World publication returns the
expected stable `character:<id>` identity. If publication returns no matching
record or throws, the coordinator rolls back the new claim, held marker, NPC
visibility, active identity and vehicle occupancy, removes any partial record,
and best-effort republishes Explorer.

Controller handoffs likewise require successful publication. If the updated
identity cannot be published, the previous claim is restored, vehicle occupancy
is refreshed, and the prior identity is best-effort republished. The handoff
returns `PUBLICATION_FAILED` rather than reporting success.

## Release and cleanup verification

Releasing a character now verifies that its `character:<id>` One World record
is absent after removal. A missing record is treated as already-clean; a removal
exception or surviving record returns `WORLD_REMOVAL_FAILED` with
`released: true`, because the ownership claim and embodied NPC visibility have
already transitioned. When the released identity leaves Explorer active, the
coordinator validates Explorer's One World publication before returning success.
A failed Explorer publication returns `PUBLICATION_FAILED` with
`released: true` and `activeCharacter: "explorer"`; it does not falsely claim
that world publication succeeded. Repeated release attempts remain harmless:
a character without a claim returns `NOT_CLAIMED` without changing the active
identity or controller intent.


A character switch must also respect release verification. If releasing the
currently active character reports `WORLD_REMOVAL_FAILED` or
`PUBLICATION_FAILED` with `released: true`, the next claim is aborted and that
release result is returned. This prevents a new active identity from being
published on top of a stale outgoing record or missing Explorer fallback.
