// Fauna population and physiology domain service.

// Operates on the existing authoritative ambientFauna records; it does not

// create a second animal registry or own frame-by-frame movement/animation.

const FaunaEcologyService = (() => {

  let faunaOffspringSequence = 0;

  function planetaryFaunaInRegion(regionId) {
    let count=0;
    if(!planetWorld)return count;
    planetWorld.updateWorldMatrix(true,false);
    for(const creature of ambientFauna) {
      if(!creature.group)continue;
      creature.group.updateWorldMatrix(true,false);
      const p=planetWorld.worldToLocal(creature.group.getWorldPosition(new THREE.Vector3()));
      if(PlanetaryEcologyService.regionIdentity("haven",p.normalize())===regionId)count++;
    }
    return count;
  }

  function regionalWildlifeFood(regionId) {
    const edible=new Set(["wild-berries","medicinal-herb"]);
    let available=0,byType={};
    for(const record of ecologyResourceNodes.values()) {
      if(record.depleted||record.regionId!==regionId||!edible.has(record.resource))continue;
      available++;byType[record.resource]=(byType[record.resource]||0)+1;
    }
    const fauna=ambientFauna.filter(creature=>creature.kind==="grazer"||creature.kind==="hopper");
    let consumers=0,withNearbyFood=0;
    for(const creature of fauna) {
      creature.group.updateWorldMatrix(true,false);
      const p=creature.group.getWorldPosition(new THREE.Vector3());
      const local=planetWorld.worldToLocal(p.clone());
      if(PlanetaryEcologyService.regionIdentity("haven",local.normalize())!==regionId)continue;
      consumers++;
      let hasFood=false;
      for(const record of ecologyResourceNodes.values()) {
        if(record.depleted||!edible.has(record.resource)||!record.object.parent)continue;
        record.object.updateWorldMatrix(true,false);
        const rp=record.object.getWorldPosition(new THREE.Vector3());
        if(rp.distanceTo(p)<=24){hasFood=true;break;}
      }
      if(hasFood)withNearbyFood++;
    }
    return {availableEdibleNodes:available,byType,herbivoreCount:consumers,herbivoresWithNearbyFood:withNearbyFood,foodCoverage:consumers?Number((withNearbyFood/consumers).toFixed(3)):null,edibleTypes:["wild-berries","medicinal-herb"],behavioralEffect:"observation and regional resource pressure only; does not yet alter fauna movement or feeding animations"};
  }

  function advanceWildlifeFeeding(regionId,elapsedHours) {
    const edible=new Set(["wild-berries","medicinal-herb"]);
    const consumed=[];
    const consumers=ambientFauna.filter(creature=>creature.kind==="grazer"||creature.kind==="hopper");
    const available=Array.from(ecologyResourceNodes.values()).filter(record=>!record.depleted&&record.regionId===regionId&&edible.has(record.resource)&&record.object.parent);
    for(const creature of consumers) {
      if(!creature.group||!creature.group.parent)continue;
      creature.group.updateWorldMatrix(true,false);
      const position=creature.group.getWorldPosition(new THREE.Vector3());
      const local=planetWorld.worldToLocal(position.clone());
      if(PlanetaryEcologyService.regionIdentity("haven",local.normalize())!==regionId)continue;
      let nearest=null,nearestDistance=Infinity;
      for(const record of available) {
        if(record.depleted||!record.object.parent)continue;
        record.object.updateWorldMatrix(true,false);
        const distance=record.object.getWorldPosition(new THREE.Vector3()).distanceTo(position);
        if(distance<nearestDistance){nearestDistance=distance;nearest=record;}
      }
      if(!nearest||nearestDistance>2.8||creature.state!=="feeding"||nearestDistance>2.15)continue;
      creature.feedingHours=(creature.feedingHours||0)+elapsedHours;
      const mealThreshold=creature.kind==="grazer"?1.5:1.0;
      if(creature.feedingHours<mealThreshold)continue;
      nearest.object.parent.remove(nearest.object);
      WorldService.removeEntity(nearest.id);
      nearest.depleted=true;nearest.regrowthHours=0;nearest.consumedBy=creature.id;
      consumed.push({resourceId:nearest.id,resource:nearest.resource,animalId:creature.id,species:creature.kind,distanceM:Number(nearestDistance.toFixed(2))});
      creature.feedingHours=0;
      const index=available.indexOf(nearest);if(index>=0)available.splice(index,1);
    }
    return {consumedCount:consumed.length,consumed,model:"explicit-step feeding consumes a nearby edible resource node after a species-specific feeding interval"};
  }

  function spawnPlanetaryFaunaOffspring(parentCreature) {
    if(!parentCreature||!parentCreature.group||!parentCreature.group.parent)return null;
    const sourceNodes=[],cloneNodes=[];
    parentCreature.group.traverse(node=>sourceNodes.push(node));
    const group=parentCreature.group.clone(true);
    group.traverse(node=>cloneNodes.push(node));
    const nodeMap=new Map();
    for(let i=0;i<Math.min(sourceNodes.length,cloneNodes.length);i++)nodeMap.set(sourceNodes[i],cloneNodes[i]);
    const parent=parentCreature.group.parent;
    const anchor=parentCreature.locomotion.position.clone();
    const normal=anchor.clone().normalize();
    const tangent=new THREE.Vector3(0,1,0).cross(normal);
    if(tangent.lengthSq()<1e-5)tangent.set(1,0,0).cross(normal);
    tangent.normalize().multiplyScalar((faunaOffspringSequence%2===0?1:-1)*1.15);
    const direction=anchor.add(tangent).normalize();
    const terrain=terrainProfile(direction.x,direction.y,direction.z);
    const spawnPosition=direction.multiplyScalar(CONFIG.planetRadius+terrain.elevation+0.075);
    group.position.copy(spawnPosition);
    group.quaternion.copy(parentCreature.group.quaternion);
    group.scale.copy(parentCreature.group.scale).multiplyScalar(0.62);
    group.visible=true;
    parent.add(group);
    const id="haven-fauna-"+parentCreature.kind+"-offspring-"+String(++faunaOffspringSequence).padStart(4,"0");
    const child={
      id,group,kind:parentCreature.kind,
      basePosition:spawnPosition.clone(),
      locomotion:{position:spawnPosition.clone(),targetPosition:spawnPosition.clone(),blocked:false,lastDistanceM:0,updatedAtS:0},
      startledUntilS:0,surfaceUp:normal.clone(),baseQuaternion:group.quaternion.clone(),
      phase:parentCreature.phase+0.73+faunaOffspringSequence*0.17,
      amplitude:parentCreature.amplitude,
      homeX:parentCreature.homeX,homeZ:parentCreature.homeZ,
      roamX:parentCreature.roamX*0.55,roamZ:parentCreature.roamZ*0.55,
      state:"wandering",stateChangedAt:0,
      wings:(parentCreature.wings||[]).map(item=>({pivot:nodeMap.get(item.pivot),side:item.side})).filter(item=>item.pivot),
      legs:(parentCreature.legs||[]).map(leg=>nodeMap.get(leg)).filter(Boolean),
      feedingHours:0,feedingResourceId:null,
      ecologyNeeds:{hunger:0.28,energy:0.82,health:1,reproductiveReadiness:0,condition:"healthy",ageHours:0,juvenile:true,matingCooldownHours:0,pregnancy:null}
    };
    ambientFauna.push(child);
    FaunaWorldPublicationService.publish(child);
    return child;
  }

  function advanceWildlifeNeeds(regionId,elapsedHours,feeding,freshWaterAvailability=0,thermalSuitability=0.5) {
    const fedIds=new Set((feeding.consumed||[]).map(item=>item.animalId));
    const herbivores=ambientFauna.filter(creature=>creature.kind==="grazer"||creature.kind==="hopper");
    let healthy=0,stressed=0,totalHunger=0,totalHydration=0,thirsty=0;
    const regionAnimals=[];
    const waterAccess=THREE.MathUtils.clamp(Number(freshWaterAvailability)||0,0,1);
    const thermal=THREE.MathUtils.clamp(Number(thermalSuitability)||0,0,1);
    for(const creature of herbivores) {
      if(!creature.group||!creature.group.parent)continue;
      creature.group.updateWorldMatrix(true,false);
      const worldPosition=creature.group.getWorldPosition(new THREE.Vector3());
      const localPosition=planetWorld.worldToLocal(worldPosition.clone());
      if(PlanetaryEcologyService.regionIdentity("haven",localPosition.normalize())!==regionId)continue;
      regionAnimals.push(creature);
      const needs=creature.ecologyNeeds||(creature.ecologyNeeds={hunger:0.22,energy:0.86,health:1,hydration:0.85,reproductiveReadiness:0,condition:"healthy",ageHours:1000,juvenile:false,matingCooldownHours:0,pregnancy:null});
      if(!Number.isFinite(needs.hydration))needs.hydration=0.85;
      if(!Number.isFinite(needs.ageHours))needs.ageHours=1000;
      if(!Number.isFinite(needs.matingCooldownHours))needs.matingCooldownHours=0;
      needs.ageHours+=elapsedHours;
      needs.matingCooldownHours=Math.max(0,needs.matingCooldownHours-elapsedHours);
      const wasFed=fedIds.has(creature.id);
      needs.hunger=THREE.MathUtils.clamp(needs.hunger+elapsedHours*(wasFed?-0.026:0.018),0,1);
      needs.energy=THREE.MathUtils.clamp(needs.energy+elapsedHours*(wasFed?0.012:-0.0045),0,1);
      if(wasFed){needs.hunger=Math.max(0,needs.hunger-0.34);needs.lastFedAtHour=(needs.lastFedAtHour||0)+elapsedHours;}
      const hydrationLoss=elapsedHours*(0.0035+thermal*0.0055);
      const hydrationGain=elapsedHours*0.018*waterAccess;
      needs.hydration=THREE.MathUtils.clamp(needs.hydration-hydrationLoss+hydrationGain,0,1);
      if(needs.hunger>0.72)needs.health=THREE.MathUtils.clamp(needs.health-elapsedHours*0.0028*(needs.hunger-0.68),0,1);
      if(needs.hydration<0.2)needs.health=THREE.MathUtils.clamp(needs.health-elapsedHours*0.0035*(0.2-needs.hydration),0,1);
      else if(needs.hunger<0.42&&needs.hydration>0.62&&needs.energy>0.55)needs.health=THREE.MathUtils.clamp(needs.health+elapsedHours*0.0008,0,1);
      if(needs.ageHours>=240&&!needs.juvenile&&needs.health>0.72&&needs.hunger<0.38&&needs.hydration>0.5&&needs.energy>0.62)
        needs.reproductiveReadiness=THREE.MathUtils.clamp(needs.reproductiveReadiness+elapsedHours*0.34,0,100);
      else needs.reproductiveReadiness=THREE.MathUtils.clamp(needs.reproductiveReadiness-elapsedHours*0.12,0,100);
      if(needs.juvenile&&needs.ageHours>=240)needs.juvenile=false;
      needs.condition=needs.health<0.4?"critical":(needs.hydration<0.2?"dehydrated":(needs.hunger>0.72?"hungry":(needs.energy<0.25?"exhausted":(needs.health<0.75?"weakened":"healthy"))));
      if(needs.condition==="healthy")healthy++;
      if(["hungry","dehydrated","critical","weakened"].includes(needs.condition))stressed++;
      if(needs.hydration<0.35)thirsty++;
      totalHunger+=needs.hunger;
      totalHydration+=needs.hydration;
    }
    const state=planetaryEcologyRegions.get(regionId);
    const biomass=state?THREE.MathUtils.clamp(Number(state.vegetationBiomass)||0,0,1):0.5;
    const foodNodes=Array.from(ecologyResourceNodes.values()).filter(record=>!record.depleted&&record.regionId===regionId&&["wild-berries","medicinal-herb"].includes(record.resource)).length;
    const carryingCapacity=Math.max(1,Math.round(2+foodNodes*1.15+biomass*8));
    const births=[],deaths=[];
    for(const creature of regionAnimals) {
      const needs=creature.ecologyNeeds;
      if(!needs.pregnancy)continue;
      needs.pregnancy.elapsedHours=Math.min(needs.pregnancy.gestationHours,needs.pregnancy.elapsedHours+elapsedHours);
      if(needs.pregnancy.elapsedHours<needs.pregnancy.gestationHours||regionAnimals.length+births.length>=carryingCapacity)continue;
      const child=spawnPlanetaryFaunaOffspring(creature);
      if(child)births.push({id:child.id,species:child.kind,parentId:creature.id,regionId,gestationHours:needs.pregnancy.gestationHours});
      needs.pregnancy=null;
      needs.matingCooldownHours=240;
    }
    const candidates=regionAnimals.filter(creature=>{
      const n=creature.ecologyNeeds;
      return creature.group&&creature.group.parent&&!n.juvenile&&n.ageHours>=240&&n.health>0.75&&n.hunger<0.35&&n.energy>0.62&&n.reproductiveReadiness>=100&&!n.pregnancy&&n.matingCooldownHours<=0;
    });
    const paired=new Set();
    for(let i=0;i<candidates.length;i++) {
      const first=candidates[i];
      if(paired.has(first.id)||regionAnimals.length+births.length>=carryingCapacity)continue;
      const second=candidates.slice(i+1).find(candidate=>!paired.has(candidate.id)&&candidate.kind===first.kind);
      if(!second)continue;
      const carrier=first.id<second.id?first:second;
      const partner=carrier===first?second:first;
      carrier.ecologyNeeds.pregnancy={partnerId:partner.id,elapsedHours:0,gestationHours:72};
      carrier.ecologyNeeds.reproductiveReadiness=0;
      partner.ecologyNeeds.reproductiveReadiness=0;
      carrier.ecologyNeeds.matingCooldownHours=240;
      partner.ecologyNeeds.matingCooldownHours=240;
      paired.add(first.id);paired.add(second.id);
    }
    for(const creature of regionAnimals) {
      const needs=creature.ecologyNeeds;
      if(needs.health>0.045)continue;
      FaunaWorldPublicationService.remove(creature);
      if(creature.group&&creature.group.parent)creature.group.parent.remove(creature.group);
      const index=ambientFauna.indexOf(creature);
      if(index>=0)ambientFauna.splice(index,1);
      deaths.push({id:creature.id,species:creature.kind,regionId,cause:"starvation_or_illness"});
    }
    const population=regionAnimals.filter(creature=>ambientFauna.includes(creature)).length+births.length;
    const populationPressure=Number((population/carryingCapacity).toFixed(3));
    const averageHunger=regionAnimals.length?Number((totalHunger/regionAnimals.length).toFixed(3)):null;
    return {
      herbivoreCount:population,healthyCount:healthy,stressedCount:stressed,averageHunger,averageHydration:regionAnimals.length?Number((totalHydration/regionAnimals.length).toFixed(3)):null,thirstyCount:thirsty,
      foodNodes,estimatedCarryingCapacity:carryingCapacity,populationPressure,
      reproductiveCandidates:candidates.length,births,deaths,
      gestating:regionAnimals.filter(creature=>creature.ecologyNeeds&&creature.ecologyNeeds.pregnancy).length,
      model:"explicit-step herbivore hunger, hydration and condition; mapped freshwater-cell signals support hydration, thermal suitability increases water loss, and reproduction/mortality remain bounded by regional carrying capacity"
    };
  }

  function advancePredatorPrey(regionId,elapsedHours) {
    const inRegion=creature=>{
      if(!creature.group||!creature.group.parent)return false;
      creature.group.updateWorldMatrix(true,false);
      const wp=creature.group.getWorldPosition(new THREE.Vector3());
      const lp=planetWorld.worldToLocal(wp.clone());
      return PlanetaryEcologyService.regionIdentity("haven",lp.normalize())===regionId;
    };
    const predators=ambientFauna.filter(creature=>creature.kind==="stalker"&&inRegion(creature));
    const prey=ambientFauna.filter(creature=>(creature.kind==="grazer"||creature.kind==="hopper")&&inRegion(creature));
    const hunts=[],deaths=[];
    for(const predator of predators) {
      const needs=predator.ecologyNeeds||(predator.ecologyNeeds={hunger:0.35,energy:0.9,health:1,condition:"healthy",ageHours:720,juvenile:false});
      predator.huntingCooldownHours=Math.max(0,(predator.huntingCooldownHours||0)-elapsedHours);
      needs.hunger=THREE.MathUtils.clamp(needs.hunger+elapsedHours*0.014,0,1);
      needs.energy=THREE.MathUtils.clamp(needs.energy-elapsedHours*0.003,0,1);
      let target=null,targetDistance=Infinity;
      for(const candidate of prey) {
        if(!ambientFauna.includes(candidate)||!candidate.group||!candidate.group.parent)continue;
        const distance=predator.locomotion.position.distanceTo(candidate.locomotion.position);
        if(distance<targetDistance){target=candidate;targetDistance=distance;}
      }
      let outcome="searching";
      if(target&&targetDistance<=8&&predator.huntingCooldownHours<=0&&needs.hunger>=0.38) {
        // A bounded hunt event: only one prey per predator per explicit step.
        // Nearby prey have a deterministic escape chance based on distance.
        const escapeThreshold=targetDistance<3?0.12:(targetDistance<5?0.34:0.58);
        const roll=((predator.id.length*17+target.id.length*31+Math.floor((predator.ecologyNeeds.ageHours||0)+elapsedHours)*13)%100)/100;
        predator.huntingCooldownHours=12;
        if(roll>=escapeThreshold) {
          FaunaWorldPublicationService.remove(target);
          if(target.group&&target.group.parent)target.group.parent.remove(target.group);
          const index=ambientFauna.indexOf(target);if(index>=0)ambientFauna.splice(index,1);
          prey.splice(prey.indexOf(target),1);
          needs.hunger=Math.max(0,needs.hunger-0.62);
          needs.energy=THREE.MathUtils.clamp(needs.energy+0.28,0,1);
          needs.health=THREE.MathUtils.clamp(needs.health+0.035,0,1);
          needs.lastMeal="prey";
          outcome="successful-hunt";
          deaths.push({id:target.id,species:target.kind,regionId,cause:"predation",predatorId:predator.id});
        } else outcome="prey-escaped";
        hunts.push({predatorId:predator.id,preyId:target.id,preySpecies:target.kind,distanceM:Number(targetDistance.toFixed(2)),outcome});
      } else if(target&&targetDistance<=18) {
        predator.state="stalking";
        outcome="stalking";
      }
      if(needs.hunger>0.78)needs.health=THREE.MathUtils.clamp(needs.health-elapsedHours*0.0018*(needs.hunger-0.72),0,1);
      else if(needs.hunger<0.4)needs.health=THREE.MathUtils.clamp(needs.health+elapsedHours*0.0005,0,1);
      needs.condition=needs.health<0.35?"critical":(needs.hunger>0.75?"hungry":(needs.energy<0.2?"exhausted":"healthy"));
      predator.predatorObservation={role:"predator",state:outcome,targetId:target?target.id:null,targetDistanceM:Number.isFinite(targetDistance)?Number(targetDistance.toFixed(2)):null,huntingCooldownHours:predator.huntingCooldownHours};
    }
    for(const predator of predators) {
      const needs=predator.ecologyNeeds;
      if(needs.health>0.045)continue;
      FaunaWorldPublicationService.remove(predator);
      if(predator.group&&predator.group.parent)predator.group.parent.remove(predator.group);
      const index=ambientFauna.indexOf(predator);if(index>=0)ambientFauna.splice(index,1);
      deaths.push({id:predator.id,species:"stalker",regionId,cause:"starvation_or_illness"});
    }
    return {predatorCount:predators.filter(item=>ambientFauna.includes(item)).length,preyCount:prey.length,hunts,successfulHunts:hunts.filter(item=>item.outcome==="successful-hunt").length,deaths,model:"regional explicit-step hunting; predators target nearby grazers and hoppers, prey may escape, and successful hunts remove prey and restore predator condition"};
  }

  return Object.freeze({

    countInRegion: planetaryFaunaInRegion,

    food: regionalWildlifeFood,

    advanceFeeding: advanceWildlifeFeeding,

    advanceNeeds: advanceWildlifeNeeds,

    advancePredation: advancePredatorPrey

  });

})();

