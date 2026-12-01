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
