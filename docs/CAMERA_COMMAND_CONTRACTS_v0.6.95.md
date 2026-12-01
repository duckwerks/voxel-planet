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


## Exhaustive call-site and assignment inventory

The ordered manifest's 30 source fragments were searched for direct cameraMode assignments and every reference to recenterCamera() and toggleCameraMode(). The inventory below is complete for this branch snapshot.

### Direct cameraMode writes

| Location | Write | Context |
|---|---|---|
| src/core/physics.js:435 | declaration as "third" | Initial camera state |
| src/ui/equipment-and-keyboard.js:433 | toggles first/third | Existing user command |
| src/movement/flight-state.js:21 | sets "third" | returnHome(); also recenters, resets ship/player lifecycle, and synchronizes cockpit controls |
| src/movement/surface-and-actors.js:776 | sets "third" | Port l'Astrolabe disembark; hides camera button in this branch |
| src/movement/surface-and-actors.js:793 | sets "third" | Last Stop disembark |
| src/movement/surface-and-actors.js:813 | sets "third" | Solar Commons disembark |
| src/movement/surface-and-actors.js:844 | sets "third" | Planetary landing-pad disembark |
| src/runtime/initialize.js:175 | sets "third" | Initial scene/camera setup |

The initialization write is followed by initial camera positioning/look-at. The lifecycle writes are not all presentation-identical: the port branch deliberately hides the camera button, while the other disembark branches show and label it. Therefore these assignments cannot be replaced with a generic camera transition without preserving branch-specific UI behavior and statement order.

### recenterCamera() call sites

| Location | Caller / trigger | Role |
|---|---|---|
| src/ui/mobile-controls.js:196 | Recenter button click | Direct user command |
| src/agents/action-registry.js:111 | recenter_camera action | Agent/script command |
| src/agents/character-and-ecology-api.js:36 | finishOnFootEntry() | Character API lifecycle helper |
| src/movement/flight-state.js:21 | returnHome() | Cross-domain lifecycle transition |
| src/movement/surface-and-actors.js:776 | Port disembark | Cross-domain lifecycle transition |
| src/movement/surface-and-actors.js:793 | Last Stop disembark | Cross-domain lifecycle transition |
| src/movement/surface-and-actors.js:813 | Solar Commons disembark | Cross-domain lifecycle transition |
| src/movement/surface-and-actors.js:844 | Planetary disembark | Cross-domain lifecycle transition |

The definition remains at src/ui/equipment-and-keyboard.js:430.

### toggleCameraMode() call sites

| Location | Caller / trigger | Role |
|---|---|---|
| src/ui/mobile-controls.js:200 | Camera button click | Direct user command |
| src/ui/equipment-and-keyboard.js:476 | V key | Keyboard command |
| src/agents/action-registry.js:104 | toggle_view action | Agent/script command |
| src/agents/action-registry.js:109 | set_view action | Agent/script command; invokes toggle only when requested mode differs |

The definition remains at src/ui/equipment-and-keyboard.js:431. The set_view action delegates to the toggle and returns the resulting mode; it does not independently assign camera state.

## Boundary decision after complete inventory

Keep CameraService read-only. The inventory confirms that:
- recentering is already shared by touch UI, agent actions, character-entry code, and multiple lifecycle transitions;
- toggling is already shared by touch UI, keyboard input, and agent actions;
- direct mode assignments belong to initialization and destination/vehicle lifecycle orchestration, with branch-specific UI differences;
- the command implementations themselves still own avatar visibility, button accessibility labels, status text, and equipment-HUD refresh.

Adding CameraService.recenter() and CameraService.toggleMode() now would be a thin alias over the existing functions, while lifecycle code would still need direct access to mode state and presentation. It would create a second route to the same commands without yet removing a meaningful dependency. Revisit only when a presentation adapter and lifecycle transition contract can be extracted together without changing ordering or behavior.

## Validation note

This inventory is a static source audit of all 30 manifest fragments. It does not prove that the browser event paths or camera behavior work at runtime. Bundle syntax verification and CyTube smoke testing remain outstanding.
