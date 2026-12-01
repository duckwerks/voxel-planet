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
