// Kinetic Field powered-flight update and landing transition.
// Surface walking and spacecraft flight remain in their existing owners.
// Shared celestial altitude/gravity probe. Keep this in the outer shared
// IIFE scope: Kinetic Field, camera terrain limiting and agent location state
// all use the same authoritative calculation.
function getCelestialBodyState(root,radius,profile,position,gravityAtSurface){
  const local=root.worldToLocal(position.clone()),distance=Math.max(.001,local.length()),radial=local.clone().normalize();
  const terrain=profile(radial.x,radial.y,radial.z),terrainRadius=radius+terrain.elevation+AVATAR_SOLE_CLEARANCE;
  const rotation=root.getWorldQuaternion(new THREE.Quaternion()),up=radial.clone().applyQuaternion(rotation).normalize();
  const surfacePosition=root.localToWorld(radial.clone().multiplyScalar(terrainRadius));
  const gravity=gravityAtSurface*Math.pow(terrainRadius/Math.max(distance,terrainRadius),2);
  return {distance,altitude:distance-terrainRadius,up,surfacePosition,gravity};
}
const KineticFieldFlightService = (() => {
  // PERSONAL SPACEFLIGHT // TWO-BODY PLANET-TO-PLANET JETPACK
  function update(delta){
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
    CharacterFlightPresentationService.updateHUD({landed,landingName,phase,thrusting,nearestAltitude,equipmentReadout});
    CharacterFlightPresentationService.updateCamera({delta:dt,position:playerAvatar.position,up:playerUp,forward:playerFlightForward,heading:playerHeading,camera,target:playerCameraTarget,cameraMode,yaw:flightCameraYaw,pitch:flightCameraPitch,avatar:playerAvatar,resolveCameraSafe});
  }
  return Object.freeze({update});
})();
