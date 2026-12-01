# VehicleWorldIdentityService — v0.6.95

## Purpose

Normalize the One World identity of physical vehicles while retaining the existing physical-body ledger and each vehicle's current controller.

## Ownership

- `VehicleWorldIdentityService` defines vehicle classification, role, controllability, and common world tags.
- `PhysicalBodyRegistryService` remains the sole physical-body ledger and publishes the actual Object3D into One World.
- `WorldService` remains the sole world identity, transform, query, and lifecycle authority.
- Existing movement systems continue to own spacecraft, rover, boat, and personal-watercraft motion. No vehicle controller or second vehicle collection is introduced.

## Published contract

Every registered vehicle has world kind `vehicle`, tags `physical`, `vehicle`, `actor`, and a type tag such as `vehicle:rover` or `vehicle:spacecraft`. Vehicles that currently have an implemented player control path also receive the `controllable` tag and matching metadata/state.

## Integrated vehicles

- Space RV — `space-rv`, spacecraft role, controllable.
- Haven utility rover — `haven-rover`, lunar utility rover role, controllable.
- Passenger launch — `haven-passenger-launch`, boat role, controllable.
- Personal watercraft — `haven-personal-watercraft`, personal-watercraft role, controllable.
- Winged space semi — `winged-space-semi`, space-semi role, not currently marked controllable.

## Compatibility

Physical-body IDs, mass/density/strength/material values, collision registration, movement, controls, update order, and physics diagnostics are unchanged. Physical record kinds remain available in the physical-body diagnostics; the One World entity kind is normalized to `vehicle` for consistent discovery.
