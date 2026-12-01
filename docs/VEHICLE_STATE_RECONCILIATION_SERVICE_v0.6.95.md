# Vehicle State Reconciliation Service — v0.6.95

## Purpose
Read-only comparison of authoritative legacy vehicle occupancy with One World publication for Space RV, Haven Rover, Passenger Launch, and Personal Watercraft.

## API
```js
const report = KeplerReach.vehicles.reconcile();
```

The report includes per-vehicle consistency, mismatched fields, expected values derived from legacy state, and actual published values.

## Ownership and safety
- Legacy flags and seat maps remain authoritative.
- `VehicleOccupancyPublicationService.snapshot()` derives expected publication without writing.
- `VehicleOccupancyPublicationService.refresh()` uses the same snapshot to publish.
- Reconciliation only reads the snapshot and One World records.
- No automatic repairs, action execution, boarding, disembarking, movement, or state mutation occur.

Fields compared: `occupied`, `occupantCount`, `occupants`, `operator`, `controller`, `claimedBy`, and `occupancyMode`.

## Agent state integration

The standard `KeplerReach.state()` and `KeplerReach.agent.state()` snapshots now include `vehicleReconciliation`, the same read-only report returned by `KeplerReach.vehicles.reconcile()`. The existing `vehicleInteractions` field remains unchanged and continues to describe nearby actionable interactions. Reconciliation performs no writes and does not advance simulation.

## Stable vehicle IDs

`VehicleOccupancyPublicationService.snapshot()` is keyed by the stable One World IDs (`space-rv`, `haven-rover`, `haven-passenger-launch`, and `haven-personal-watercraft`). Reconciliation uses those keys for exact `WorldService.getEntity(id)` lookup, matching the IDs used by vehicle identity registration and occupancy publication.
