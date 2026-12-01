# Vehicle Interaction Service — v0.6.95

## Purpose

`VehicleInteractionService` provides a read-only, machine-readable view of vehicle proximity, current published occupancy, and available existing interaction actions.

## Contract

`observe(frame)` returns one record per currently instantiated supported vehicle:
- stable One World vehicle ID and display name
- distance in metres
- published occupancy, occupants, operator, controller, and claim owner
- current occupancy mode
- `canBoard`, `canExit`, `canInteract`, and the existing action name when currently available
- a reason when no interaction is currently available
- the relevant proximity range and a short interaction hint

The service does not execute actions and does not mutate state. It is a discovery/capability snapshot, not an authorization guarantee; the existing action implementation remains authoritative and may reject a request if state changes between observation and execution.

## Existing action owners retained

- Space RV: `board_ship`, `disembark`
- Luna Utility Rover: `vehicle_toggle`
- Passenger Launch and Personal Watercraft: `maritime_action`

## Authorities retained

Vehicle-specific boarding/disembarking, movement, camera transitions, occupancy flags/maps, CharacterOwnershipService, ControlService, and WorldService remain authoritative. No new vehicle, occupant, or control registry is introduced.

## Agent integration

`KeplerReach.state().vehicleInteractions` exposes the current interaction snapshot. The public actions remain `KeplerReach.actions.run(name, params)` and `KeplerReach.agent.command({action})`.

## Vehicle-aware agent command

Agents may request an interaction by stable One World vehicle ID:

```js
await KeplerReach.agent.command({ vehicleInteraction: { vehicleId: "haven-rover" } });
```

A string shorthand is also accepted: `vehicleInteraction: "haven-rover"`. The service takes a fresh proximity/capability snapshot, resolves the existing action name, then delegates to `ActionService.execute`, which rechecks the action's own availability. Unknown IDs return `UNKNOWN_VEHICLE`; unavailable interactions return `UNAVAILABLE`. No action names or existing parameter contracts are removed. This command requests the currently available interaction; it does not force a particular seat or role.
