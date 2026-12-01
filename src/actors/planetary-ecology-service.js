// Planetary open-world ecology domain service.
// Owns regional ecological state and explicit-step ecosystem operations.
// It deliberately remains in the shared IIFE and currently adapts existing
// terrain, fauna, resource, placement, and Three.js runtime facilities.
const PlanetaryEcologyService = (() => {
  // ============================================================
  // PLANETARY OPEN-WORLD ECOLOGY // v0.6.44
  // Regional ecological state is shared across the planetary
  // landscape. Simulation advances only on explicit caller steps.
  // ============================================================
  const planetaryEcologyRegions = new Map();
  function planetaryRegionIdentity(body,direction) {
    const v=direction.clone().normalize();
    const latitude=THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y,-1,1)));
    const longitude=THREE.MathUtils.radToDeg(Math.atan2(v.z,v.x));
    const latBand=Math.min(5,Math.max(0,Math.floor((latitude+90)/30)));
    const lonBand=Math.min(11,Math.max(0,Math.floor((longitude+180)/30)));
    return String(body)+"-lat"+String(latBand).padStart(2,"0")+"-lon"+String(lonBand).padStart(2,"0");
  }
  function planetaryRegionContext(options={}) {
    const body=String(options.body||"haven").toLowerCase();
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Planetary ecology supports Haven and Luna terrain bodies.");
    if(body==="moon")throw new Error("Luna is airless and has no active biological ecosystem.");
    let direction;
    if(options.position!==undefined) {
      if(!info.root)throw new Error("Haven is not initialized.");
      info.root.updateWorldMatrix(true,false);
      const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(
        Number(options.position&&(options.position.x??options.position[0]))||0,
        Number(options.position&&(options.position.y??options.position[1]))||0,
        Number(options.position&&(options.position.z??options.position[2]))||0
      );
      direction=info.root.worldToLocal(p).normalize();
    } else {
      const d=options.direction;
      direction=d&&d.isVector3?d.clone():new THREE.Vector3(
        Number(d&&(d.x??d[0]))||0,Number(d&&(d.y??d[1]))||0,Number(d&&(d.z??d[2]))||0
      );
      if(direction.lengthSq()<1e-12)throw new TypeError("Planetary ecology requires a non-zero position or direction.");
      direction.normalize();
    }
    const profile=info.profile(direction.x,direction.y,direction.z);
    const climate=terrainClimateDescriptor(info.id,direction,profile);
    return {info,direction,profile,climate,regionId:planetaryRegionIdentity(info.id,direction)};
  }
  function planetaryRegionState(regionId,climate) {
    let state=planetaryEcologyRegions.get(regionId);
    if(!state) {
      const moisture=THREE.MathUtils.clamp(Number(climate.moistureIndex)||0,0,1);
      const temperature=THREE.MathUtils.clamp(Number(climate.temperatureIndex)||0,0,1);
      const base=THREE.MathUtils.clamp(0.18+moisture*0.48+temperature*0.22,0.08,0.92);
      state={schema:"kepler-planetary-ecoregion/2",regionId,body:"haven",biome:climate.biome,
        vegetationBiomass:Number(base.toFixed(4)),soilMoisture:Number(THREE.MathUtils.clamp(0.16+moisture*0.68,0,1).toFixed(4)),
        soilNutrients:Number(THREE.MathUtils.clamp(0.38+moisture*0.24,0.2,0.78).toFixed(4)),organicMatter:0.08,
        ecologicalHealth:Number(base.toFixed(4)),lastStepAt:null,totalSimulatedHours:0,steps:0};
      planetaryEcologyRegions.set(regionId,state);
    }
    return state;
  }
  function planetaryFaunaInRegion(regionId) {
    let count=0;
    if(!planetWorld)return count;
    planetWorld.updateWorldMatrix(true,false);
    for(const creature of ambientFauna) {
      if(!creature.group)continue;
      creature.group.updateWorldMatrix(true,false);
      const p=planetWorld.worldToLocal(creature.group.getWorldPosition(new THREE.Vector3()));
      if(planetaryRegionIdentity("haven",p.normalize())===regionId)count++;
    }
    return count;
  }
  function planetaryEcologyObserve(options={}) {
    const context=planetaryRegionContext(options);
    const center=options.position!==undefined?(options.position&&options.position.isVector3?options.position.toArray():Array.isArray(options.position)?options.position:[options.position.x,options.position.y,options.position.z]):null;
    const radius=THREE.MathUtils.clamp(Number(options.radius)||35,1,500);
    const wildlife=getFaunaState(center?{center,radius,limit:100}:{limit:100});
    const resources=center?WorldService.queryEntities({center,radius,kind:"ecology-resource",limit:200}):WorldService.listEntities({kind:"ecology-resource",limit:200});
    const state=planetaryEcologyRegions.get(context.regionId)||null;
    return {schema:"kepler-planetary-ecology/1",body:"haven",region:{id:context.regionId,biome:context.climate.biome,climate:context.climate,landform:context.profile.landform||"plain",land:!!context.profile.land},
      local:{radiusM:radius,wildlifeCount:wildlife.returned,wildlife:wildlife.creatures,harvestableResourceCount:resources.length,resources:resources.map(item=>({id:item.id,name:item.name,resource:item.metadata&&item.metadata.resource,position:item.transform&&item.transform.position}))},
      regionalState:state?{...state}:null,
      model:{wildlife:"live ambient fauna positions",resources:"active harvestable One World nodes",regionalSimulation:"explicit-step state; not automatically advanced"}};
  }
  function applyPlanetaryVegetationVisualState(regionId,state,spatialOptions={}) {
    const spatialRadius=Number.isFinite(Number(spatialOptions.radiusM))?THREE.MathUtils.clamp(Number(spatialOptions.radiusM),1,500):null;
    let spatialCenter=null,spatialRadiusSq=null;
    if(spatialRadius!==null&&spatialOptions.centerWorld){
      if(!planetWorld)return {updated:0,structurallyUpdated:0,terrainVerticesUpdated:0};
      planetWorld.updateWorldMatrix(true,false);
      spatialCenter=planetWorld.worldToLocal(spatialOptions.centerWorld.isVector3?spatialOptions.centerWorld.clone():worldVector(spatialOptions.centerWorld));
      spatialRadiusSq=spatialRadius*spatialRadius;
    }
    if(!planetWorld||!planetWorld.userData.krEcologyVegetationInstances)return {updated:0,structurallyUpdated:0,terrainVerticesUpdated:0};
    const groups=planetWorld.userData.krEcologyVegetationInstances;
    const biomass=THREE.MathUtils.clamp(Number(state.vegetationBiomass)||0,0,1);
    const moisture=THREE.MathUtils.clamp(Number(state.soilMoisture)||0,0,1);
    const stress=THREE.MathUtils.clamp(1-(biomass*0.58+moisture*0.42),0,1);
    const dryTint=new THREE.Color(0x9b8050),healthyTint=new THREE.Color(0x9dbb75);
    const meshes={broadleaf:null,conifer:null,shrub:null};
    planetWorld.traverse(object=>{
      if(!object.isInstancedMesh||!object.geometry)return;
      if(object.geometry.type==="IcosahedronGeometry")meshes.broadleaf=object;
      else if(object.geometry.type==="ConeGeometry")meshes.conifer=object;
      else if(object.geometry.type==="DodecahedronGeometry")meshes.shrub=object;
    });
    const position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),scale=new THREE.Vector3();
    const radialUp=new THREE.Vector3(0,1,0),matrix=new THREE.Matrix4();
    let updated=0,structurallyUpdated=0,terrainVerticesUpdated=0;
    for(const kind of Object.keys(meshes)) {
      const mesh=meshes[kind];
      if(!mesh||!mesh.instanceColor)continue;
      let colorChanged=0,matrixChanged=0;
      for(const item of groups[kind]||[]) {
        if(item.regionId!==regionId)continue;
        if(spatialCenter&&item.baseMatrix){
          const e=item.baseMatrix.elements,dx=e[12]-spatialCenter.x,dy=e[13]-spatialCenter.y,dz=e[14]-spatialCenter.z;
          if(dx*dx+dy*dy+dz*dz>spatialRadiusSq)continue;
        }
        const color=item.baseColor.clone().lerp(dryTint,stress*0.82).lerp(healthyTint,moisture*0.16);
        mesh.setColorAt(item.index,color);colorChanged++;
        if(item.baseMatrix) {
          item.baseMatrix.decompose(position,quaternion,scale);
          const shrink=1-stress*(kind==="shrub"?0.46:0.34);
          radialUp.set(0,1,0).applyQuaternion(quaternion).normalize();
          position.addScaledVector(radialUp,-scale.y*(1-shrink)*0.28);
          scale.multiplyScalar(shrink);
          matrix.compose(position,quaternion,scale);
          mesh.setMatrixAt(item.index,matrix);
          matrixChanged++;
        }
      }
      if(colorChanged){mesh.instanceColor.needsUpdate=true;updated+=colorChanged;}
      if(matrixChanged){mesh.instanceMatrix.needsUpdate=true;structurallyUpdated+=matrixChanged;}
    }
    const terrainVertices=planet&&planet.userData.krEcologyTerrainVertices||[];
    const terrainColors=planet&&planet.geometry&&planet.geometry.getAttribute("color");
    const terrainPositions=planet&&planet.geometry&&planet.geometry.getAttribute("position");
    if(terrainColors) {
      const drySoil=new THREE.Color(0xb08a59),livingSoil=new THREE.Color(0x82965d);
      for(const item of terrainVertices) {
        if(item.regionId!==regionId)continue;
        if(spatialCenter&&terrainPositions){
          const dx=terrainPositions.getX(item.index)-spatialCenter.x,dy=terrainPositions.getY(item.index)-spatialCenter.y,dz=terrainPositions.getZ(item.index)-spatialCenter.z;
          if(dx*dx+dy*dy+dz*dz>spatialRadiusSq)continue;
        }
        const color=item.baseColor.clone().lerp(drySoil,stress*0.34).lerp(livingSoil,biomass*moisture*0.12);
        terrainColors.setXYZ(item.index,color.r,color.g,color.b);
        terrainVerticesUpdated++;
      }
      if(terrainVerticesUpdated)terrainColors.needsUpdate=true;
    }
    return {updated,structurallyUpdated,terrainVerticesUpdated,stress:Number(stress.toFixed(3)),biomass:Number(biomass.toFixed(3)),soilMoisture:Number(moisture.toFixed(3)),spatialRadiusM:spatialCenter?spatialRadius:null,visualModel:spatialCenter?"vegetation crowns, shrubs and terrain colors within a bounded settlement radius respond to regional biomass and moisture; baseline transforms and colors are retained":"regional vegetation crowns, shrubs and land-surface vertex colors respond reversibly to biomass and soil moisture; baseline colors and transforms are retained"};
  }
  
  function advanceRegionalResourceRegrowth(regionId,elapsedHours,state,climate,developmentZones=[]) {
    let regrowing=0,regrown=0,blockedByDevelopment=0;
    const moisture=THREE.MathUtils.clamp(Number(state.soilMoisture)||0,0,1);
    const biomass=THREE.MathUtils.clamp(Number(state.vegetationBiomass)||0,0,1);
    const thermal=THREE.MathUtils.clamp(Number(climate&&climate.temperatureIndex)||0,0,1);
    // Regrowth responds to regional soil, vegetation and climate.
    const moistureSuitability=0.35+moisture*0.45;
    const biomassSuitability=0.80+biomass*0.20;
    const thermalSuitability=0.55+thermal*0.45;
    const regrowthCondition=THREE.MathUtils.clamp(moistureSuitability*biomassSuitability*thermalSuitability,0.15,1);
    for(const record of ecologyResourceNodes.values()) {
      if(!record.depleted||record.regionId!==regionId)continue;
      if(record.parent&&developmentZones.length) {
        record.parent.updateWorldMatrix(true,false);
        const worldPosition=record.parent.localToWorld(record.object.position.clone());
        if(!ecologyPlacementIsClear(worldPosition,developmentZones,1.0)) {
          blockedByDevelopment++;
          continue;
        }
      }
      regrowing++;
      record.regrowthHours+=elapsedHours*regrowthCondition;
      if(record.regrowthHours<record.regrowthThresholdHours||!record.parent)continue;
      record.parent.add(record.object);
      record.object.visible=true;
      record.object.updateMatrixWorld(true);
      WorldService.registerEntity(record.object,{...record.registration,state:{harvestable:true,depleted:false,regrowthHours:0}});
      record.depleted=false;
      record.regrowthHours=0;
      regrown++;regrowing--;
    }
    return {regrowing,regrown,blockedByDevelopment,regrowthCondition:Number(regrowthCondition.toFixed(3)),factors:{moisture:Number(moistureSuitability.toFixed(3)),biomass:Number(biomassSuitability.toFixed(3)),thermal:Number(thermalSuitability.toFixed(3))},model:"depleted resources regrow from regional soil, vegetation and climate conditions; occupied building and settlement clearance zones pause recovery until the footprint is clear; bounded proxy, not species-specific phenology"};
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
      if(planetaryRegionIdentity("haven",local.normalize())!==regionId)continue;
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
      if(planetaryRegionIdentity("haven",local.normalize())!==regionId)continue;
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
      if(planetaryRegionIdentity("haven",localPosition.normalize())!==regionId)continue;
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

  function advanceRegionalNutrientCycle(state,elapsedHours,feeding,wildlife,vegetationGrowth) {
    const beforeNutrients=THREE.MathUtils.clamp(Number(state.soilNutrients??0.5),0,1);
    const beforeOrganic=THREE.MathUtils.clamp(Number(state.organicMatter??0.08),0,1);
    const consumed=Math.max(0,Number(feeding.consumedCount)||0);
    const deaths=Array.isArray(wildlife.deaths)?wildlife.deaths.length:0;
    const births=Array.isArray(wildlife.births)?wildlife.births.length:0;
    // Organic inputs are deliberately conservative proxies: animal waste
    // after successful meals, carcass return, and plant litter from growth.
    const manureInput=consumed*0.006;
    const carcassInput=deaths*0.075;
    const litterInput=Math.max(0,Number(vegetationGrowth)||0)*0.16;
    const organicInput=manureInput+carcassInput+litterInput;
    const decomposition= Math.min(beforeOrganic+organicInput,elapsedHours*(0.0012+beforeNutrients*0.0018));
    const plantUptake=Math.max(0,Number(vegetationGrowth)||0)*0.22;
    const nutrients=THREE.MathUtils.clamp(beforeNutrients+decomposition*0.72-plantUptake,0.02,1);
    const organicMatter=THREE.MathUtils.clamp(beforeOrganic+organicInput-decomposition,0,1);
    state.soilNutrients=Number(nutrients.toFixed(4));
    state.organicMatter=Number(organicMatter.toFixed(4));
    return {
      soilNutrients:state.soilNutrients,organicMatter:state.organicMatter,
      inputs:{animalWaste:Number(manureInput.toFixed(5)),carcassReturn:Number(carcassInput.toFixed(5)),plantLitter:Number(litterInput.toFixed(5)),total:Number(organicInput.toFixed(5))},
      decomposition:Number(decomposition.toFixed(5)),plantUptake:Number(plantUptake.toFixed(5)),
      births,deaths,consumedFoodNodes:consumed,
      fertility:Number((0.35+nutrients*0.65).toFixed(3)),
      model:"bounded regional nutrient proxy; waste, carcass and litter inputs feed an organic-matter pool, decomposition mineralizes nutrients, and vegetation growth draws nutrients"
    };
  }

  function advancePredatorPrey(regionId,elapsedHours) {
    const inRegion=creature=>{
      if(!creature.group||!creature.group.parent)return false;
      creature.group.updateWorldMatrix(true,false);
      const wp=creature.group.getWorldPosition(new THREE.Vector3());
      const lp=planetWorld.worldToLocal(wp.clone());
      return planetaryRegionIdentity("haven",lp.normalize())===regionId;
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
      if(predator.group&&predator.group.parent)predator.group.parent.remove(predator.group);
      const index=ambientFauna.indexOf(predator);if(index>=0)ambientFauna.splice(index,1);
      deaths.push({id:predator.id,species:"stalker",regionId,cause:"starvation_or_illness"});
    }
    return {predatorCount:predators.filter(item=>ambientFauna.includes(item)).length,preyCount:prey.length,hunts,successfulHunts:hunts.filter(item=>item.outcome==="successful-hunt").length,deaths,model:"regional explicit-step hunting; predators target nearby grazers and hoppers, prey may escape, and successful hunts remove prey and restore predator condition"};
  }

  function simulatePlanetaryEcology(options={}) {
    const context=planetaryRegionContext(options);
    const requested=Number(options.elapsedHours);
    if(!Number.isFinite(requested)||requested<=0)return {schema:"kepler-planetary-ecology-step/1",available:false,reason:"POSITIVE_ELAPSED_HOURS_REQUIRED"};
    const elapsedHours=Math.min(24,requested),state=planetaryRegionState(context.regionId,context.climate);
    const moisture=THREE.MathUtils.clamp(Number(context.climate.moistureIndex)||0,0,1);
    const thermal=THREE.MathUtils.clamp(Number(context.climate.temperatureIndex)||0,0,1);
    // Couple mapped hydrology to soil moisture as a bounded adjacency proxy.
    const surfaceWater=terrainWaterQuery({body:"haven",direction:context.direction});
    const waterSignals={coastline:!!surfaceWater.coastline,river:!!(surfaceWater.riverSystems&&surfaceWater.riverSystems.length),lake:!!surfaceWater.lakeCandidate};
    const surfaceWaterInfluence=waterSignals.lake?1:waterSignals.river?0.75:waterSignals.coastline?0.5:0;
    const climateWaterInput=elapsedHours*(0.0015+moisture*0.009);
    const mappedWaterInput=elapsedHours*0.004*surfaceWaterInfluence;
    const waterInput=climateWaterInput+mappedWaterInput;
    const evapotranspiration=elapsedHours*(0.001+thermal*0.004);
    const soilMoisture=THREE.MathUtils.clamp(state.soilMoisture+waterInput-evapotranspiration,0,1);
    const freshWaterAvailability=waterSignals.lake?1:waterSignals.river?0.8:0;
    const wildlifeCount=planetaryFaunaInRegion(context.regionId);
    const foodBefore=regionalWildlifeFood(context.regionId);
    const grazingPressure=Math.min(0.22,wildlifeCount*elapsedHours*0.0008*(foodBefore.foodCoverage===null?0.35:(1-foodBefore.foodCoverage)*0.65+0.35));
    const soilNutrients=THREE.MathUtils.clamp(Number(state.soilNutrients??0.5),0,1);
    const fertility=0.35+soilNutrients*0.65;
    const productivity=THREE.MathUtils.clamp((0.25+moisture*0.5+thermal*0.25)*(0.35+soilMoisture*0.65)*fertility,0.02,1);
    const growth=elapsedHours*0.0028*productivity;
    const vegetationBiomass=THREE.MathUtils.clamp(state.vegetationBiomass+growth-grazingPressure,0,1);
    const ecologicalHealth=THREE.MathUtils.clamp(vegetationBiomass*0.58+soilMoisture*0.27+soilNutrients*0.15,0,1);
    Object.assign(state,{biome:context.climate.biome,vegetationBiomass:Number(vegetationBiomass.toFixed(4)),soilMoisture:Number(soilMoisture.toFixed(4)),ecologicalHealth:Number(ecologicalHealth.toFixed(4)),lastStepAt:Date.now(),totalSimulatedHours:Number((state.totalSimulatedHours+elapsedHours).toFixed(3)),steps:state.steps+1});
    const visual=applyPlanetaryVegetationVisualState(context.regionId,state);
    const feeding=advanceWildlifeFeeding(context.regionId,elapsedHours);
    const wildlife=advanceWildlifeNeeds(context.regionId,elapsedHours,feeding,freshWaterAvailability,thermal);
    const predation=advancePredatorPrey(context.regionId,elapsedHours);
    wildlife.predation=predation;
    wildlife.deaths.push(...predation.deaths);
    wildlife.totalLivingFauna=ambientFauna.filter(creature=>creature.group&&creature.group.parent&&(()=>{
      creature.group.updateWorldMatrix(true,false);
      const lp=planetWorld.worldToLocal(creature.group.getWorldPosition(new THREE.Vector3()));
      return planetaryRegionIdentity("haven",lp.normalize())===context.regionId;
    })()).length;
    const nutrientCycle=advanceRegionalNutrientCycle(state,elapsedHours,feeding,wildlife,growth);
    const developmentZones=collectEcologyPlacementZones(scene);
    const resourceRegrowth=advanceRegionalResourceRegrowth(context.regionId,elapsedHours,state,context.climate,developmentZones);
    const food=regionalWildlifeFood(context.regionId);
    return {schema:"kepler-planetary-ecology-step/15",available:true,regionId:context.regionId,elapsedHours,biome:context.climate.biome,wildlifeCount,food,feeding,wildlife,nutrientCycle,resourceRegrowth,hydrology:{waterSignals,surfaceWaterInfluence,freshWaterAvailability,model:"5-degree mapped-water adjacency proxy; river and lake candidates provide bounded freshwater access signal, coastline alone does not"},productivity:Number(productivity.toFixed(3)),changes:{vegetationGrowth:Number(growth.toFixed(4)),grazingPressure:Number(grazingPressure.toFixed(4)),waterInput:Number(waterInput.toFixed(4)),climateWaterInput:Number(climateWaterInput.toFixed(4)),mappedWaterInput:Number(mappedWaterInput.toFixed(4)),surfaceWaterInfluence:Number(surfaceWaterInfluence.toFixed(2)),evapotranspiration:Number(evapotranspiration.toFixed(4)),soilNutrients:Number(state.soilNutrients.toFixed(4)),organicMatter:Number(state.organicMatter.toFixed(4))},state:{...state},visual,limits:{regionalCell:"30-degree geographic region",maximumStepHours:24,clock:"explicit caller-supplied time",visualChanges:"foliage color, vegetation crown/shrub size and land-surface color respond to regional biomass and soil moisture; changes are reversible from stored baseline colors and transforms, while terrain geometry and plant counts remain unchanged",populationChanges:"same-species pairing, 72-hour gestation, live offspring and starvation-related mortality are processed only during explicit simulation steps",nutrientModel:"regional organic-matter and soil-nutrient proxy; not a chemical soil simulation",waterModel:"regional soil-moisture proxy influenced by mapped coastline, river and lake adjacency; not groundwater or fluid simulation"}};
  }
  return Object.freeze({
    observe: planetaryEcologyObserve,
    simulateRegion: simulatePlanetaryEcology,
    applyVegetationVisualState: applyPlanetaryVegetationVisualState,
    regions() { return Array.from(planetaryEcologyRegions.values(),state=>({...state})); },
    get regionCount() { return planetaryEcologyRegions.size; }
  });
})();
