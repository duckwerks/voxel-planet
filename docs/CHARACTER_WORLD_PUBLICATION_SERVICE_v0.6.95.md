# CharacterWorldPublicationService — v0.6.95

## Purpose

Publish the identity of the currently embodied roster character into the authoritative One World registry, anchored to the existing player actor.

## Ownership

- `CharacterOwnershipService` remains the sole roster, claim, username-binding, and active-character authority.
- `playerAvatar` remains the sole local embodied character and physical actor.
- `WorldService` remains the sole owner of world identity, transforms, tags, metadata, revisions, and lifecycle.
- `CharacterWorldPublicationService` is an adapter. It owns no character roster, claim ledger, actor collection, movement, spawning, or visibility state.

## Publication lifecycle

- Successful character claim publishes `character:<id>`, spatially anchored to `playerAvatar` after the existing spawn callback.
- Releasing a character removes its identity record. When the active character is released, the Explorer identity is published after the existing active-character handoff.
- Controller handoff republishes the active identity so controller/claim metadata stays current.
- Identity records use the existing actor Object3D as their spatial root; they do not register a second physical body or alter its collision profile.

## Query contract

Active embodied character identity is discoverable with `kind: "character"` or the `actor`, `living-actor`, and `character` tags. The record ID is `character:<roster-id>`. Its transform follows the existing player actor through One World's shared spatial resolver.

## Compatibility

Roster and claim APIs, spawn callbacks, character visibility, player placement, movement, controller arbitration, physical-body registration, and existing result schemas are unchanged. Only world publication is added at claim/release/handoff boundaries.
