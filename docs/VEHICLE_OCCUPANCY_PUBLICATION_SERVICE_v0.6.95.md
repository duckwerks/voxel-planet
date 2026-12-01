# Vehicle Occupancy Publication — v0.6.95

## Boundary

`VehicleOccupancyPublicationService` mirrors legacy vehicle occupancy into One World. It owns no occupant ledger and does not perform boarding, disembarking, movement, camera changes, or controller arbitration.

## Rover identity normalization

The rover's legacy seat map uses the internal marker `local-driver` for the local player. That marker is not a character identity. During publication it is normalized to the active `CharacterOwnershipService` identity and includes the current controller and claim owner, matching the Space RV and maritime vehicle publication contract. The original marker is retained as `vehicleOccupantId` for diagnostics.

Other rover occupants retain their existing IDs, types, labels, and slot-derived roles.

## Authorities retained

- `havenBuggy.userData.occupants`: authoritative rover occupant ledger.
- `buggyMode`: authoritative local rover driving state.
- `playerSeatedInShip`: Space RV seated state.
- `maritimeOnBoat`, `maritimeDriving`, and `maritimeDrivingType`: maritime boarding and helm state.
- `CharacterOwnershipService`: character identity and claim/controller authority.
- `WorldService`: published vehicle entity state.

## Compatibility

No boarding thresholds, transition order, action names, vehicle movement, camera behavior, or public API shape are changed. The published rover driver now uses the active character ID and carries the same `controller` and `claimedBy` fields as other vehicle operators.

## Character release lifecycle

`releaseCharacter(id)` now refreshes vehicle occupancy after deleting the character claim and, when releasing the active character, switching the active identity back to the Explorer. This updates the published occupant/controller/claim fields immediately while preserving the legacy vehicle occupancy flags as the source of truth. It does not force an exit or alter the vehicle's physical state.

## Stable One World identity keys

The object returned by `snapshot()` is keyed by stable One World entity IDs: `space-rv`, `haven-rover`, `haven-passenger-launch`, and `haven-personal-watercraft`. These keys are passed directly to `WorldService.setEntityState()`; they are not legacy aliases. This keeps occupancy publication aligned with vehicle identity, control-ownership snapshots, and state reconciliation.

## Rover exit publication order

`exitBuggy()` removes the local seat marker, completes the on-foot transition, sets `buggyMode=false`, and only then refreshes occupancy. Refreshing earlier would trigger the publisher's defensive `buggyMode` fallback and synthesize a driver that has already exited.

## Port disembark publication ordering

The Port l’Astrolabe disembark path clears maritime occupancy and the Space RV seated flag before issuing a single occupancy refresh. This avoids an intermediate One World publication that still described the player as piloting the ship during the same disembark transition.
