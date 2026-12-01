  // ============================================================
  // HAVEN SURFACE MOVEMENT
  // Ground height is sampled from the same deterministic terrain
  // profile used to build the visible planet mesh.
  // ============================================================

  function sampleSurface(worldPosition) {
    return ActorSupportQueryService.sampleSurface(worldPosition);
  }




  function registerWalkableSurface(mesh, id) {
    if (!mesh || !mesh.isObject3D) throw new Error("A walkable support must be a Three.js Object3D.");
    mesh.userData = mesh.userData || {};
    mesh.userData.krWalkableSurface = String(id || mesh.name || ("support-" + walkableSurfaces.length));
    if (!walkableSurfaces.includes(mesh)) walkableSurfaces.push(mesh);
    // Reuse an existing collider/structure identity when this same mesh is
    // already published; a support role must not create a second world entity.
    const worldId=worldObjectIds.get(mesh)||mesh.userData.krWorldId||("support:"+mesh.userData.krWalkableSurface);
    WorldService.registerEntity(mesh,{id:worldId,kind:"support-surface",tags:["support","walkable"],persistence:"session"});
    mesh.userData.krWorldId=worldId;
    return mesh.userData.krWalkableSurface;
  }
  function sampleFootSupport(worldPosition, up, options) {
    return ActorSupportQueryService.sampleFootSupport(worldPosition, up, options);
  }


  function resolveFootSupportStep(fromPosition, desiredPosition, up) {
    const movement = desiredPosition.clone().sub(fromPosition), distance = movement.length();
    if (distance < 1e-6) return sampleFootSupport(fromPosition, up);
    const steps = Math.max(1, Math.ceil(distance / PLAYER_CAPSULE.maxSubstepDistance));
    let accepted = sampleFootSupport(fromPosition, up, {maxRise:0.55,maxDrop:1.25});
    if (!accepted) return null;
    for (let i=1;i<=steps;i++) {
      const candidate = fromPosition.clone().addScaledVector(movement, i/steps);
      const support = sampleFootSupport(candidate, up, {
        maxRise:0.55,maxDrop:MAX_GROUNDED_STEP_DOWN,
        preferredSupportObject:accepted.supportObject || null
      });
      if (!support) return null;
      if (support.slopeDegrees >= PLAYER_CAPSULE.verticalWallThresholdDegrees) break;
      accepted = support;
    }
    return accepted;
  }

  // Shared grounded-walking interface for every environment. Each frame supplies
  // its own support provider: registered/terrain support for planetary surfaces,
  // or a local fixed-deck frame for station and vehicle interiors. Collision and
  // the returned movement result are common; environment-specific boundaries
  // remain with the owning frame.
  function clearPlayerSupportFrame() {
    playerSupportFrame = null;
  }

  function rememberPlayerSupport(support) {
    if (!support || !support.supportObject || !support.supportLocalPoint || !support.supportWorldMatrix) {
      clearPlayerSupportFrame();
      return;
    }
    // The built-in explorer now uses the same captured-frame representation
    // exposed to external characters, creatures, vehicles and LLM controllers.
    playerSupportFrame = captureSupportFrame(support.supportObject);
  }

  function carryPlayerWithMovingSupport() {
    if (!playerGrounded || !playerSupportFrame || !playerAvatar) return;
    const result = carryActorWithSupport(playerAvatar, playerSupportFrame, {
      up: playerUp,
      forward: playerHeading
    });
    if (!result.carried) {
      clearPlayerSupportFrame();
      return;
    }
    if (result.up) playerUp.fromArray(result.up).normalize();
    if (result.forward) {
      playerHeading.fromArray(result.forward);
      playerHeading.addScaledVector(playerUp, -playerHeading.dot(playerUp)).normalize();
    }
  }

  function resolveCharacterWalkStep(fromPosition, desiredPosition, up, options) {
    options = options || {};
    const frameUp = up && up.isVector3 ? up.clone().normalize() : new THREE.Vector3(0,1,0);
    if (options.supportMode === "surface") {
      const support = resolveFootSupportStep(fromPosition, desiredPosition, frameUp);
      if (!support) {
        return {position:desiredPosition.clone(),up:frameUp,grounded:false,support:null};
      }
      const directPosition = resolveSolidMovement(fromPosition, support.position, support.up);
      let collisionSafe = directPosition;
      const rise = support.position.clone().sub(fromPosition).dot(frameUp);
      const directError = directPosition.distanceTo(support.position);

      // A short vertical face can block the direct diagonal path even when a
      // valid, reachable support surface exists on top. Try a collision-tested
      // stair-step path: lift, traverse, then settle onto the sampled support.
      // The same solid resolver checks the lift and overhead clearance.
      if (rise > 0.08 && rise <= 0.55 && directError > 0.12) {
        solidCollisionStats.stepUpAttempts++;
        const lift = rise + 0.08;
        const raisedStartTarget = fromPosition.clone().addScaledVector(frameUp,lift);
        const raisedStart = resolveSolidMovement(fromPosition,raisedStartTarget,frameUp);
        if (raisedStart.distanceTo(raisedStartTarget) <= 0.08) {
          const raisedEndTarget = support.position.clone().addScaledVector(frameUp,lift);
          const raisedEnd = resolveSolidMovement(raisedStart,raisedEndTarget,frameUp);
          if (raisedEnd.distanceTo(raisedEndTarget) <= 0.16) {
            const steppedDown = resolveSolidMovement(raisedEnd,support.position,frameUp);
            const stepSupport = sampleFootSupport(steppedDown,support.up,{maxRise:0.18,maxDrop:0.22});
            if (stepSupport && steppedDown.distanceTo(stepSupport.position) <= 0.22) {
              solidCollisionStats.stepUpSuccesses++;
              collisionSafe = stepSupport.position.clone();
            }
          }
        }
      }

      const settled = sampleFootSupport(collisionSafe, support.up, {
        maxRise:0.55,maxDrop:MAX_GROUNDED_STEP_DOWN,
        preferredSupportObject:support.supportObject || null
      }) || support;
      return {position:settled.position.clone(),up:settled.up.clone(),grounded:true,support:settled};
    }
    return {
      position:resolveSolidMovement(fromPosition, desiredPosition, frameUp),
      up:frameUp,
      grounded:true,
      support:null
    };
  }

  function createOnFootAvatar() {
    return CharacterAvatarFactoryService.createOnFootAvatar();
  }


  async function selectExplorerCharacter(characterId){
    return CharacterSelectionService.selectExplorerCharacter(characterId);
  }

  // Character animation is delegated to its provisional visual service.


  function orientAvatar() {
    return CharacterOrientationService.orientAvatar();
  }

  function disembark() {
    if (landingState !== "landed" || onFoot || !playerAvatar || !ship) return;
    if(activeLandingBody==="port"&&havenPortRoot){
      stationInteriorMode=true;stationWalkRoot=havenPortRoot;activeSurfaceBody="haven";maritimeOnBoat=false;maritimeDriving=false;
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();playerAvatar.position.copy(havenPortRoot.localToWorld(new THREE.Vector3(0,3.15,17)));
      const q=havenPortRoot.getWorldQuaternion(new THREE.Quaternion());playerUp.set(0,1,0).applyQuaternion(q).normalize();playerHeading.set(0,0,-1).applyQuaternion(q).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";if(cameraButton)cameraButton.style.display="none";
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("L'ASTROLABE // EQUATORIAL OFFSHORE SPACEPORT");showModeHint("L'ASTROLABE  //  MARINA & SPACEPORT");return;
    }


    // v0.4.06: Last Stop home-dock touchdown transitions into the station walking frame.
    if(activeLandingBody==="last"&&lastStopDinerRef){
      stationInteriorMode=true;stationWalkRoot=lastStopDinerRef;activeSurfaceBody="haven";
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
      playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
      playerAvatar.position.copy(lastStopDinerRef.localToWorld(new THREE.Vector3(82,5.9,12)));
      const lsQ=lastStopDinerRef.getWorldQuaternion(new THREE.Quaternion());
      playerUp.set(0,1,0).applyQuaternion(lsQ).normalize();
      playerHeading.set(0,0,-1).applyQuaternion(lsQ).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";
      if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
      orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
      clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";
      if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("ON FOOT // THE LAST STOP SPACE DOCK");showModeHint("THE LAST STOP  //  SPACE DOCK");return;
    }

    // Solar Commons touchdown transitions directly into the station walking frame.
    if(activeLandingBody==="solar"&&solarHabitatStation){
      stationInteriorMode=true;stationWalkRoot=solarHabitatStation;activeSurfaceBody="haven";
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
      playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
      playerAvatar.position.copy(solarHabitatStation.localToWorld(new THREE.Vector3(112,5.9,-18)));
      const stationQ=solarHabitatStation.getWorldQuaternion(new THREE.Quaternion());
      playerUp.set(0,1,0).applyQuaternion(stationQ).normalize();
      playerHeading.set(0,0,-1).applyQuaternion(stationQ).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";
      if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
      orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
      clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";
      if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("ON FOOT // SOLAR COMMONS ORBITAL DOCK");showModeHint("SOLAR COMMONS  //  ORBITAL DOCK");return;
    }
    stationInteriorMode = false;stationWalkRoot=null;
    activeSurfaceBody = activeLandingBody;
    const padWorld = landingMarker.getWorldPosition(new THREE.Vector3());
    const padUp = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();

    // Step off the pad toward its local right-hand side.
    const padRight = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
    const spawn = padWorld.clone().addScaledVector(padRight, 12);
    const surface = sampleSurface(spawn);

    if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
    playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
    playerAvatar.position.copy(surface.position);
    playerUp.copy(surface.up);
    playerGrounded = true;
    playerVerticalSpeed = 0;
    playerAirHeight = 0;
    recenterCamera();cameraMode="third";
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
    if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}

    // Face away from the ship, projected onto the local tangent plane.
    playerHeading.copy(padRight).addScaledVector(playerUp, -padRight.dot(playerUp)).normalize();
    playerFlightForward.copy(playerHeading);
    orientAvatar();

    onFoot = true;
    avatarIsWalking = false;
    playerAvatar.visible = true;
    ship.visible = true;
    explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
    clearKeys();
    createPracticeTargets();

    if (disembarkButton) disembarkButton.style.display = "none";
    if (boardShipButton) boardShipButton.style.display = "block";
    try { clearMoveKeys(); releaseMoveStick(); syncControlChrome(); } catch(_){}
    if (landingButton) landingButton.style.display = "none";
    if (navLabel) navLabel.style.display = "none";
    if (approachLine) approachLine.visible = false;

    const bodyName=activeSurfaceBody==="moon"?"LUNA":"HAVEN";
    if(activeSurfaceBody==="moon"){
      setStatus("LUNA MINE // ORANGE SIGN BY THE PAD // SHOOT THE ROCKS");
      showModeHint("LUNA MINE  //  SHOOT GOLDEN ROCKS FOR ORE");
      try { if(!lunaMineRoot) installLunaMineField(); } catch(err){ console.warn(err); }
    } else {
      setStatus("ON FOOT // "+bodyName+" SURFACE // FLY TO LUNA FOR THE MINE");
      showModeHint("ON FOOT  //  "+bodyName+" SURFACE");
      try { spawnPadMineAsteroid(true); } catch (err) { console.warn("[Kepler Reach] voxel spawn failed", err); }
    }
  }

  function boardShip() {
    if (!onFoot || !playerAvatar || !ship) return;

    const padWorld = landingMarker.getWorldPosition(new THREE.Vector3());
    let padUp = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();

    const distanceToPad = playerAvatar.position.distanceTo(padWorld);
    const distanceToShip = playerAvatar.position.distanceTo(ship.position);
    const distance = Math.min(distanceToPad, distanceToShip);
    if (distance > 36) {
      setStatus("SHIP OUT OF REACH // WALK BACK TO THE LANDING PAD");
      return;
    }

    // v0.4.06: a ship that was left parked in place (the home dock at game start, or after
    // a manual stop) launches from where it sits instead of teleporting to the last landing pad.
    const launchInPlace = landingState !== "landed" && distanceToShip <= 36;

    // Boarding is also the launch transition. Leaving landingState as
    // "landed" keeps updateFlight() in its stationary touchdown branch.
    // Reset that state and stage the ship clear of Haven's surface.
    setShipParked(false);
    ship.visible = true;
    ship.attach(playerAvatar);
    playerSeatedInShip=true;
    VehicleOccupancyPublicationService.refresh();
    playerAvatar.position.set(-0.88,-0.72,-2.68);
    playerAvatar.rotation.set(0,0,0);
    playerAvatar.visible = true;
    onFoot = false;
    explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);keys.space=false;
    playerGrounded = true;
    playerVerticalSpeed = 0;
    playerAirHeight = 0;
    buggyMode = false;
    landingState = "idle";
    if (launchInPlace) {
      padUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion())).normalize();
      ship.position.addScaledVector(padUp, 4);
    } else {
      ship.position.copy(landingDestination).addScaledVector(padUp, 10);
      ship.quaternion.copy(landingQuaternion);
    }
    velocity.x = velocity.y = velocity.z = 0;
    clearKeys();

    if (boardShipButton) boardShipButton.style.display = "none";
    if (cameraButton) { cameraButton.style.display = "block"; cameraButton.textContent = cameraMode === "first" ? "VIEW: CHASE" : "VIEW: COCKPIT"; }
    if (mobile) mobile.style.display = "block";
    if (lookPad) lookPad.style.display = "grid";
    // Disembark is only available after the next confirmed touchdown.
    if (disembarkButton) disembarkButton.style.display = "none";
    if (landingButton) {
      landingButton.style.display = "block";
      landingButton.textContent = "LANDING ASSIST";
      landingButton.disabled = false;
      landingButton.style.opacity = "1";
    }
    if (approachLine) approachLine.visible = true;

    // Start with a small outward impulse so the ship visibly clears
    // the landing pad; normal W/A/D/Q/E flight controls take over.
    velocity.x = padUp.x * 9;
    velocity.y = padUp.y * 9;
    velocity.z = padUp.z * 9;

    camera.up.set(0, 1, 0);
    camera.position.copy(ship.position).addScaledVector(padUp, 12);
    lookTarget.copy(ship.position).addScaledVector(padUp, 4);
    camera.lookAt(lookTarget);
    setStatus((launchInPlace?"ABOARD // LAUNCHED FROM PARKED POSITION":"BACK ABOARD // "+(activeLandingBody==="last"?"THE LAST STOP":activeLandingBody==="solar"?"SOLAR COMMONS":activeSurfaceBody==="moon"?"LUNA":"HAVEN")+" LANDING SITE"));
    showModeHint("SPACECRAFT  //  FLIGHT CONTROLS");
  }


  function addVehicleOccupant(spec){return !!(havenBuggy&&havenBuggy.userData.addOccupant&&havenBuggy.userData.addOccupant(spec));}
  function removeVehicleOccupant(id){return !!(havenBuggy&&havenBuggy.userData.removeOccupant&&havenBuggy.userData.removeOccupant(id));}

  function openWildlifeHabitat(){
    if(faunaReleased||!onFoot||!playerAvatar||!habitatGate)return;
    const gatePos=habitatGate.getWorldPosition(new THREE.Vector3());
    if(playerAvatar.position.distanceTo(gatePos)>28){setStatus("WILDLIFE RESERVE GATE // WALK CLOSER");return;}
    faunaReleased=true;faunaReleaseTime=performance.now()*0.001;habitatGateOpen=true;
    if(habitatGateButton){
      habitatGateButton.textContent="WILDLIFE RELEASED";
      habitatGateButton.disabled=true;
      habitatGateButton.style.opacity="0.72";
      // The release confirmation is temporary; the habitat remains open.
      setTimeout(()=>{if(habitatGateButton)habitatGateButton.style.display="none";},5000);
    }
    setStatus("HABITAT GATES OPEN // GRAZERS ARE EXPLORING HAVEN");
  }

  function toggleBuggy() {
    if (buggyMode) { exitBuggy(); return; }
    if (!onFoot || !playerAvatar || !havenBuggy) return;
    const p=havenBuggy.getWorldPosition(new THREE.Vector3());
    if (playerAvatar.position.distanceTo(p)>13) { setStatus("ROVER TOO FAR // WALK CLOSER"); return; }
    buggyMode=true; buggySpeed=0; avatarIsWalking=false; playerAvatar.visible=false;
    addVehicleOccupant({id:"local-driver",type:"player",label:"You",slot:"driver"});
    VehicleOccupancyPublicationService.refresh();
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: CHASE CAMERA";}if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    buggyInteractButton.textContent="EXIT MOON BUGGY"; buggyInteractButton.style.display="block";
    if (boardShipButton) boardShipButton.style.display="none";
    clearKeys(); setStatus("LUNA UTILITY ROVER // W A S D TO DRIVE");
    showModeHint("LUNA UTILITY ROVER  //  W A S D TO DRIVE");
  }

  function exitBuggy() {
    if (!buggyMode || !havenBuggy || !playerAvatar) return;
    removeVehicleOccupant("local-driver");
    const q=havenBuggy.getWorldQuaternion(new THREE.Quaternion());
    const p=havenBuggy.getWorldPosition(new THREE.Vector3());
    const right=new THREE.Vector3(1,0,0).applyQuaternion(q).normalize();
    const surface=sampleSurface(p.addScaledVector(right,3.8));
    playerAvatar.position.copy(surface.position); playerUp.copy(surface.up);
    const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(q);
    playerHeading.copy(fwd).addScaledVector(playerUp,-fwd.dot(playerUp)).normalize();
    playerFlightForward.copy(playerHeading);
    orientAvatar(); buggyMode=false; buggySpeed=0; avatarIsWalking=false; playerAvatar.visible=cameraMode==="third";
    // Publish after the local mode and seat ledger both represent an exited player.
    VehicleOccupancyPublicationService.refresh();
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent=cameraMode==="first"?"VIEW: FIRST PERSON":"VIEW: THIRD PERSON";}if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    buggyInteractButton.style.display="none"; if(boardShipButton)boardShipButton.style.display="block";
    const bodyName=activeSurfaceBody==="moon"?"LUNA":"HAVEN";
    clearKeys(); try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    setStatus("ON FOOT // "+bodyName+" SURFACE");
    showModeHint("ON FOOT  //  "+bodyName+" SURFACE");
  }

  function updateBuggy(delta) {
    if (!buggyMode || !havenBuggy) return;
    // labels: syncControlChrome()
    const steer=(keys.a?1:0)-(keys.d?1:0), throttle=(keys.w?1:0)-(keys.s?1:0);
    cameraYaw -= lookInputX * 1.45 * delta;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch - lookInputY * 1.0 * delta, -0.18, 0.72);
    buggyHeading += steer*1.35*delta*(buggySpeed<0?-1:1);
    buggySpeed += (throttle*13-buggySpeed)*Math.min(1,(throttle?8.5:3.2)*delta);
    const upAxis=new THREE.Vector3(0,1,0);
    const yaw=new THREE.Quaternion().setFromAxisAngle(upAxis,buggyHeading);
    const pos=havenBuggy.position.clone(), normal=pos.clone().normalize();
    const surfaceQ=new THREE.Quaternion().setFromUnitVectors(upAxis,normal);
    const forwardLocal=new THREE.Vector3(0,0,-1).applyQuaternion(yaw).applyQuaternion(surfaceQ);
    const candidate=pos.addScaledVector(forwardLocal,buggySpeed*delta), nextNormal=candidate.clone().normalize();
    const terrain=moonTerrainProfile(nextNormal.x,nextNormal.y,nextNormal.z);
    nextNormal.multiplyScalar(CONFIG.moonRadius+terrain.elevation+0.95);
    // Keep radial terrain following, but route rover movement through shared
    // solid collision and world-boundary handling; ignore its own meshes.
    moonWorld.updateWorldMatrix(true,false);
    const fromWorld=moonWorld.localToWorld(pos.clone()),targetWorld=moonWorld.localToWorld(nextNormal.clone());
    const roverUp=fromWorld.clone().sub(moonWorld.getWorldPosition(new THREE.Vector3())).normalize();
    const resolved=PhysicalActorMovementService.resolveStep({from:fromWorld.toArray(),to:targetWorld.toArray(),up:roverUp.toArray(),
      radius:BUGGY_COLLISION_RADIUS,height:2.2,maxSubstepDistance:0.3,exclude:[havenBuggy]});
    const resolvedLocal=moonWorld.worldToLocal(new THREE.Vector3(...resolved.position)),resolvedNormal=resolvedLocal.clone().normalize();
    const resolvedTerrain=moonTerrainProfile(resolvedNormal.x,resolvedNormal.y,resolvedNormal.z);
    resolvedLocal.copy(resolvedNormal).multiplyScalar(CONFIG.moonRadius+resolvedTerrain.elevation+0.95);
    havenBuggy.position.copy(resolvedLocal);
    const nextQ=new THREE.Quaternion().setFromUnitVectors(upAxis,nextNormal.clone().normalize());
    havenBuggy.quaternion.copy(nextQ).multiply(yaw);
    for(const wheel of buggyWheels) wheel.rotation.x-=buggySpeed*delta/0.57;
    const worldPos=havenBuggy.getWorldPosition(new THREE.Vector3()), worldQ=havenBuggy.getWorldQuaternion(new THREE.Quaternion());
    const worldUp=new THREE.Vector3(0,1,0).applyQuaternion(worldQ).normalize();
    const worldForward=new THREE.Vector3(0,0,-1).applyQuaternion(worldQ).normalize();
    camera.up.copy(worldUp);
    if(cameraMode==="first"){
      const eye=worldPos.clone().addScaledVector(worldUp,2.15).addScaledVector(worldForward,0.25);
      const viewForward=worldForward.clone().applyAxisAngle(worldUp,cameraYaw);
      viewForward.addScaledVector(worldUp,Math.tan(cameraPitch-0.32)*0.65).normalize();
      camera.position.copy(eye);
      camera.lookAt(eye.clone().addScaledVector(viewForward,12));
      if(cameraButton)cameraButton.textContent="VIEW: DRIVER POV";
    }else{
      const back=worldForward.clone().negate().applyAxisAngle(worldUp,cameraYaw);
      const desired=worldPos.clone().addScaledVector(back,8.5*Math.cos(cameraPitch)).addScaledVector(worldUp,8.5*Math.sin(cameraPitch));
      const buggyTarget=worldPos.clone().addScaledVector(worldUp,1.4);
      desired.copy(resolveCameraSafe(buggyTarget,desired,[havenBuggy,playerAvatar],{minDist:2.5}));
      camera.position.lerp(desired,1-Math.pow(0.00008,delta));
      camera.lookAt(worldPos.clone().addScaledVector(worldUp,1.4).addScaledVector(worldForward,2.2));
      if(cameraButton)cameraButton.textContent="VIEW: CHASE CAMERA";
    }
    const speed=document.getElementById("kr-speed"), loc=document.getElementById("kr-location"), phase=document.getElementById("kr-phase");
    if(speed)speed.textContent="ROVER SPEED: "+Math.abs(buggySpeed).toFixed(1);
    if(loc)loc.textContent="LOCATION: LUNA // UTILITY ROVER";
    if(phase)phase.textContent="MODE: SURFACE VEHICLE";
  }

  function updateAmbientFauna(time) {
    FaunaBehaviorService.update(time);
    for(const leaf of habitatGateLeaves){
      const target=habitatGateOpen?leaf.side*1.12:0;
      leaf.hinge.rotation.y+=(target-leaf.hinge.rotation.y)*0.09;
    }
  }


  // Compatibility entry point for the public ecology API.
  function getFaunaState(options={}) {
    return FaunaBehaviorService.getFaunaState(options);
  }



