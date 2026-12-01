// Frame-by-frame fauna behavior, locomotion, and read-only observation.
// Uses the existing ambientFauna roster and shared movement/physics services.
const FaunaBehaviorService = (() => {
  let faunaLastUpdateTime=0;
  function update(time) {
    const seconds=time*0.001;
    const deltaSeconds=faunaLastUpdateTime>0?THREE.MathUtils.clamp((time-faunaLastUpdateTime)*0.001,0,0.05):1/60;
    faunaLastUpdateTime=time;
    const playerPosition = buggyMode && havenBuggy
      ? havenBuggy.position
      : (onFoot && playerAvatar && planetWorld
        ? planetWorld.worldToLocal(playerAvatar.position.clone())
        : null);

    for(const creature of ambientFauna){
      if(creature.kind!=="mote"){
        const releasedBlend=faunaReleased?Math.min(1,Math.max(0,(seconds-faunaReleaseTime)/8)):0;
        const releaseTargetX=50+(creature.phase-Math.PI)*2.2;
        const releaseTargetZ=10+Math.sin(creature.phase)*7;
        const centerX=creature.homeX+(releaseTargetX-creature.homeX)*releasedBlend;
        const centerZ=creature.homeZ+(releaseTargetZ-creature.homeZ)*releasedBlend;
        const cycle=((seconds*0.075+creature.phase/(Math.PI*2))%1+1)%1;
        const resting=cycle>0.43&&cycle<0.57;
        const grazing=cycle<=0.43;
        const rx=(faunaReleased?13:creature.roamX)*(resting?0.12:1);
        const rz=(faunaReleased?10:creature.roamZ)*(resting?0.12:1);
        const ax=seconds*(creature.kind==="hopper"?0.28:0.19)+creature.phase;
        const az=seconds*(creature.kind==="hopper"?0.23:0.15)+creature.phase*1.37;
        let x=centerX+Math.sin(ax)*rx;
        let z=centerZ+Math.cos(az)*rz;

        // A nearby explorer or rover startles ground fauna. Released
        // grazers gradually regroup rather than remaining at the gate.
        if(playerPosition){
          const creatureWorld=creature.locomotion.position;
          const away=creatureWorld.clone().sub(playerPosition);
          const distance=away.length();
          if(distance<15&&distance>0.001){
            away.normalize();
            const awayLocalX=away.dot(havenEast), awayLocalZ=away.dot(havenNorth);
            const strength=(15-distance)/15;
            x+=awayLocalX*strength*(creature.kind==="hopper"?11:16);
            z+=awayLocalZ*strength*(creature.kind==="hopper"?11:16);
            creature.startledUntilS=Math.max(creature.startledUntilS||0,seconds+2.25);
          }
        }
        creature.state=seconds<(creature.startledUntilS||0)
          ?"startled"
          :(resting?"resting":(grazing?"foraging":"wandering"));

        const offset=havenEast.clone().multiplyScalar(x).addScaledVector(havenNorth,z);
        let normal=havenUp.clone().addScaledVector(offset,1/CONFIG.planetRadius).normalize();
        const terrain=terrainProfile(normal.x,normal.y,normal.z);
        const parent=creature.group.parent;
        const anchor=creature.locomotion.position;
        let desiredLocal=normal.clone().multiplyScalar(CONFIG.planetRadius+terrain.elevation+(creature.kind==="hopper"?0.055:0.08));
        let feedingTarget=null,feedingDistance=Infinity;
        let predatorTarget=null,predatorDistance=Infinity,preyThreat=null,preyThreatDistance=Infinity;
        if(creature.kind==="stalker") {
          for(const candidate of ambientFauna) {
            if((candidate.kind!=="grazer"&&candidate.kind!=="hopper")||!candidate.group||!candidate.group.parent||candidate.group.parent!==parent)continue;
            const distance=anchor.distanceTo(candidate.locomotion.position);
            if(distance<predatorDistance){predatorDistance=distance;predatorTarget=candidate;}
          }
          if(predatorTarget&&predatorDistance<42) {
            const targetDirection=predatorTarget.locomotion.position.clone().normalize();
            const targetTerrain=terrainProfile(targetDirection.x,targetDirection.y,targetDirection.z);
            desiredLocal.copy(targetDirection.multiplyScalar(CONFIG.planetRadius+targetTerrain.elevation+0.08));
            normal=predatorTarget.locomotion.position.clone().normalize();
            creature.state=predatorDistance<=3.6&&seconds<(creature.pounceUntilS||0)?"pouncing":"pursuing";
            creature.predatorObservation={role:"predator",state:creature.state,targetId:predatorTarget.id,targetDistanceM:Number(predatorDistance.toFixed(2)),huntingCooldownHours:creature.huntingCooldownHours||0};
            if(predatorDistance<=3.6&&(creature.pounceUntilS||0)<seconds&&seconds>=(creature.pounceCooldownUntilS||0)) {
              creature.pounceUntilS=seconds+0.62;
              creature.pounceCooldownUntilS=seconds+2.8;
            }
          } else {
            creature.predatorObservation={role:"predator",state:"patrolling",targetId:null,targetDistanceM:null,huntingCooldownHours:creature.huntingCooldownHours||0};
          }
        } else if(creature.kind==="grazer"||creature.kind==="hopper") {
          for(const candidate of ambientFauna) {
            if(candidate.kind!=="stalker"||!candidate.group||!candidate.group.parent||candidate.group.parent!==parent)continue;
            const distance=anchor.distanceTo(candidate.locomotion.position);
            if(distance<preyThreatDistance){preyThreatDistance=distance;preyThreat=candidate;}
          }
          const herd=ambientFauna.filter(candidate=>(candidate.kind==="grazer"||candidate.kind==="hopper")&&candidate!==creature&&candidate.group&&candidate.group.parent===parent&&candidate.locomotion);
          let herdThreatPosition=null;
          if(preyThreat&&preyThreatDistance<25) {
            creature.herdAlarmUntilS=seconds+3.2;
            creature.herdThreatPosition=preyThreat.locomotion.position.toArray();
            creature.herdThreatId=preyThreat.id;
            for(const member of herd)if(member.locomotion.position.distanceTo(anchor)<=24){
              member.herdAlarmUntilS=Math.max(member.herdAlarmUntilS||0,seconds+3.2);
              member.herdThreatPosition=preyThreat.locomotion.position.toArray();
              member.herdThreatId=preyThreat.id;
            }
            herdThreatPosition=preyThreat.locomotion.position.clone();
          } else if(seconds<(creature.herdAlarmUntilS||0)&&Array.isArray(creature.herdThreatPosition)) {
            herdThreatPosition=new THREE.Vector3(...creature.herdThreatPosition);
          } else {
            for(const member of herd)if(seconds<(member.herdAlarmUntilS||0)&&Array.isArray(member.herdThreatPosition)&&anchor.distanceTo(member.locomotion.position)<24){
              herdThreatPosition=new THREE.Vector3(...member.herdThreatPosition);break;
            }
          }
          if(herdThreatPosition) {
            const away=anchor.clone().sub(herdThreatPosition);
            away.addScaledVector(normal,-away.dot(normal));
            if(away.lengthSq()<1e-6)away.copy(havenEast);
            away.normalize();
            let cohesion=new THREE.Vector3(),separation=new THREE.Vector3(),herdCount=0;
            for(const member of herd) {
              const delta=member.locomotion.position.clone().sub(anchor),distance=delta.length();
              if(distance>24||distance<1e-4)continue;
              delta.addScaledVector(normal,-delta.dot(normal));
              if(distance<=20){cohesion.add(delta);herdCount++;}
              if(distance<4.2&&delta.lengthSq()>1e-6)separation.addScaledVector(delta.normalize(),-((4.2-distance)/4.2));
            }
            if(cohesion.lengthSq()>1e-6)cohesion.addScaledVector(normal,-cohesion.dot(normal)).normalize();
            if(separation.lengthSq()>1e-6)separation.addScaledVector(normal,-separation.dot(normal)).normalize();
            const preferred=away.clone().addScaledVector(cohesion,0.24).addScaledVector(separation,0.52).normalize();
            const side=new THREE.Vector3().crossVectors(normal,preferred).normalize();
            const currentTerrain=terrainProfile(normal.x,normal.y,normal.z);
            let bestDirection=preferred.clone(),bestScore=-Infinity;
            for(const angle of [-0.9,-0.55,-0.25,0,0.25,0.55,0.9]) {
              const tangent=preferred.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle)).normalize();
              const probeDirection=normal.clone().addScaledVector(tangent,13/CONFIG.planetRadius).normalize();
              const probeTerrain=terrainProfile(probeDirection.x,probeDirection.y,probeDirection.z);
              const slope=Math.abs(probeTerrain.elevation-currentTerrain.elevation)/13;
              const score=tangent.dot(away)*0.72+tangent.dot(cohesion)*0.2+tangent.dot(separation)*0.12-slope*0.28;
              if(score>bestScore){bestScore=score;bestDirection.copy(tangent);}
            }
            const escapeDirection=normal.clone().addScaledVector(bestDirection,Math.min(0.018,13/CONFIG.planetRadius)).normalize();
            const escapeTerrain=terrainProfile(escapeDirection.x,escapeDirection.y,escapeDirection.z);
            desiredLocal.copy(escapeDirection.multiplyScalar(CONFIG.planetRadius+escapeTerrain.elevation+(creature.kind==="hopper"?0.055:0.08)));
            creature.state="fleeing";
            creature.fleeingUntilS=seconds+1.1;
            creature.herdObservation={alarm:seconds<(creature.herdAlarmUntilS||0),membersNearby:herdCount,cohesion:cohesion.lengthSq()>1e-6,separation:separation.lengthSq()>1e-6,routeScore:Number(bestScore.toFixed(3)),threatId:creature.herdThreatId||null};
          } else {
            let cohesion=new THREE.Vector3(),separation=new THREE.Vector3(),membersNearby=0;
            for(const member of herd) {
              const delta=member.locomotion.position.clone().sub(anchor),distance=delta.length();
              if(distance>20||distance<1e-4)continue;
              delta.addScaledVector(normal,-delta.dot(normal));
              cohesion.add(delta);
              if(distance<4.2)separation.addScaledVector(delta.normalize(),-((4.2-distance)/4.2));
              membersNearby++;
            }
            if(cohesion.lengthSq()>1e-6)cohesion.addScaledVector(normal,-cohesion.dot(normal)).normalize();
            if(separation.lengthSq()>1e-6)separation.addScaledVector(normal,-separation.dot(normal)).normalize();
            // Mild everyday cohesion keeps grazers and hoppers in loose groups;
            // separation prevents the group from collapsing into one point.
            desiredLocal.addScaledVector(cohesion,0.12).addScaledVector(separation,0.22);
            creature.herdObservation={alarm:false,membersNearby,cohesion:cohesion.lengthSq()>1e-6,separation:separation.lengthSq()>1e-6,routeScore:null,threatId:null};
          }
        }
        if(creature.kind==="grazer"||creature.kind==="hopper"){
          for(const resource of ecologyResourceNodes.values()){
            if(resource.depleted||!resource.object.parent||resource.object.parent!==parent||!["wild-berries","medicinal-herb"].includes(resource.resource))continue;
            const distance=anchor.distanceTo(resource.object.position);
            if(distance<feedingDistance&&distance<28){feedingDistance=distance;feedingTarget=resource;}
          }
          if(!preyThreat&&feedingTarget&&seconds>=(creature.startledUntilS||0)){
            if(feedingDistance<=2.15){
              desiredLocal.copy(anchor);
              creature.state="feeding";
              creature.feedingResourceId=feedingTarget.id;
            }else{
              const foodDirection=feedingTarget.object.position.clone().normalize();
              const foodTerrain=terrainProfile(foodDirection.x,foodDirection.y,foodDirection.z);
              desiredLocal.copy(foodDirection.multiplyScalar(CONFIG.planetRadius+foodTerrain.elevation+(creature.kind==="hopper"?0.055:0.08)));
              creature.state="seeking-food";
              creature.feedingResourceId=feedingTarget.id;
            }
          }else if(!preyThreat)creature.feedingResourceId=null;
        }
        // Use a persistent, unanimated locomotion anchor. Visual bobbing is
        // applied afterward as an absolute offset, never accumulated into the
        // position used by the next physics step.
        const beforeLocal=anchor.clone();
        // Smooth the moving procedural destination before applying the speed
        // limit. This prevents the animal from chasing a rapidly shifting point.
        const steeringTarget=creature.locomotion.targetPosition;
        steeringTarget.lerp(desiredLocal,1-Math.exp(-deltaSeconds*2.8));
        const targetDelta=steeringTarget.clone().sub(anchor);
        const targetDistance=targetDelta.length();
        let speed=resting?0.28:(creature.kind==="hopper"?1.15:0.82);
        if(creature.state==="feeding")speed=0;
        else if(creature.state==="seeking-food")speed=creature.kind==="hopper"?1.0:0.78;
        else if(creature.state==="startled")speed=creature.kind==="hopper"?2.25:2.0;
        else if(creature.state==="fleeing")speed=creature.kind==="hopper"?2.8:2.45;
        else if(creature.state==="pursuing")speed=2.65;
        else if(creature.state==="pouncing")speed=3.2;
        const maxTravel=speed*deltaSeconds;
        if(targetDistance>maxTravel&&targetDistance>1e-6)targetDelta.multiplyScalar(maxTravel/targetDistance);
        const stepLocal=anchor.clone().add(targetDelta);
        let actualDistance=0,blocked=false;
        if(parent){
          parent.updateWorldMatrix(true,false);
          const fromWorld=parent.localToWorld(anchor.clone());
          const toWorld=parent.localToWorld(stepLocal.clone());
          const worldUp=normal.clone().transformDirection(parent.matrixWorld);
          const resolved=PhysicalActorMovementService.resolveStep({
            from:fromWorld.toArray(),to:toWorld.toArray(),up:worldUp.toArray(),
            radius:creature.kind==="grazer"?0.58:0.42,
            height:creature.kind==="grazer"?1.65:1.12,
            maxSubstepDistance:0.12,exclude:creature.group,boundaries:false,
            strictOverlap:true,skin:0.08
          });
          const actualWorld=new THREE.Vector3(...resolved.position);
          anchor.copy(parent.worldToLocal(actualWorld));
          actualDistance=fromWorld.distanceTo(actualWorld);
          blocked=!!resolved.blocked;
        }else{
          anchor.copy(stepLocal);
          actualDistance=beforeLocal.distanceTo(anchor);
        }
        creature.locomotion.blocked=blocked;
        creature.locomotion.lastDistanceM=Number(actualDistance.toFixed(3));
        creature.locomotion.updatedAtS=Number(seconds.toFixed(2));
        const heading=actualDistance>0.002
          ?Math.atan2(anchor.x-beforeLocal.x,anchor.z-beforeLocal.z)
          :Math.atan2(Math.cos(ax)*rx*0.19,-Math.sin(az)*rz*0.15);
        const frameQ=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
        const targetOrientation=frameQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),heading));
        creature.group.quaternion.slerp(targetOrientation,1-Math.exp(-deltaSeconds*8));
        let stride=resting?0.025:(creature.kind==="hopper"?0.31:0.2);
        if(creature.state==="startled")stride=0.46;
        else if(creature.state==="feeding")stride=0.018;
        else if(creature.state==="fleeing"||creature.state==="pursuing")stride=0.52;
        else if(creature.state==="pouncing")stride=0.62;
        for(let i=0;i<creature.legs.length;i++){
          creature.legs[i].rotation.x=Math.sin(seconds*(creature.state==="startled"?9:5.2)+creature.phase+i*1.7)*stride;
        }
        const bob=Math.sin(seconds*(resting?0.7:2.1)+creature.phase)*(resting?0.012:(creature.kind==="hopper"?0.025:0.018));
        creature.group.position.copy(anchor).addScaledVector(normal,bob);
        if(creature.kind==="stalker") {
          if(!creature.baseVisualScale)creature.baseVisualScale=creature.group.scale.clone();
          const pounceActive=seconds<(creature.pounceUntilS||0);
          const pounceEnvelope=pounceActive?Math.sin(Math.PI*Math.min(1,(creature.pounceUntilS-seconds)/0.62)):0;
          creature.group.scale.copy(creature.baseVisualScale);
          creature.group.scale.y*=1+pounceEnvelope*0.24;
          creature.group.position.addScaledVector(normal,pounceEnvelope*0.16);
        }
      }else{
        const bob=Math.sin(seconds*2.1+creature.phase);
        creature.group.position.copy(creature.basePosition).addScaledVector(creature.surfaceUp,bob*creature.amplitude);
        for(const wing of creature.wings)wing.pivot.rotation.z=wing.side*(0.18+Math.sin(seconds*12+creature.phase)*0.58);
        // Hovering motes loosely orbit one another, forming a living cloud.
        const flock=faunaReleased?0.85:0.38;
        const driftX=Math.sin(seconds*0.24+creature.phase)*flock;
        const driftZ=Math.cos(seconds*0.21+creature.phase*1.4)*flock;
        creature.group.position.addScaledVector(havenEast,driftX).addScaledVector(havenNorth,driftZ);
        creature.group.quaternion.copy(creature.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.sin(seconds*0.7+creature.phase)*0.08));
      }
    }
    FaunaPhysicsObservationService.update(time,ambientFauna);
  }

  function getFaunaState(options={}) {
    const center=worldVector(options.center);
    const radius=Number.isFinite(options.radius)?Math.max(0,options.radius):Infinity;
    const species=options.species?String(options.species):null;
    const limit=Math.max(1,Math.min(100,Math.floor(Number(options.limit)||40)));
    const origin=center?new THREE.Vector3(...center):null;
    const creatures=[];
    for(const creature of ambientFauna){
      if(species&&creature.kind!==species)continue;
      creature.group.updateWorldMatrix(true,false);
      const position=creature.group.getWorldPosition(new THREE.Vector3());
      const distance=origin?origin.distanceTo(position):null;
      if(origin&&distance>radius)continue;
      const up=new THREE.Vector3(0,1,0).applyQuaternion(creature.group.getWorldQuaternion(new THREE.Quaternion())).normalize();
      creatures.push({
        id:creature.id,
        species:creature.kind,
        behavior:creature.state||"wandering",
        feedingResourceId:creature.feedingResourceId||null,
        predator:creature.predatorObservation?{...creature.predatorObservation}:null,
        pursuit:creature.kind==="stalker"?{pounceActive:!!(creature.pounceUntilS&&creature.pounceUntilS>faunaLastUpdateTime*0.001),pounceCooldownUntilS:creature.pounceCooldownUntilS||0}:null,
        herd:creature.kind==="grazer"||creature.kind==="hopper"?{alarm:!!(creature.herdAlarmUntilS&&creature.herdAlarmUntilS>faunaLastUpdateTime*0.001),threatId:creature.herdThreatId||null,...(creature.herdObservation||{})}:null,
        needs:creature.ecologyNeeds?{...creature.ecologyNeeds}:null,
        released:!!faunaReleased,
        position:position.toArray(),
        up:up.toArray(),
        distanceM:distance===null?undefined:Number(distance.toFixed(2)),
        locomotion:creature.locomotion?{blocked:!!creature.locomotion.blocked,lastDistanceM:creature.locomotion.lastDistanceM,updatedAtS:creature.locomotion.updatedAtS}:null,
        physics:creature.physicsObservation||null
      });
      if(creatures.length>=limit)break;
    }
    const physicsSnapshot=FaunaPhysicsObservationService.snapshot();
    return {schema:"kepler-ecology/8",version:CONFIG.version,released:!!faunaReleased,
      probeRateHz:physicsSnapshot.probeRateHz,lastProbeCount:physicsSnapshot.lastProbeCount,creatureCount:ambientFauna.length,returned:creatures.length,creatures};
  }

  return {update,getFaunaState};
})();
