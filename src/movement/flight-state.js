  // ============================================================
  // FLIGHT PHYSICS
  // ============================================================

  // Three.js vectors are created only after the module has loaded.
  let forward = null;
  let cameraOffset = null;
  let desiredCamera = null;
  let shipChaseHeading = null;
  let lookTarget = null;
  let planetCenter = null;

  function returnHome() {
    if (!ship || !camera || !planetCenter) return;
    if (shipParked) setShipParked(false);
    landingState = "idle";
    stationInteriorMode = false;
    activeSurfaceBody="haven"; activeLandingBody="haven";
    if(havenLandingMarker)landingMarker=havenLandingMarker;
    onFoot = false;
    // Match the playable v0.6.96 behavior: Home returns to the RV as its pilot,
    // not as an unseated avatar hidden beside the ship.
    playerSeatedInShip = true;
    playerInSpaceFlight = false;
    explorerEquipment.thrusting = false;
    if (playerFlightVelocity) playerFlightVelocity.set(0, 0, 0);
    keys.space = false;
    cameraMode="third";recenterCamera();if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: COCKPIT";}if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    buggyMode = false; buggySpeed = 0;
    avatarIsWalking = false;
    if (habitatGateButton) habitatGateButton.style.display="none";
    if (buggyInteractButton) buggyInteractButton.style.display = "none";
    if (ship) ship.visible = true;
    if (disembarkButton) disembarkButton.style.display = "none";
    if (boardShipButton) boardShipButton.style.display = "none";
    if (landingButton) landingButton.style.display = "block";
    if (mobile) mobile.style.display = "block";
    if (lookPad) lookPad.style.display = "grid";
    if (landingButton) {
      landingButton.textContent = "LANDING ASSIST";
      landingButton.disabled = true;
      landingButton.style.opacity = "0.48";
    }
    ship.position.set(0, 0, -390);
    ship.rotation.set(0, 0, 0);
    if (playerAvatar) {
      ship.attach(playerAvatar);
      playerAvatar.position.set(-0.88, -0.72, -2.68);
      playerAvatar.rotation.set(0, 0, 0);
      playerAvatar.visible = false;
    }
    VehicleOccupancyPublicationService.refresh();
    velocity.x = 0;
    velocity.y = 0;
    velocity.z = 0;
    camera.up.set(0, 1, 0);
    camera.position.set(0, 17, -345);
    camera.lookAt(0, 0, -435);
    clearKeys();
    setStatus("HOME POSITION RESTORED // HAVEN AHEAD");
  }

