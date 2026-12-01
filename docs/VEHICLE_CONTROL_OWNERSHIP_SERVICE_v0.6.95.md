# Vehicle Control Ownership Service — v0.6.95

## Purpose
Provides a read-only, shared interpretation of the current operator and controller for Space RV, Haven Rover, Passenger Launch, and Personal Watercraft.

## API
```js
KeplerReach.state().vehicleControlOwnership
```
The snapshot contains per-vehicle occupants, operator identity, character identity when the operator is a roster character, controller type, claim owner, occupancy mode, and an ownership status.

## Ownership boundaries
- Legacy vehicle seat maps and flags remain authoritative.
- `CharacterOwnershipService` remains the sole character roster and claim ledger.
- This service owns no maps, claims, seats, controller assignments, or vehicle state.
- External/non-character operators are identified without inventing a character claim.
- A character operator is checked against the current character claim; mismatches are reported, never repaired.
- The service is read-only and does not board, disembark, assign, release, publish, or move vehicles.

## Status values
- `unoccupied`: no current operator and no occupants.
- `occupied-without-operator`: occupied state has no driver/pilot.
- `external-operator`: driver/pilot is not represented as a roster character.
- `consistent`: operator controller and claim owner match the current character claim.
- `claim-mismatch`: published operator controller/claim owner differs from the current character claim.

## Shared intent routing

The control loop delegates intent-to-input translation to `VehicleIntentRoutingService`. This is a pure adapter: it returns the legacy key/flight/look channels for the current mode. It does not own intent arbitration, controller claims, frame timing, or vehicle movement. Existing movement implementations continue consuming their original inputs.

## Vehicle lifecycle boundary

`VehicleLifecycleService` provides a shared lifecycle interface at `KeplerReach.vehicles.lifecycle`:
- `register(object, profile)` delegates stable identity and physical registration to `VehicleWorldIdentityService`.
- `get(id)` and `list()` read active One World vehicle entities.
- `setOperational(id, value)` updates only the operational state of an existing vehicle entity.
- `remove(id)` removes the One World entity through `WorldService`, which also clears its physical-body ledger entry.

The service owns no vehicle instances, physical-body Map, movement, seats, or construction/cleanup of Three.js resources. Vehicle-specific disposal (geometry/material cleanup and scene detachment) remains with the creator/runtime that owns those resources. The lifecycle interface does not imply that those rendering resources are disposed by `remove()`.

## Shared vehicle capability contract

`VehicleCapabilityService` is now the common read-only source for vehicle interaction eligibility. `VehicleInteractionService.observe()` delegates its discovery snapshots to this service, and the Space RV board/disembark plus Luna rover enter/exit action availability checks use the same capability rules. Actions still execute through their existing implementations and are revalidated by `ActionService`.

Passenger-launch and personal-watercraft actions retain the existing maritime prompt gate because those interactions include distinct onboard walking, helm-entry, disembark-dock, and driver-exit states. The shared capability snapshot describes their proximity and broad occupancy eligibility, but does not replace those more specific transitions.

## Controllable registry encapsulation

The controllable registry now returns immutable descriptor snapshots from `active()` and `list()`. Consumers can inspect the registered controller hooks and metadata, but cannot mutate the registry's internal record or its action-name list through a returned object. Registration, unregistration, activation order, action binding, per-frame invocation, and controller behavior are unchanged.

## Controllable registration integrity

Controller IDs and action names are now checked before registration. Duplicate controller IDs and action-name collisions are rejected rather than replacing an existing registration or action. Action specifications are preflighted, and any unexpected registration failure rolls back action bindings created during that attempt. The controller record becomes visible only after all of its action bindings have registered successfully. Existing registration handles retain their original idempotent unregistration behavior.
