# VehicleOccupancyPublicationService — v0.6.95

## Purpose
Publish consistent vehicle occupancy into One World while preserving existing vehicle-specific runtime state as the source of truth.

## Sources of truth
- Space RV: `playerSeatedInShip`.
- Haven rover: `havenBuggy.userData.occupants` and its visual occupant records.
- Passenger launch: `maritimeOnBoat`, `maritimeDriving`, and `maritimeDrivingType`.
- Personal watercraft: existing maritime driving flags.
- Character identity: `CharacterOwnershipService.activeId`.
- World identity/state: `WorldService`.

The service keeps no Map, Set, occupant object, or independent vehicle state. Each refresh derives a snapshot and publishes `occupied`, `occupantCount`, `occupants`, `operator`, and `occupancyMode` onto the existing One World vehicle entity.

## Transition hooks
Snapshots refresh on ship boarding/disembarking, rover entry/exit, maritime boarding/helm entry/exit, maritime disembarking, character-forced return to on-foot state, and return-home reset.

## Compatibility
No vehicle controls, movement, seat visuals, capacity checks, camera transitions, or existing occupant storage are replaced. This is a publication adapter only. Full bundle and CyTube runtime validation remain required.
