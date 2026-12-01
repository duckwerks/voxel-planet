# Kepler Reach v0.6.95 — Locomotion Transition Contracts

**Branch:** `modularization/v0.6.95`  
**Audit type:** Static lifecycle and frame-order contract  
**Gameplay code modified:** No

## Purpose

Record the ordering dependencies around walking, jumping/falling, Kinetic Field flight, landing, spacecraft boarding/disembarking, vehicle transitions, and gravity-frame changes. These are the contracts a future locomotion boundary must preserve.

## Authoritative frame order

The animation loop is in `src/runtime/initialize.js:226-279`. Each frame:

1. Clamp delta time and increment solid-frame/support statistics.
2. Advance astronomy, including moving planetary/station frames and carrying an on-foot player with the rotating support body.
3. Apply agent controls.
4. Run exactly one primary player mode branch: buggy, on-foot, parked ship, or active spacecraft flight.
5. Run ecology/performer updates and avatar animation.
6. Update equipment, restore agent controls, run controllables, update navigation/HUD, render.

The mode selection is mutually exclusive and ordered: `buggyMode` takes precedence, then `onFoot`, then parked ship, then active ship flight. Within the on-foot branch, `updateOnFoot()` further dispatches maritime driving first, Kinetic Field flight second, then station-interior or planetary surface walking. Any future controller extraction must preserve this branch order.

## Transition contracts

### Boarding spacecraft

Defined by `boardShip()` in `src/movement/surface-and-actors.js:880+`.

Observed order:
1. Validate on-foot state, actor/ship references, and distance to landing pad/ship.
2. Determine whether to launch in place; release ship parking and show ship.
3. Attach avatar to ship; mark seated; set local avatar transform/visibility.
4. Set `onFoot = false`; clear Kinetic Field/flight velocity and thrust; set grounded true and reset vertical movement.
5. Clear buggy mode and reset landing state to idle.
6. Position/orient ship for launch and zero spacecraft velocity.
7. Clear keys and update boarding/camera/mobile/landing UI.

This is not a camera or locomotion-only operation: it changes scene parenting, ship transform, spacecraft motion, landing lifecycle, and presentation.

### Disembarking spacecraft

Defined by `disembark()` in `src/movement/surface-and-actors.js:770+`.

Precondition: landed ship, not already on foot, and valid avatar/ship.

The port, Last Stop, Solar Commons, and planetary-pad branches each establish their own parent/position and gravity frame, then set player up/heading/flight-forward vectors, grounded/vertical state, camera pose/mode, UI, and finally on-foot/avatar state. They also clear Kinetic Field velocity and input. The branches are intentionally not identical: the port branch hides the camera button, while the other branches show it.

Do not collapse these branches into a generic spawn transition without retaining destination-specific transforms, station flags, gravity orientation, UI differences, and statement ordering.

### Kinetic Field takeoff

Defined inside `updateOnFoot()` in `src/movement/kinetic-field-and-flight.js:145-190`.

Takeoff occurs only while on foot, grounded, and Space is pressed. Station-interior launch gates are checked first. On successful takeoff:
1. Clear the previous support frame.
2. Set `playerInSpaceFlight = true` and `playerGrounded = false`.
3. Derive flight-forward from current heading plus the current up vector.
4. Zero flight velocity and reset touch-flight input channels.
5. Set Kinetic Field status.

The same on-foot update immediately dispatches to `updateKineticFieldFlight()` when flight mode is active.

### Kinetic Field flight and landing

Defined by `updateKineticFieldFlight()` in `src/movement/kinetic-field-and-flight.js:10+`.

Each frame:
1. Determine nearby planetary body and query the shared gravity field.
2. Transport flight-forward when the gravity-up frame changes.
3. Update `playerUp` from the authoritative gravity field/body.
4. Apply yaw/pitch to flight-forward and compute translation using the same shared solid-movement resolver.
5. Detect structural, station, or planetary support.
6. On landing, derive surface heading from flight-forward, set grounded, reset vertical/flight velocity, update/clear support frame, then clear flight mode and touch-flight inputs.
7. Reorient avatar and update status/readouts.

The transition is therefore coupled to WorldService's gravity queries, the shared solid resolver, support-frame capture, and avatar orientation. Do not implement a second gravity or collision path.

### Walking, jumping, falling, and support

The grounded/airborne logic is inside `updateOnFoot()` in `src/movement/kinetic-field-and-flight.js:210-315`.

- Station interiors use a local fixed-deck walking frame and clear planetary support-frame state.
- Planetary walking carries the actor with moving support, samples current surface/support, and remembers or clears support frames.
- Losing support changes grounded state and initializes vertical height/speed.
- Jumping clears support, sets jump speed, and marks airborne.
- Walking uses `resolveCharacterWalkStep()`; airborne horizontal movement and vertical correction use `resolveSolidMovement()`.
- Landing updates grounded state, actor position/up, and support frame.
- Heading is projected back onto the plane perpendicular to current up before avatar orientation is updated.

The support-frame storage is declared in `src/core/physics.js`, while capture/reset/carry helpers are in `src/movement/surface-and-actors.js`. Carrying a moving support can itself mutate player up/heading.

### Gravity-frame carry

Defined by `advanceAstronomy()` in `src/core/world-registry.js:450-495`, called before the primary movement branch each frame.

When the player is on foot and not in Kinetic Field flight, the function selects the current planet, moon, or station support root, records the player's local position and old orientation, advances orbital/body rotations, then restores the player's world position and rotates `playerUp`, `playerHeading`, and `playerFlightForward` by the support frame's quaternion delta. It then reorients the avatar.

This is a critical cross-domain dependency: the world/orbit update mutates locomotion orientation before the movement controller runs.

### Maritime vehicle transitions

Defined in `src/vehicles/spacecraft.js:77-101`.

Boat/jetski driving, boarding, and leaving the helm manipulate player transforms, up/heading vectors, grounded/flight flags, visibility, station roots, and camera transforms. Some paths do not run the same full reset sequence as spacecraft disembark. Treat these as separate vehicle lifecycle contracts; do not assume they are equivalent to buggy or spacecraft boarding.

### Buggy transitions

Defined by `toggleBuggy()` / `exitBuggy()` in `src/movement/surface-and-actors.js:974-1008`.

Entering buggy mode hides the avatar and changes the primary update-loop branch to `updateBuggy()`. Exiting places the avatar beside the buggy, samples surface up, derives heading from vehicle orientation, copies flight-forward, and restores avatar/camera/UI state. The exit path is a vehicle-to-on-foot orientation reset and should remain coupled to surface sampling.

## Ownership conclusion

There is no safe single locomotion owner to extract yet:

- mode flags are changed by movement, spacecraft, maritime vehicle, initialization, and character API lifecycle code;
- grounded/support state is shared with the authoritative collision/support implementation;
- orientation vectors are mutated by surface movement, Kinetic Field flight, vehicle transitions, character API operations, and world/orbit gravity-frame carry;
- the frame loop owns the order that makes these mutations coherent.

Keep the existing shared physics/world registry and lifecycle functions authoritative. Do not create a parallel locomotion state store, broad mutable PlayerService, or duplicate support/gravity resolver. A future seam should be extracted only around one transition whose preconditions, full side effects, and callers can be migrated together.

## Validation status

Static source audit only. No runtime or gameplay behavior was tested by this document. Full concatenated-bundle syntax verification and CyTube smoke/gameplay testing remain outstanding.
