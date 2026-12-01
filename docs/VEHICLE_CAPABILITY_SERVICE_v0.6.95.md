# Vehicle Capability Service — v0.6.95

## Purpose

VehicleCapabilityService is the shared, read-only capability snapshot used by vehicle discovery and action availability. It evaluates current runtime state and proximity without changing occupancy, character claims, controller ownership, or vehicle state.

## Availability consistency

The action availability checks for Space RV disembark and Luna rover toggle now consume the same `observe()` entries used by discovery:

- `disembark` is available only when the registered Space RV entry reports `canExit`.
- `vehicle_toggle` is available when the rover entry reports either `canExit` or `canBoard`.

This removes separate interpretations of landed/occupied rover state from the action registry boundary. The action implementations remain authoritative and still perform their own transition behavior.

## Deliberately unchanged

- Space RV boarding retains its 36 m ship-or-landing-pad range.
- Rover boarding retains its 13 m range.
- Passenger launch and personal watercraft remain governed by their prompt-driven maritime action.
- The service owns no vehicle registry, seat ledger, claims, or movement implementation.

## Validation

Targeted mocked checks cover discovery/action agreement for Space RV disembark and rover enter/exit, including unavailable cases. Syntax and module-order checks are required before bundle/runtime acceptance.
