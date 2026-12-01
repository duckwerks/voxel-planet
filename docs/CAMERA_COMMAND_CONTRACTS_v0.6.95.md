# Kepler Reach v0.6.95 — Camera Command Contracts

**Branch:** `modularization/v0.6.95`  
**Audit type:** Static lifecycle and side-effect map  
**Gameplay code modified:** No

## Why this audit exists

The camera state audit found that camera mode and camera pose are changed by lifecycle operations, not only by camera controls. This document records the current command contracts so a future facade does not accidentally separate camera changes from the game-state changes that make them valid.

## Existing commands and side effects

### `recenterCamera()`

**Defined in:** `src/ui/equipment-and-keyboard.js`

**Writes:**
- `cameraYaw = 0`
- `cameraPitch = 0.32`
- `flightCameraYaw = 0`
- `flightCameraPitch = 0.18`
- clears `lookInputX/Y`
- clears `touchFlightYaw/Pitch/Thrust/Strafe`

**Does not:**
- change `cameraMode`;
- update avatar visibility;
- update camera button labels or HUD;
- directly reposition the camera.

It is a pose/input reset primitive, not a complete camera transition.

### `toggleCameraMode()`

**Defined in:** `src/ui/equipment-and-keyboard.js`

**Precondition:** returns without action when `!onFoot && (!ship || buggyMode)`.

**Writes / side effects:**
- toggles `cameraMode`;
- changes `playerAvatar.visible` based on on-foot, buggy, and third-person state;
- updates camera button text, title, and accessible label;
- updates status text;
- calls `updateEquipmentHUD()`.

This is a user-facing command with presentation and avatar-visibility side effects. A future CameraService command must preserve all of them or explicitly delegate to the same operations.

### `returnHome()`

**Defined in:** `src/movement/flight-state.js`

Camera-related side effects:
- sets `cameraMode = "third"`;
- calls `recenterCamera()`;
- updates camera button text;
- restores look-pad/mobile visibility;
- resets ship camera transform and camera up/position/look-at;
- clears keys.

It also changes landing, station-interior, surface-body, on-foot, buggy, avatar, ship, landing-button, and spacecraft velocity state. It is a cross-domain lifecycle operation and must not be moved into CameraService.

### `disembark()` and surface/station transitions

**Defined in:** `src/movement/surface-and-actors.js`

The disembark branches for the offshore port, Last Stop, Solar Commons, and planetary landing:
- establish the correct player parent/position and local gravity/orientation frame;
- reset grounded/vertical movement state;
- call `recenterCamera()`;
- set `cameraMode = "third"`;
- update camera button visibility/text;
- restore look-pad/mobile controls;
- reset movement keys and, where applicable, flight/equipment state;
- show the avatar and update ship/landing UI.

These branches share a repeated camera transition pattern but differ in destination transforms and station/body state. They are not interchangeable camera-only commands.

### Pointer-look handlers

**Defined in:** `src/runtime/initialize.js`

The renderer pointer handler selects one of two input channels:
- Kinetic Field flight updates `flightCameraYaw/Pitch`;
- other on-foot pointer-look updates `cameraYaw/Pitch`.

This is input accumulation. The movement frame subsequently interprets those values according to the active locomotion/camera mode. Do not move pointer listeners into CameraService as part of a state facade.

## Proposed command boundary — not implemented

A safe future interface could expose only two camera-local operations:
- `recenter()` delegating to the existing `recenterCamera()`;
- `toggleMode()` delegating to the existing `toggleCameraMode()`.

However, because `toggleCameraMode()` currently owns UI, HUD, and avatar-visibility effects, this facade would be a command router, not an independent camera subsystem. Lifecycle transitions such as `returnHome()` and `disembark()` should continue to orchestrate their own cross-domain state and call the existing camera-local primitive.

Before implementing this command boundary:
1. Verify whether all direct camera-mode assignments in lifecycle code are paired with the expected UI synchronization.
2. Identify any callers of `recenterCamera()` outside the known lifecycle paths.
3. Decide whether UI/HUD updates remain part of `toggleCameraMode()` or are delegated to a presentation adapter.
4. Preserve the current command precondition and exact ordering of avatar/UI changes.

## Recommendation

Do not move camera state or lifecycle code. The read-only `CameraService` is currently the correct boundary. A command facade is a possible next step only after all direct camera-mode assignments and recenter callers have been exhaustively inventoried. Then proceed to player locomotion state ownership.

## Validation status

This is a source-level audit only. It does not establish runtime correctness. The current modularization branch still requires a full concatenated-bundle build/syntax check and CyTube smoke testing.
