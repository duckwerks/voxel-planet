  // PERSONAL SPACEFLIGHT // TWO-BODY PLANET-TO-PLANET JETPACK
  function getCelestialBodyState(root,radius,profile,position,gravityAtSurface){
    const local=root.worldToLocal(position.clone()),distance=Math.max(.001,local.length()),radial=local.clone().normalize();
    const terrain=profile(radial.x,radial.y,radial.z),terrainRadius=radius+terrain.elevation+AVATAR_SOLE_CLEARANCE;
    const rotation=root.getWorldQuaternion(new THREE.Quaternion()),up=radial.clone().applyQuaternion(rotation).normalize();
    const surfacePosition=root.localToWorld(radial.clone().multiplyScalar(terrainRadius));
    const gravity=gravityAtSurface*Math.pow(terrainRadius/Math.max(distance,terrainRadius),2);
    return {distance,altitude:distance-terrainRadius,up,surfacePosition,gravity};
  }
  function updateKineticFieldFlight(delta){
    if(!playerAvatar||!playerFlightVelocity||!playerInSpaceFlight||!playerFlightForward)return;
    const dt=Math.min(delta,.05);
    const haven=getCelestialBodyState(planetWorld,CONFIG.planetRadius,terrainProfile,playerAvatar.position,BODY_PHYSICS.haven.gravity);
    const luna=getCelestialBodyState(moonWorld,CONFIG.moonRadius,moonTerrainProfile,playerAvatar.position,BODY_PHYSICS.moon.gravity);
    const nearestBody=haven.altitude<=luna.altitude?"haven":"moon",nearest=nearestBody==="haven"?haven:luna;
    const gravityField=queryGravityField(playerAvatar.position);
    const stationDeck=!!(gravityField&&gravityField.kind==="directional");
    const previousGravityUp=playerUp.clone().normalize();
    const gravityUp=gravityField?gravityField.up.clone():nearest.up.clone();
    const gravity=gravityField?gravityField.magnitude:nearest.gravity;
    // Carry the flight attitude into the current gravity frame. Without this
    // transport, the forward vector retains the orientation of the surface
    // where Kinetic Field was last activated, even after entering another field.
    if(previousGravityUp.lengthSq()>1e-8&&previousGravityUp.dot(gravityUp)<0.999999){
      const gravityFrameChange=new THREE.Quaternion().setFromUnitVectors(previousGravityUp,gravityUp);
      playerFlightForward.applyQuaternion(gravityFrameChange).normalize();
    }
    playerUp.copy(gravityUp);
    const yawInput=THREE.MathUtils.clamp(touchFlightYaw+(keys.a?1:0)-(keys.d?1:0),-1,1);
    const pitchInput=THREE.MathUtils.clamp(touchFlightPitch+(keys.w?1:0)-(keys.s?1:0),-1,1);
    playerFlightForward.normalize();
    if(yawInput)playerFlightForward.applyAxisAngle(playerUp,yawInput*2.25*dt);
    let flightRight=playerFlightForward.clone().cross(playerUp);
    if(flightRight.lengthSq()<1e-8)flightRight.copy(playerRight);
    flightRight.normalize();
    if(pitchInput)playerFlightForward.applyAxisAngle(flightRight,pitchInput*1.95*dt);
    playerFlightForward.normalize();
    const translationRight=playerFlightForward.clone().cross(playerUp);
    if(translationRight.lengthSq()<1e-8)translationRight.copy(playerRight);
    translationRight.normalize();
    const precisionForward=THREE.MathUtils.clamp(touchFlightThrust,-1,1);
    const precisionStrafe=THREE.MathUtils.clamp(touchFlightStrafe,-1,1);
    const precisionInput=Math.hypot(precisionForward,precisionStrafe);
    const thrusting=!!keys.space||precisionInput>0.01;
    if(thrusting){
      const translation=new THREE.Vector3();
      if(keys.space){
        translation.addScaledVector(playerFlightForward,24);
        translation.addScaledVector(translationRight,precisionStrafe*8);
      }else{
        translation.addScaledVector(playerFlightForward,precisionForward*8);
        translation.addScaledVector(translationRight,precisionStrafe*8);
        if(translation.lengthSq()>1e-8)translation.normalize().multiplyScalar(8*Math.min(1,precisionInput));
      }
      playerFlightVelocity.copy(translation);
      const from=playerAvatar.position.clone(),desired=from.clone().addScaledVector(translation,dt);
      playerAvatar.position.copy(constrainSolarDomeFlight(from,resolveSolidMovement(from,desired,playerUp)));
    }else{
      const fallSpeed=Math.min(10,Math.max(0,gravity*.8)),down=gravityUp.clone().negate();
      playerFlightVelocity.copy(down).multiplyScalar(fallSpeed);
      const from=playerAvatar.position.clone(),desired=from.clone().addScaledVector(down,fallSpeed*dt);
      playerAvatar.position.copy(constrainSolarDomeFlight(from,resolveSolidMovement(from,desired,playerUp)));
    }
    const h2=getCelestialBodyState(planetWorld,CONFIG.planetRadius,terrainProfile,playerAvatar.position,BODY_PHYSICS.haven.gravity);
    const l2=getCelestialBodyState(moonWorld,CONFIG.moonRadius,moonTerrainProfile,playerAvatar.position,BODY_PHYSICS.moon.gravity);
    let landed=false,landingName="";
    if(solarHabitatStation){solarHabitatStation.updateMatrixWorld(true);const local=solarHabitatStation.worldToLocal(playerAvatar.position.clone()),up=new THREE.Vector3(0,1,0).applyQuaternion(solarHabitatStation.getWorldQuaternion(new THREE.Quaternion()));const inApron=local.x>=46&&local.x<=162&&local.z>=-52&&local.z<=190;if(inApron&&local.y<=7.1&&local.y>=3.5&&playerFlightVelocity.dot(up)<0){local.y=5.9;playerAvatar.position.copy(solarHabitatStation.localToWorld(local));stationInteriorMode=true;stationWalkRoot=solarHabitatStation;playerUp.copy(up);landed=true;landingName="SOLAR COMMONS";}}
    if(!landed&&station){
      station.updateMatrixWorld(true);
      const local=station.worldToLocal(playerAvatar.position.clone());
      const inDiner=local.x>=-41&&local.x<=41&&Math.abs(local.z)<=29;
      const inApron=local.x>=38&&local.x<=154&&Math.abs(local.z)<=47;
      if((inDiner||inApron)&&local.y<=6.9&&local.y>=3.5&&playerFlightVelocity.dot(new THREE.Vector3(0,1,0).applyQuaternion(station.getWorldQuaternion(new THREE.Quaternion())))<0){
        local.y=5.9;playerAvatar.position.copy(station.localToWorld(local));
        stationInteriorMode=true;stationWalkRoot=lastStopDinerRef;
        playerUp.set(0,1,0).applyQuaternion(station.getWorldQuaternion(new THREE.Quaternion())).normalize();
        landed=true;landingName="LAST STOP";
      }
    }
    let landingSupport=null;
    if(!landed&&playerFlightVelocity.dot(gravityUp)<-0.01){
      const structural=sampleFootSupport(playerAvatar.position,gravityUp,{maxRise:0.35,maxDrop:1.35});
      if(structural&&structural.supportObject){
        landingSupport=structural;
        playerAvatar.position.copy(structural.position);
        playerUp.copy(structural.up);
        activeSurfaceBody=nearestBody;
        stationInteriorMode=false;
        stationWalkRoot=null;
        landed=true;
        landingName=String(structural.supportId||"STRUCTURE").replace(/-/g," ").toUpperCase();
      }
    }
    if(!landed){
      const body=h2.altitude<=l2.altitude?"haven":"moon",state=body==="haven"?h2:l2;
      if(state.altitude<=1.35&&playerFlightVelocity.dot(state.up)<0){
        activeSurfaceBody=body==="moon"?"moon":"haven";stationInteriorMode=false;stationWalkRoot=null;
        const surface=sampleSurface(playerAvatar.position);
        playerAvatar.position.copy(surface.position);playerUp.copy(surface.up);
        landed=true;landingName=body==="moon"?"LUNA":"HAVEN";
      }
    }
    if(landed){
      playerHeading.copy(playerFlightForward).addScaledVector(playerUp,-playerFlightForward.dot(playerUp));
      if(playerHeading.lengthSq()<1e-8)playerHeading.set(0,0,-1);else playerHeading.normalize();
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;playerFlightVelocity.set(0,0,0);
      if(landingSupport)rememberPlayerSupport(landingSupport);else clearPlayerSupportFrame();
      playerInSpaceFlight=false;keys.space=false;touchFlightThrust=touchFlightStrafe=0;
      touchFlightThrust=touchFlightStrafe=touchFlightYaw=touchFlightPitch=0;
      setStatus("FLIGHT LANDING // "+landingName);updateEquipmentHUD();
    }else playerGrounded=false;
    orientAvatar();avatarIsWalking=false;
    const nearestAltitude=Math.max(0,Math.min(h2.altitude,l2.altitude));
    jetpackAltitude=nearestAltitude;
    const phase=nearestAltitude>500?"DEEP SPACE":(h2.altitude<=l2.altitude?"HAVEN":"LUNA")+" APPROACH";
    const loc=document.getElementById("kr-location"),sp=document.getElementById("kr-speed"),dist=document.getElementById("kr-distance"),ph=document.getElementById("kr-phase");
    if(loc)loc.textContent="LOCATION: "+(landed?landingName:phase);
    if(sp)sp.textContent=thrusting?"FLIGHT: POWERED":"FLIGHT: GRAVITY / STOPPED";
    if(dist)dist.textContent="NEAREST SURFACE: "+nearestAltitude.toFixed(0)+" M";
    if(ph)ph.textContent="FLIGHT MODE: "+(thrusting?"ROCKET ON":"ROCKET RELEASED");
    if(equipmentReadout)equipmentReadout.textContent=thrusting?"ROCKET FLIGHT":"GRAVITY DESCENT";
    playerCameraTarget.copy(playerAvatar.position).addScaledVector(playerUp,1.25);camera.up.copy(playerUp);
    if(cameraMode==="first"){
      const head=playerAvatar.position.clone().addScaledVector(playerUp,1.84);
      camera.position.copy(head);
      const view=playerFlightForward.clone().applyAxisAngle(playerUp,flightCameraYaw);
      camera.lookAt(head.clone().addScaledVector(view,28));
    }else{
      const cameraBase=playerFlightForward.clone(),verticalAlignment=cameraBase.dot(playerUp);
      if(Math.abs(verticalAlignment)>.96){
        const horizontal=playerHeading.clone().addScaledVector(playerUp,-playerHeading.dot(playerUp));
        if(horizontal.lengthSq()<1e-8)horizontal.set(0,0,-1);
        cameraBase.copy(horizontal.normalize().multiplyScalar(.28)).addScaledVector(playerUp,Math.sign(verticalAlignment)*.96).normalize();
      }
      const viewForward=cameraBase.applyAxisAngle(playerUp,flightCameraYaw);
      const viewRight=viewForward.clone().cross(playerUp).normalize();
      viewForward.applyAxisAngle(viewRight,flightCameraPitch).normalize();
      const desired=playerAvatar.position.clone().addScaledVector(viewForward,-9.5).addScaledVector(playerUp,2.5);
      const cameraTarget=playerAvatar.position.clone().addScaledVector(playerUp,1.0);
      desired.copy(resolveCameraSafe(cameraTarget,desired,[playerAvatar]));
      camera.position.lerp(desired,1-Math.pow(.00008,dt));
      camera.lookAt(playerAvatar.position.clone().addScaledVector(viewForward,5).addScaledVector(playerUp,1));
    }
  }
  function updateOnFoot(delta) {
    if (!onFoot || !playerAvatar) return;
    navReadout.style.display=cameraMode==="first"?"flex":"none";
    navReadout.style.width = "auto";
    navReadout.style.maxWidth = "230px";
    navReadout.style.padding = "5px 8px";
    if (navReadout.children[2]) navReadout.children[2].style.display = "none";
    if (navReadout.children[3]) navReadout.children[3].style.display = "none";
    if (buggyMode) return;
    if(buggyInteractButton&&havenBuggy){const d=playerAvatar.position.distanceTo(havenBuggy.getWorldPosition(new THREE.Vector3())),near=d<=13&&!playerInSpaceFlight;buggyInteractButton.dataset.active=near?"1":"0";buggyInteractButton.style.display=near?"block":"none";}
    updateMaritimePrompt();
    if(maritimeDriving){updateMaritimeVehicle(delta);return;}
    if(keys.space&&!playerInSpaceFlight&&playerGrounded){
      if(stationInteriorMode&&stationWalkRoot){
        const bounds=stationWalkRoot.userData&&stationWalkRoot.userData.walkBounds;
        const hasExplicitLaunchGate=!!(bounds&&Number.isFinite(bounds.launchX)&&bounds.launchX>-900);
        const isLastStopInterior=stationWalkRoot===lastStopDinerRef;
        const launchX=hasExplicitLaunchGate?bounds.launchX:(isLastStopInterior?38:null);
        if(launchX!==null){
          const local=stationWalkRoot.worldToLocal(playerAvatar.position.clone());
          if(local.x<launchX){keys.space=false;setStatus("WALK OUT TO THE SPACE DOCK TO LAUNCH");return;}
        }
      }
      clearPlayerSupportFrame();
      playerInSpaceFlight=true;playerGrounded=false;
      playerFlightForward.copy(playerHeading).addScaledVector(playerUp,.38).normalize();
      playerFlightVelocity.set(0,0,0);
      touchFlightYaw=touchFlightPitch=touchFlightThrust=touchFlightStrafe=0;
      setStatus("KINETIC FIELD // ARCADE CONTROL");
    }
    if(playerInSpaceFlight){updateKineticFieldFlight(delta);return;}
    const turn = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
    const walk = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);

    // The Last Stop is a station interior, not a planetary surface. Use a
    // simple flat local-space walking frame so surface sampling cannot snap
    // the player through the deck and down to Haven.
    if(stationInteriorMode&&stationWalkRoot&&!playerInSpaceFlight){
      clearPlayerSupportFrame();
      const stationQ=stationWalkRoot.getWorldQuaternion(new THREE.Quaternion());
      const dockWalk=stationWalkRoot===havenShoreDockRoot,dockRadius=CONFIG.planetRadius+2.1;
      const beforeLocal=stationWalkRoot.worldToLocal(playerAvatar.position.clone());
      const stationUp=(dockWalk?new THREE.Vector3(0,Math.sqrt(Math.max(0,dockRadius*dockRadius-beforeLocal.z*beforeLocal.z))/dockRadius,beforeLocal.z/dockRadius):new THREE.Vector3(0,1,0)).applyQuaternion(stationQ).normalize();
      if(turn)playerHeading.applyAxisAngle(stationUp,turn*1.9*delta).normalize();
      if(walk){
        const from=playerAvatar.position.clone();
        const desired=from.clone().addScaledVector(playerHeading,walk*WORLD_SCALE.walkSpeed*delta);
        const movement=resolveCharacterWalkStep(from,desired,stationUp,{supportMode:"fixed"});
        playerAvatar.position.copy(movement.position);
      }
      const local=stationWalkRoot.worldToLocal(playerAvatar.position.clone()),bounds=stationWalkRoot.userData.walkBounds||{minX:-38,maxX:154,minZ:-47,maxZ:47,floorY:5.9};local.x=THREE.MathUtils.clamp(local.x,bounds.minX,bounds.maxX);local.z=THREE.MathUtils.clamp(local.z,bounds.minZ,bounds.maxZ);
      if(stationWalkRoot===solarHabitatStation){const dx=local.x-104,dz=local.z-104,r=Math.hypot(dx,dz),zone=Math.abs(dx)<35&&local.z>66&&local.z<143,door=Math.abs(dx)<3.75&&local.z>67&&local.z<78;if(zone&&r>29.15&&!door){const k=29.15/r;local.x=104+dx*k;local.z=104+dz*k;}}
      if(dockWalk){const z=THREE.MathUtils.clamp(local.z,-dockRadius+1,dockRadius-1),radialY=Math.sqrt(Math.max(0,dockRadius*dockRadius-z*z));local.z=z;local.y=bounds.floorY+radialY-dockRadius;playerUp.set(0,radialY/dockRadius,z/dockRadius).applyQuaternion(stationQ).normalize();}else{local.y=bounds.floorY;playerUp.set(0,1,0).applyQuaternion(stationQ).normalize();}
      playerAvatar.position.copy(stationWalkRoot.localToWorld(local));playerHeading.addScaledVector(playerUp,-playerHeading.dot(playerUp)).normalize();
      orientAvatar();avatarIsWalking=!!walk;updateSolarCommonsInteraction();
      playerCameraTarget.copy(playerAvatar.position).addScaledVector(playerUp,1.0);
      camera.up.copy(playerUp);
      cameraYaw-=lookInputX*1.75*delta;
      cameraPitch=THREE.MathUtils.clamp(cameraPitch-lookInputY*1.15*delta,-0.12,0.88);
      if(cameraMode==="first"){
        const head=playerAvatar.position.clone().addScaledVector(playerUp,1.84);
        camera.position.copy(head);
        camera.lookAt(head.clone().add(playerHeading.clone().applyAxisAngle(stationUp,cameraYaw).multiplyScalar(12)));
      }else{
        const back=playerHeading.clone().negate().applyAxisAngle(stationUp,cameraYaw);
        const desired=playerCameraTarget.clone().addScaledVector(back,8.6*Math.cos(cameraPitch)).addScaledVector(playerUp,8.6*Math.sin(cameraPitch));
        desired.copy(resolveCameraSafe(playerCameraTarget,desired,[playerAvatar]));
        camera.position.lerp(desired,1-Math.pow(.00008,delta));camera.lookAt(playerCameraTarget);
      }
      return;
    }

    if (turn && !playerInSpaceFlight) {
      playerHeading.applyAxisAngle(playerUp, turn * 1.9 * delta);
      playerHeading.addScaledVector(playerUp, -playerHeading.dot(playerUp)).normalize();
    }

    carryPlayerWithMovingSupport();
    const terrainReference = sampleSurface(playerAvatar.position);
    let currentSurface = sampleFootSupport(playerAvatar.position, playerUp, {maxRise:0.55,maxDrop:1.25});
    if (currentSurface && currentSurface.supportObject) rememberPlayerSupport(currentSurface);
    else clearPlayerSupportFrame();
    if (playerGrounded && !currentSurface) {
      playerGrounded = false;
      playerVerticalSpeed = 0;
      playerAirHeight = Math.max(0, playerAvatar.position.clone().sub(terrainReference.position).dot(playerUp));
    }
    const gravityField=queryGravityField(playerAvatar.position);
    const gravity=gravityField?gravityField.magnitude:BODY_PHYSICS[activeSurfaceBody].gravity;
    const moveDistance = walk * WORLD_SCALE.walkSpeed * delta;
    if (playerGrounded && keys.space) {
      clearPlayerSupportFrame();
      playerVerticalSpeed = PLAYER_JUMP_SPEED;playerAirHeight = Math.max(0, playerAvatar.position.clone().sub(terrainReference.position).dot(playerUp));playerGrounded = false;keys.space = false;setStatus("JUMP // GRAVITY " + gravity.toFixed(2) + " M/S²");
    }
    if (playerGrounded) {
      if (walk) {
        playerMove.copy(playerHeading).multiplyScalar(moveDistance);
        const previousPosition = playerAvatar.position.clone();
        const movement = resolveCharacterWalkStep(
          previousPosition, previousPosition.clone().add(playerMove), playerUp,
          {supportMode:"surface"}
        );
        if (!movement.grounded) {
          playerGrounded = false;
          playerVerticalSpeed = 0;
          playerAirHeight = Math.max(0, previousPosition.clone().sub(terrainReference.position).dot(playerUp));
          clearPlayerSupportFrame();
        } else {
          playerAvatar.position.copy(movement.position);
          playerUp.copy(movement.up);
          rememberPlayerSupport(movement.support);
        }
      } else if (currentSurface) {
        playerAvatar.position.copy(currentSurface.position);
        playerUp.copy(currentSurface.up);
      } else {
        playerGrounded = false;
        playerVerticalSpeed = 0;
        playerAirHeight = Math.max(0, playerAvatar.position.clone().sub(terrainReference.position).dot(playerUp));
      }
    }
    if (!playerGrounded) {
      if(walk){
        playerMove.copy(playerHeading).multiplyScalar(moveDistance);
        const from=playerAvatar.position.clone(),desired=from.clone().add(playerMove);
        playerAvatar.position.copy(resolveSolidMovement(from,desired,playerUp));
      }
      const projectedGround = sampleSurface(playerAvatar.position);
      const landingSupport = sampleFootSupport(playerAvatar.position, playerUp, {maxRise:0.15,maxDrop:12}) || projectedGround;
      const supportHeight = landingSupport.position.clone().sub(projectedGround.position).dot(playerUp);
      if(keys.space)playerVerticalSpeed=Math.min(11.5,playerVerticalSpeed+Math.max(0,24-gravity)*delta);
      else playerVerticalSpeed-=gravity*delta;
      playerAirHeight += playerVerticalSpeed * delta;
      if (playerAirHeight <= supportHeight + 0.025 && playerVerticalSpeed <= 0) {
        playerAirHeight = Math.max(0,supportHeight); playerVerticalSpeed = 0; playerGrounded = true;
        playerAvatar.position.copy(landingSupport.position);
        playerUp.copy(landingSupport.up);
        rememberPlayerSupport(landingSupport);
        setStatus("LANDED // " + (landingSupport.supportId || (activeSurfaceBody === "moon" ? "LUNA" : "HAVEN")));
      } else {
        // Resolve the vertical part of a jump or fall against the same solid
        // collider set used by horizontal walking and Kinetic Field movement.
        // This prevents the avatar from passing through ceilings or solid
        // undersides while airborne.
        const verticalFrom = playerAvatar.position.clone();
        const verticalTarget = projectedGround.position.clone()
          .addScaledVector(projectedGround.up, playerAirHeight);
        const verticalResolved = resolveSolidMovement(
          verticalFrom, verticalTarget, projectedGround.up
        );
        const verticalBlocked = verticalResolved.distanceToSquared(verticalTarget) > 1e-5;
        playerAvatar.position.copy(verticalResolved);
        if (verticalBlocked) {
          // Keep the ballistic height in sync with the collision-resolved
          // position and cancel velocity into the blocking surface.
          playerAirHeight = Math.max(0,
            playerAvatar.position.clone().sub(projectedGround.position).dot(projectedGround.up)
          );
          playerVerticalSpeed = 0;
        }
        playerUp.copy(projectedGround.up);
      }
    }
    playerHeading.addScaledVector(playerUp, -playerHeading.dot(playerUp)).normalize();

    orientAvatar();
    avatarIsWalking=!!walk;
    if(habitatGateButton&&habitatGate&&!faunaReleased){const d=playerAvatar.position.distanceTo(habitatGate.getWorldPosition(new THREE.Vector3()));habitatGateButton.style.display=d<=28?"block":"none";}
    if(ranchInteractButton&&bartenderNpcRef){const d=playerAvatar.position.distanceTo(bartenderNpcRef.getWorldPosition(new THREE.Vector3()));ranchInteractButton.style.display=d<=30?"block":"none";}
    if(moonRxButton&&moonRxRef){const d=playerAvatar.position.distanceTo(moonRxRef.getWorldPosition(new THREE.Vector3()));moonRxButton.style.display=d<=24?"block":"none";}
    if(sanchosButton&&sanchosArmoryRef){const d=playerAvatar.position.distanceTo(sanchosArmoryRef.getWorldPosition(new THREE.Vector3()));sanchosButton.style.display=d<=24?"block":"none";}
    if(whizzDanceButton&&whizzDanceRef){const d=playerAvatar.position.distanceTo(whizzDanceRef.getWorldPosition(new THREE.Vector3()));whizzDanceButton.style.display=d<=30?"block":"none";}
    updateSolarCommonsInteraction();
    updateRanchQuestProgress();
    if (buggyInteractButton && !buggyMode && havenBuggy) {
      const d=playerAvatar.position.distanceTo(havenBuggy.getWorldPosition(new THREE.Vector3()));
      buggyInteractButton.style.display=d<=13?"block":"none";
      buggyInteractButton.textContent="ENTER MOON BUGGY";
    }

    cameraYaw-=lookInputX*1.75*delta;
    cameraPitch=THREE.MathUtils.clamp(cameraPitch-lookInputY*1.15*delta,-0.12,0.88);
    playerCameraTarget.copy(playerAvatar.position).addScaledVector(playerUp,1.0);
    camera.up.copy(playerUp);
    if(cameraMode==="first"){
      const viewForward=playerHeading.clone().applyAxisAngle(playerUp,cameraYaw);
      viewForward.addScaledVector(playerUp,Math.tan(cameraPitch)*0.45).normalize();
      const head=playerAvatar.position.clone().addScaledVector(playerUp,1.84);
      camera.position.copy(head);
      camera.lookAt(head.clone().addScaledVector(viewForward,12));
    }else{
      const back=playerHeading.clone().negate().applyAxisAngle(playerUp,cameraYaw);
      const desired=playerCameraTarget.clone().addScaledVector(back,8.6*Math.cos(cameraPitch)).addScaledVector(playerUp,8.6*Math.sin(cameraPitch));
      desired.copy(resolveCameraSafe(playerCameraTarget,desired,[playerAvatar]));
      // Smooth both inward collision corrections and outward recovery. The
      // previous instant-in/slow-out rule made the camera visibly snap and
      // wobble as rays crossed nearby building and prop geometry.
      camera.position.lerp(desired,1-Math.pow(0.00008,delta));
      camera.lookAt(playerCameraTarget);
    }

    const footPhase = document.getElementById("kr-phase");
    const footLocation = document.getElementById("kr-location");
    const footSpeed = document.getElementById("kr-speed");
    const bodyLabel=activeSurfaceBody==="moon"?"LUNA":"HAVEN";
    if (footPhase) footPhase.textContent = "MODE: ON FOOT // "+bodyLabel;
    if (footLocation) footLocation.textContent = "LOCATION: "+(stationInteriorMode&&stationWalkRoot===solarHabitatStation?"SOLAR COMMONS DOCK":bodyLabel+" SURFACE");
    if (footSpeed) footSpeed.textContent = "MOVEMENT: " + (explorerEquipment.thrusting?"JETPACK THRUST":(walk ? "WALKING" : (playerGrounded?"STANDING":"AIRBORNE")));
  }

  function updateLanding(delta) {
    if (landingState !== "approach" || !landingTarget || !landingNormal || !landingDestination) return false;

    // Recompute the pad's world-space frame as Haven slowly rotates.
    landingMarker.getWorldPosition(landingTarget);
    landingMarker.getWorldQuaternion(landingQuaternion);
    landingNormal.set(0, 1, 0).applyQuaternion(landingQuaternion).normalize();
    landingDestination.copy(landingTarget).addScaledVector(landingNormal, 2.4);

    const distance = ship.position.distanceTo(landingDestination);
    const travelStep = Math.min(1, (24 * delta) / Math.max(distance, 0.001));
    ship.position.lerp(landingDestination, travelStep);

    // Keep the ship's local up axis aligned with the landing surface.
    ship.quaternion.slerp(landingQuaternion, 1 - Math.pow(0.0008, delta));

    velocity.x = velocity.y = velocity.z = 0;

    if (distance < 0.16 && ship.quaternion.angleTo(landingQuaternion) < 0.035) {
      ship.position.copy(landingDestination);
      ship.quaternion.copy(landingQuaternion);
      landingState = "landed";
      if (landingButton) {
        landingButton.textContent = "LANDED ON "+landingBodyName(activeLandingBody);
        landingButton.disabled = true;
        landingButton.style.opacity = "1";
      }
      if (disembarkButton) disembarkButton.style.display = "block";
      setStatus("TOUCHDOWN CONFIRMED // "+landingBodyName(activeLandingBody));
    }
    return true;
  }

  function updateFlightCamera(delta) {
    const worldForward = new THREE.Vector3(0, 0, -1)
      .applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion())).normalize();
    if (cameraMode === "first") {
      const worldPosition = ship.localToWorld(new THREE.Vector3(0, 1.8, -2.55));
      const worldUp = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion())).normalize();
      const target = worldPosition.clone().addScaledVector(worldForward, 65);
      camera.up.copy(worldUp);
      camera.position.copy(worldPosition);
      camera.lookAt(target);
      if (cameraButton) cameraButton.textContent = "VIEW: CHASE";
    } else {
      // The chase heading is remembered, so the camera no longer snaps to a
      // fixed fallback when the nose points (nearly) straight up or down.
      if (!shipChaseHeading) shipChaseHeading = new THREE.Vector3(0, 0, -1);
      const rawHeading = worldForward.clone();
      rawHeading.y = 0;
      const rawLenSq = rawHeading.lengthSq();
      if (rawLenSq > 0.04) {
        rawHeading.normalize();
        if (rawLenSq > 0.5 || shipChaseHeading.dot(rawHeading) > -0.2) {
          shipChaseHeading.lerp(rawHeading, 1 - Math.pow(0.004, delta));
          if (shipChaseHeading.lengthSq() < 1e-6) shipChaseHeading.copy(rawHeading);
          shipChaseHeading.normalize();
        }
      }
      const chaseOffset = shipChaseHeading.clone().multiplyScalar(-34);
      chaseOffset.y = 12;
      desiredCamera.copy(ship.position).add(chaseOffset);
      desiredCamera.copy(resolveCameraSafe(ship.position, desiredCamera, [ship, playerAvatar], { minDist: 9, clearance: 1.5 }));
      camera.up.set(0, 1, 0);
      camera.position.lerp(desiredCamera, 1 - Math.pow(0.00008, delta));
      lookTarget.copy(ship.position).addScaledVector(worldForward, 7);
      camera.lookAt(lookTarget);
      if (cameraButton) cameraButton.textContent = "VIEW: COCKPIT";
    }
  }

  function updateFlight(delta) {
    if (cameraButton) cameraButton.style.display = "block";
    if (landingState === "landed") {
      velocity.x = velocity.y = velocity.z = 0;
      updateFlightCamera(delta);
      return;
    }
    if (landingState === "approach") {
      updateLanding(delta);
    } else {
      // Aim with the joystick; translate independently with the D-pad.
      const yawInput=THREE.MathUtils.clamp((keys.a?1:0)-(keys.d?1:0)+touchFlightYaw,-1,1);
      const pitchInput=THREE.MathUtils.clamp((keys.arrowup?1:0)-(keys.arrowdown?1:0)+touchFlightPitch,-1,1);
      const thrust=THREE.MathUtils.clamp((keys.w?1:0)-(keys.s?1:0)+touchFlightThrust,-1,1);
      const strafe=THREE.MathUtils.clamp((keys.arrowright?1:0)-(keys.arrowleft?1:0)+touchFlightStrafe,-1,1);
      ship.rotateY(yawInput*0.92*delta);
      ship.rotateX(pitchInput*0.72*delta);

      // IMPORTANT: Object3D.getWorldDirection() on a Group returns
      // its +Z axis. This ship's nose is local -Z, so using that method
      // sent "forward" toward the tail. Build the nose vector explicitly.
      const nose = new THREE.Vector3(0,0,-1).applyQuaternion(ship.quaternion).normalize();
      const right = new THREE.Vector3(1,0,0).applyQuaternion(ship.quaternion).normalize();

      // Direct arcade translation while controls are being learned:
      // no accumulated inertia, no sideways drift, and immediate stop
      // when the D-pad is released. Up = nose, Down = tail, Left/Right
      // = ship-relative strafe. Diagonal input is normalized.
      const move = new THREE.Vector3();
      move.addScaledVector(nose, thrust * CONFIG.acceleration);
      move.addScaledVector(right, strafe * CONFIG.acceleration * 0.72);
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(
        CONFIG.acceleration * (thrust && strafe ? 0.82 : 1)
      );
      velocity.x = move.x;
      velocity.y = move.y;
      velocity.z = move.z;
      ship.position.addScaledVector(move, delta);
      resolveShipTerrain();
    }
    updateFlightCamera(delta);
  }

