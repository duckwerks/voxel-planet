# ControllableRegistryService — v0.6.95

## Responsibility

Owns the registry of pluggable vehicle, gadget, and other actor controllers: registration, active-controller selection, action binding cleanup, diagnostic listing, and per-frame intent dispatch.

## Boundaries

- `ControlService` remains the authority for human/agent/script intent arbitration and ownership.
- Existing vehicle mode flags remain the authority for built-in Space RV, rover, boat, and jetski modes.
- `ControllableRegistryService` only owns registrations supplied through `registerControllable()`.
- `ActionService` remains the authority for action registration and execution.
- World identity and physical lifecycle remain in `WorldService`, `VehicleWorldIdentityService`, and `PhysicalBodyRegistryService`.

## Compatibility

The existing `registerControllable(spec)` public API, returned `{id, unregister()}` handle, active-controller selection order, input-capture behavior, intent payload copy, one-time warning behavior, and frame-loop dispatch are preserved. The compatibility wrapper remains in `src/agents/controllables.js`; the registry implementation lives in this service.

## Lifecycle limitation

Unregistering a controllable removes its registered actions and controller record. It does not remove its Three.js object, physical-body entry, or One World entity. A coordinated vehicle despawn API remains future work.
