  // ============================================================
  // PUBLIC API
  // ============================================================


  ActionService.register("ecology.harvest_nearest", {
    description: "Harvest the nearest Haven resource node within 3.8 m of the shared player/agent actor; no entity ID required.",
    params: {},
    run() {
      const state=getAgentState();
      const position=state&&state.self&&state.self.positionM;
      if(!position)return {ok:false,reason:"PLAYER_NOT_READY"};
      const target=nearestEcologyResource(position,3.8);
      if(!target)return {ok:false,reason:"NO_RESOURCE_IN_REACH",maxDistanceM:3.8};
      const result=harvestEcologyResource(target.id,{position,maxDistance:3.8});
      return {...result,targetDistanceM:target.distance,targetSelection:"nearest available resource within 3.8 m"};
    }
  });

  ActionService.register("ecology.harvest", {
    description: "Harvest a nearby Haven resource node by stable One World entity ID.",
    params: { id: "resource entity ID" },
    run(params) {
      const state = getAgentState();
      const position = state && state.self && state.self.positionM;
      if (!position) return { harvested:false, reason:"PLAYER_NOT_READY" };
      return harvestEcologyResource(params.id, { position, maxDistance:3.8 });
    }
  });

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

  function phase4AcceptanceAudit() {
    const capabilities = {
      terrainProfiles: typeof terrainDirectionSample === "function" && typeof terrainWorldSample === "function",
      climateQueries: typeof terrainClimateQuery === "function",
      hydrologyQueries: typeof terrainWaterQuery === "function",
      regionalEcology: typeof simulatePlanetaryEcology === "function" && typeof planetaryEcologyObserve === "function",
      visibleEcologyFeedback: typeof applyPlanetaryVegetationVisualState === "function",
      settlementCultivation: typeof advanceRanchProduction === "function" && typeof compostRanchPlots === "function",
      sharedWorldRegistry: !!(worldEntities && typeof queryWorldEntities === "function"),
      sharedAgentActions: !!(ActionService && typeof agentCommand === "function")
    };
    const milestones = [
      {
        id:"4.1", name:"Environmental integration",
        implementation:capabilities.terrainProfiles && capabilities.climateQueries && capabilities.hydrologyQueries && capabilities.regionalEcology ? "foundation-present" : "missing",
        evidence:["deterministic terrain profiles","coarse climate descriptors","cached hydrology queries","explicit-step regional ecology"],
        limitations:["climate and hydrology remain coarse proxies","no physical weather or fluid simulation"],
        acceptance:"Demonstrate environmental inputs changing regional ecological state in a controlled in-game test."
      },
      {
        id:"4.2", name:"Visible environmental consequences",
        implementation:capabilities.visibleEcologyFeedback && capabilities.settlementCultivation ? "partial" : "missing",
        evidence:["regional ecology changes foliage color, reversibly scales canopy/shrub instances and tints the affected land-surface vertices","Ranch cultivation meshes respond to explicit growth steps"],
        limitations:["surface response changes vertex color only; it does not deform terrain or simulate soil chemistry","visual feedback has not been verified in live gameplay"],
        acceptance:"Show a controlled environmental change producing a visible, repeatable world change at the affected location."
      },
      {
        id:"4.3", name:"Functional settlements",
        implementation:capabilities.settlementCultivation && typeof ranchFloraMarketSnapshot === "function" ? "partial" : "missing",
        evidence:["Ranch market and stock","explicit-step cultivation plots","NPC interaction and quest actions"],
        limitations:["Ranch population is a small proxy, not a functioning autonomous settlement population","cultivation and market state are session-local"],
        acceptance:"Demonstrate a settlement with useful resident activity, player-facing interactions and environmental dependencies working together."
      },
      {
        id:"4.4", name:"Shared human and agent simulation contract",
        implementation:capabilities.sharedWorldRegistry && capabilities.sharedAgentActions ? "foundation-present" : "missing",
        evidence:["shared One World entity registry","common action registry","agent state, intent and command API","world interaction and physics queries"],
        limitations:["shared API presence does not prove parity in actual play","cross-controller behavior has not been verified in live gameplay"],
        acceptance:"Complete the same observation and interaction task through a human player and an agent, with consistent world results."
      }
    ];
    const complete = milestones.every(item => item.implementation === "complete");
    return {
      schema:"kepler-phase-4-acceptance-audit/1",
      phase:4,
      title:"Interconnected World Simulation",
      status:complete ? "complete" : "incomplete",
      release:CONFIG.version,
      auditMode:"read-only capability and implementation review; does not advance simulation or mutate world state",
      capabilities,
      milestones,
      completionGate:[
        "Environmental inputs measurably affect regional ecology.",
        "Those changes produce visible, repeatable consequences in the world.",
        "At least one settlement operates through meaningful resident, player and environmental interactions.",
        "A human and an agent can perform equivalent observations and actions against the same world state.",
        "All four milestone acceptance tests pass in live gameplay."
      ],
      gameplayVerification:"not-performed-by-this-audit",
      nextWork:"Address the unmet acceptance criteria; do not add further resource-accounting mechanics unless they are necessary to pass a specific criterion."
    };
  }

  window.KeplerReach = {
    version: CONFIG.version,
    project: {
      phase4: {
        audit: phase4AcceptanceAudit,
        describe() {
          return {
            schema:"kepler-phase-4-acceptance-audit/1",
            purpose:"Finite acceptance gate for Phase 4; close the phase only when every milestone passes its live gameplay test.",
            method:"KeplerReach.project.phase4.audit()",
            readOnly:true
          };
        }
      }
    },
    world: {
      schema: WORLD_SCHEMA_VERSION,
      get revision() { return worldRevision; },
      get size() { return worldEntities.size; },
      register: registerWorldEntity, registerPhysical: registerPhysicalWorldEntity, get: getWorldEntity, list: listWorldEntities,
      query: queryWorldEntities,
      colliders(options={}) { return WorldService.queryEntities({...options,tag:"collision"}); },
      supports(options={}) { return WorldService.queryEntities({...options,tag:"walkable"}); },
      gravityFields(options={}) { return WorldService.queryEntities({...options,tag:"gravity-field"}); },
      boundaries(options={}) { return WorldService.queryEntities({...options,tag:"world-boundary"}); },
      spatial: {
        query: queryWorldSpatial,
        nearby(options={}) { return queryWorldSpatial(options); },
        nearest: nearestWorldSpatial
      },
      interactions: {
        query: queryPhysicalInteractions,
        nearby: discoverPhysicalInteractions,
        discover: discoverPhysicalInteractions,
        forActor(actor,options={}) {
          let center=worldVector(actor);
          if(!center&&actor&&actor.isObject3D){const point=actor.getWorldPosition(new THREE.Vector3());center=[point.x,point.y,point.z];}
          if(!center)throw new TypeError("Actor discovery requires a world position or Object3D.");
          return discoverPhysicalInteractions({...options,center});
        }
      },
      terrain: {
        schema:"kepler-terrain/15",
        describe() { return {schema:"kepler-terrain/15",authority:"deterministic planetary surface profiles; rendered meshes are representations, not the source of terrain truth",bodies:["haven","moon"],landforms:["ocean-basin","plain","rolling-hills","valley","plateau","mountain-chain","crater-basin","crater-rim","rolling-plains"],regions:{model:"stable latitude/longitude grid",latitudeDegrees:30,longitudeDegrees:30,latitudeBands:6,longitudeBands:12,identity:"body-latNN-lonNN",naming:"stable body and grid coordinates; not derived from local landform",representativeSample:"region center direction; not an area-wide majority classification",note:"Region identity and name remain stable across local landform changes. localLandform describes the queried point; representativeLandform and centerElevation describe one deterministic center sample."},units:"metres; one world unit is approximately one metre",methods:["sample({body,direction})","sampleAt({body,position})","regionAt({body,direction})","regionAt({body,position})","features.at({body,direction})","features.at({body,position})","climate.at({body,direction})","climate.at({body,position})","hydrology.at({body,direction})","hydrology.at({body,position})"],features:{model:"continuous profile-derived feature fields",classes:["mountain-chain","valley","plateau","rolling-hills","plain","ocean-basin","crater-basin","crater-rim","rolling-plains"],regionalSummary:"nine deterministic interior samples; descriptive estimate, not area-weighted"},note:"Terrain queries return elevation, surface radius, landform, feature descriptor, stable geographic region and shared profile values. Feature fields are descriptive and do not alter terrain elevation. sampleAt additionally returns world-space surface position, terrain normal and slope."}; },
        sample(options={}) { return terrainDirectionSample(options.body,options.direction); },
        sampleAt(options={}) { return terrainWorldSample(options.body,options.position); },
        regionAt(options={}) { return terrainRegionQuery(options); },
        hydrology: {
          at(options={}) { return terrainHydrologyQuery(options); },
          basinAt(options={}) { return terrainHydrologyBasinQuery(options); },
          flowAt(options={}) { return terrainHydrologyFineFlowQuery(options); },
          network(options={}) { return terrainHydrologyFineNetworkSummary(options); },
          waterAt(options={}) { return terrainWaterQuery(options); },
          waters(options={}) { return terrainWaterGeographySummary(options); },
          rendered() { return terrainWaterRenderingSummary(); },
          trace(options={}) { return terrainHydrologyQuery(options); },
          describe() { return {model:"5-degree global drainage lattice with stable watershed identities, plus local deterministic downhill traces",methods:["hydrology.at({body,direction|position})","hydrology.trace({body,direction|position})","hydrology.basinAt({body,direction|position})","hydrology.flowAt({body,direction|position})","hydrology.network({body,includeNodes})","hydrology.waterAt({body,direction|position})","hydrology.waters({body,includeGeometry})","hydrology.rendered()"],outputs:["stable watershed IDs","downstream region links","upstream region lists","5-degree drainage accumulation","candidate river corridors","coastline adjacency","river-system paths","closed-basin lake candidates","local downhill trace"],luna:"unavailable; airless body with no assumed surface-water network",limitations:"5-degree grid graph, not a high-resolution watershed survey; accumulation is contributing cell count, not water volume; lake and river records are geographic candidates, not rendered or physically simulated water"}; }
        },
        climate: {
          at(options={}) { return terrainClimateQuery(options); },
          describe() { return {model:"latitude/elevation thermal proxy and local ocean-adjacency moisture proxy for Haven; airless-body baseline for Luna",outputs:["temperatureIndex","moistureIndex","maritimeInfluence","climateClass","aridity","biome"],regionSummary:"nine deterministic samples per geographic region",limitations:"coarse procedural classification only; no atmospheric circulation, precipitation, seasonal cycle, water flow or weather simulation"}; }
        },
        features: {
          at(options={}) { return terrainFeatureQuery(options); },
          namedAt(options={}) {
            const info=terrainBodyInfo(options.body);
            let direction;
            if(options.position!==undefined) {
              if(!info.root)throw new Error("Terrain body is not initialized yet.");
              info.root.updateWorldMatrix(true,false);
              const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(
                Number(options.position&&(options.position.x??options.position[0]))||0,
                Number(options.position&&(options.position.y??options.position[1]))||0,
                Number(options.position&&(options.position.z??options.position[2]))||0
              );
              direction=info.root.worldToLocal(p).normalize();
            } else direction=options.direction;
            return terrainNamedFeatureQuery(info.id,direction);
          },
          list(options={}) { return terrainFeatureCatalogueQuery(options); },
          describe() { return {model:"stable named spherical feature identities layered over continuous profile-derived terrain fields",methods:["features.at({body,direction})","features.namedAt({body,direction|position})","features.list({body})","features.list({body,id})"],identity:"deterministic body and geographic seed IDs; lunar crater IDs follow the six established crater centers",coverage:"spherical influence footprints can overlap multiple 30-degree regions; region coverage uses nine deterministic interior samples",note:"Named features are descriptive geographic records. This release does not alter terrain elevation, geometry, movement or collision."}; }
        },
        get regionGrid() { return {...TERRAIN_REGION_GRID}; },
        get bodies() { return [{id:"haven",radius:CONFIG.planetRadius,active:activeSurfaceBody==="haven"},{id:"moon",radius:CONFIG.moonRadius,active:activeSurfaceBody==="moon"}]; }
      },
      // Phase 4: a common environmental observation surface. This is
      // deliberately read-only; hydrology is opt-in because its first query
      // may construct the cached global drainage/water geography.
      environment: {
        observe(options={}) {
          const body=String(options.body||"haven").toLowerCase();
          if(body!=="haven"&&body!=="moon")throw new TypeError("Environment observations support 'haven' or 'moon'.");
          const hasPosition=options.position!==undefined;
          const hasDirection=options.direction!==undefined;
          if(hasPosition===hasDirection)throw new TypeError("Provide exactly one of position or direction.");
          const query=hasPosition?{body,position:options.position}:{body,direction:options.direction};
          const surface=hasPosition?terrainWorldSample(body,options.position):terrainDirectionSample(body,options.direction);
          const result={
            schema:"kepler-environment-observation/1",
            body,
            location:{direction:surface.direction,region:surface.region&&surface.region.id?surface.region:surface.region},
            surface:{
              elevation:surface.elevation,
              land:surface.land,
              landform:surface.landform,
              feature:surface.feature,
              slopeDegrees:surface.slopeDegrees??null,
              normal:surface.terrainNormal??null
            },
            climate:surface.climate,
            sources:{
              terrain:"authoritative deterministic planetary terrain profile",
              climate:"coarse latitude/elevation and ocean-adjacency proxy",
              hydrology:"not queried"
            },
            model:{mode:"read-only observation",simulationAdvanced:false}
          };
          if(options.includeHydrology===true) {
            result.hydrology=terrainWaterQuery(query);
            result.sources.hydrology="cached 5-degree drainage and provisional water-geography layer";
          }
          if(body==="haven"&&options.includeEcology!==false) {
            result.ecology=planetaryEcologyObserve({
              ...query,
              radius:options.radius,
              ...(hasPosition?{}:{position:undefined})
            });
          }
          return result;
        },
        describe() {
          return {
            schema:"kepler-environment-observation/1",
            methods:["world.environment.observe({body,position|direction})"],
            optional:["includeHydrology:true","includeEcology:false","radius"],
            outputs:["terrain elevation and landform","terrain feature fields","climate and biome proxy","stable geographic region","optional hydrology/water geography","optional local Haven ecology"],
            guarantees:["read-only","does not advance ecological simulation","does not modify terrain, water or world entities"],
            limitations:"Climate is a coarse proxy; hydrology is a cached geographic model rather than fluid simulation; ecology is included only for Haven."
          };
        }
      },
      simulation: {
        evaluateActor: evaluateActorPhysics,
        probeActor: evaluateActorPhysics,
        resolveActorStep: resolvePhysicalActorStep,
        moveActor: resolvePhysicalActorStep,
        captureSupportFrame: captureSupportFrame,
        carryActorWithSupport: carryActorWithSupport,
        refreshSupportFrame: refreshSupportFrame,
        describe() { return {mode:"shared actor movement, physical observation and moving-support attachment",inputs:["actor or position","from","to","up","forward","radius","height","lookAhead","includeSupport","support","exclude","support Object3D","captured support frame","orientation up/forward"],outputs:["gravity vector","terrain/support contact","solid collision and sliding","world-boundary crossing","nearby physical entities","moving-platform position and rotation carry"],note:"Built-in and external controllers share swept-capsule collision and can attach arbitrary actors to moving supports; support deltas preserve world transforms through nested parent hierarchies."}; }
      },
      setState: setWorldEntityState, setTransform: setWorldEntityTransform,
      refresh: refreshWorldEntities, remove: removeWorldEntity, snapshot: worldSnapshot
    },
    ecology: {
      // Read-only integration view of the Living World Foundation. This
      // summarizes existing subsystems without advancing any simulation.
      status() {
        const fauna=getFaunaState({limit:100});
        const species={};
        const behaviors={};
        for(const creature of fauna.creatures) {
          species[creature.species]=(species[creature.species]||0)+1;
          behaviors[creature.behavior]=(behaviors[creature.behavior]||0)+1;
        }
        const resources=ecologyResourceSnapshot();
        const habitats=WorldService.listEntities({kind:"ecological-habitat",limit:100});
        const habitatSummaries=habitats.map(habitat=>{
          const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500}).filter(item=>item.parentId===habitat.id);
          const population={flora:0,fauna:0,staff:0};
          for(const resident of residents) {
            const category=resident.metadata&&resident.metadata.category;
            if(Object.prototype.hasOwnProperty.call(population,category))population[category]++;
          }
          return {id:habitat.id,name:habitat.name||habitat.metadata&&habitat.metadata.name||habitat.id,residentCount:residents.length,population};
        });
        const vegetation=planetWorld&&planetWorld.userData&&planetWorld.userData.krBiomeVegetation
          ?{...planetWorld.userData.krBiomeVegetation}:null;
        const simulatedRegions=planetaryEcologyRegions.size;
        const residentCount=habitatSummaries.reduce((sum,item)=>sum+item.residentCount,0);
        const wildlifeKinds=new Set(ambientFauna.map(creature=>creature.kind));
        const criteria={
          outdoorVegetation:!!vegetation,
          harvestableResources:ecologyResourceNodes.size>0,
          predatorPreyWildlife:wildlifeKinds.has("stalker")&&(wildlifeKinds.has("grazer")||wildlifeKinds.has("hopper")),
          enclosedHabitatResidents:habitatSummaries.length>0&&residentCount>0,
          boundedEcologicalSimulation:typeof simulatePlanetaryEcology==="function"&&typeof HabitatEcologyService.simulate==="function",
          sharedWorldAndAgentAccess:typeof getWorldEntity==="function"&&typeof queryWorldSpatial==="function"&&typeof getAgentState==="function"
        };
        const missingCriteria=Object.entries(criteria).filter(([,passed])=>!passed).map(([name])=>name);
        const phaseReady=missingCriteria.length===0;
        return {
          schema:"kepler-ecology-status/2",
          version:CONFIG.version,
          phase:"3",
          phaseName:"Living World Foundation",
          readiness:phaseReady?"ready-for-phase-closure":(vegetation||fauna.creatureCount||habitatSummaries.length?"foundation-initialized-incomplete":"awaiting-world-initialization"),
          subsystems:{
            outdoorVegetation:{available:!!vegetation,summary:vegetation},
            harvestableResources:{available:ecologyResourceNodes.size>0,registeredNodes:ecologyResourceNodes.size,activeNodes:resources.nodes.filter(item=>!item.depleted).length,depletedAwaitingRegrowth:resources.nodes.filter(item=>item.depleted).length,inventory:resources.inventory},
            wildlife:{available:fauna.creatureCount>0,creatureCount:fauna.creatureCount,returned:fauna.returned,species,behaviors},
            enclosedHabitats:{available:habitatSummaries.length>0,count:habitatSummaries.length,habitats:habitatSummaries},
            planetaryEcology:{available:true,simulatedRegionCount:simulatedRegions,simulationMode:"explicit-step"},
            habitatEcology:{available:habitatSummaries.length>0,simulationMode:"explicit-step"}
          },
          integration:{worldEntityRegistry:true,sharedSpatialQueries:true,agentAccessibleObservations:true,ecologySimulationAutomaticallyAdvances:false},
          phase3ExitCriteria:{
            ...criteria,
            wildlifeAndFoodWeb:criteria.predatorPreyWildlife,
            allSatisfied:phaseReady,
            missing:missingCriteria
          },
          knownLimits:[
            "Vegetation instances are visual scenery, not individually harvestable plants.",
            "Regional climate, soil, nutrients and carrying capacity are bounded ecological proxies.",
            "Planetary and habitat ecology advance only when their explicit simulation methods are called.",
            "The current planetary wildlife population is local to the Haven settlement area; this is not a planet-wide migration simulation.",
            "Habitat residents and planetary wildlife are separate populations."
          ],
          note:"Read-only integration snapshot. Calling status() does not advance ecological time or modify world state."
        };
      },
      planetary: {
        observe(options={}) { return planetaryEcologyObserve(options); },
        simulateRegion(options={}) { return simulatePlanetaryEcology(options); },
        regions() { return Array.from(planetaryEcologyRegions.values(),state=>({...state})); },
        describe() { return {schema:"kepler-planetary-ecology/8",body:"haven",regionGrid:"6 latitude bands x 12 longitude bands; 30 degrees per cell",features:["native stalker predator species","explicit-step predator-prey hunting and prey escape","predator hunger, energy, health and hunting cooldown","predation mortality returns organic matter to the regional nutrient cycle","regional biome and climate context","nearby live wildlife observations","nearby harvestable resource observations","explicit-step vegetation biomass and soil moisture model","regional foliage color response to simulated ecological condition","harvested resource-node regrowth","regional edible plant availability and herbivore food-coverage observations","ground herbivores seek nearby edible nodes and feed","explicit ecology steps consume food nodes and schedule their regrowth","individual herbivore hunger, energy and health condition","regional carrying-capacity and reproductive-readiness estimates","soil organic-matter pool and nutrient mineralization","animal waste, carcass and plant-litter nutrient return","soil fertility feedback into vegetation productivity"],limits:["coarse regional proxies","no automatic ticking","nutrient values are ecological proxies, not measured chemistry","Luna remains airless and biologically inactive"]}; }
      },
      fauna: getFaunaState,
      habitats: {
        list() { return WorldService.queryEntities({kind:"ecological-habitat",limit:100}); },
        ecosystem(id="habitat:solar-commons-geode",options={}) { return HabitatEcologyService.observe(id,options); },
        foodWeb(id="habitat:solar-commons-geode",options={}) { return HabitatEcologyService.observe(id,options).foodWeb||{model:"unavailable",relationshipCount:0,relationships:[]}; },
        simulate(id="habitat:solar-commons-geode",options={}) { return HabitatEcologyService.simulate(id,options); },
        setEnvironment(id="habitat:solar-commons-geode",patch={}) { return HabitatEcologyService.setEnvironment(id,patch); },
        environment(id="habitat:solar-commons-geode") { const item=WorldService.getEntity(id); return item&&item.kind==="ecological-habitat"?{habitatId:id,...HabitatEcologyService.environmentSnapshot(item)}:null; },
        ecologicalState(id="habitat:solar-commons-geode") { return HabitatEcologyService.state(id); },
        get(id) { const item=WorldService.getEntity(id); return item && item.kind==="ecological-habitat" ? item : null; },
        residents(id="habitat:solar-commons-geode",options={}) {
          const limit=Math.max(1,Math.min(500,Number(options.limit)||100));
          return WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500})
            .filter(item=>item.parentId===id).slice(0,limit);
        },
        nearbyResidents(position,radius=25,id="habitat:solar-commons-geode") {
          const center=worldVector(position);
          if(!center||!center.every(Number.isFinite))throw new TypeError("Habitat resident queries require a finite world-space position.");
          return WorldService.queryEntities({center,radius,kind:"ecological-resident",tag:"habitat-resident",limit:500})
            .filter(item=>item.parentId===id);
        },
        population(id="habitat:solar-commons-geode") {
          const residents=this.residents(id,{limit:500});
          const count=category=>residents.filter(item=>item.metadata&&item.metadata.category===category).length;
          return {habitatId:id,total:residents.length,flora:count("flora"),fauna:count("fauna"),staff:count("staff"),residentIds:residents.map(item=>item.id)};
        },
        describe() { return {schema:"kepler-ecological-habitats/6",types:["enclosed-geodesic-biodome"],residentKinds:["flora","fauna","staff"],features:["stable resident IDs","parent habitat membership","world-space live resident positions","population snapshots","live proximity-based food-web opportunities","explicit-step plant biomass regeneration","proximity-based herbivore feeding","resident hunger and energy state","controllable temperature, light, water reserve and air quality","environment-dependent plant growth and animal hydration/health","visible biomass-driven plant fullness and health-driven fauna posture cues"],note:"Ecology advances only when simulate() is called with positive elapsedHours; no background timer, reproduction, mortality, visual growth, or full atmospheric/weather simulation."}; }
      },
      resources: {
        list: ecologyResourceSnapshot,
        inventory: ecologyResourceInventorySnapshot,
        harvest(id, options={}) { return harvestEcologyResource(id, options); },
        nearby(position, radius=20) { return WorldService.queryEntities({center:position,radius,kind:"ecology-resource",limit:100}); },
        describe() { return {schema:"kepler-ecology-resources/1",resourceTypes:["medicinal-herb","wild-berries","tree-resin"],interaction:"proximity-checked harvest by stable entity ID",rangeMetres:3.8,persistence:"current game session",collision:"non-solid",integration:"One World entity registry"}; }
      },
      describe() { return {schema:"kepler-ecology/7",species:["grazer","hopper","mote","stalker"],observations:["stable id","world position","surface up vector","behavior state","release state","collision-resolved locomotion","gravity","terrain support","nearby solid obstacle","observation timestamp"],probeRateHz:4,movement:"Ground grazers and hoppers use smoothed procedural steering targets, damped heading changes, time-scaled speed limits, stable position anchors, non-accumulative surface bobbing and strict shared solid collision; startle responses persist briefly to avoid threshold flicker. Fauna mesh frustum culling is disabled to prevent intermittent disappearance from stale child bounds; hovering motes retain their flight-like drift.",note:"Fauna steering and species behavior remain procedural; resolved locomotion is exposed in each snapshot."}; }
    },
    scale: WORLD_SCALE,
    apiVersion: API_SCHEMA_VERSION,
    // ---- Unified control + observation API (humans, scripts, LLM agents) ----
    state: getAgentState,
    input: {
      set: ControlService.setIntent,
      clear: ControlService.clearIntent,
      current() { return ControlService.frameIntent; },
      get agentIntent() { return ControlService.agentIntent; },
      get mode() { return ControlService.mode; },
      schema: INTENT_FIELDS
    },
    actions: { list: ActionService.list, run: ActionService.execute, define: ActionService.register },
    agent: {
      describe: describeAgentApi,
      state: getAgentState,
      command: agentCommand,
      drive(intent, ms) { return agentCommand({ intent, hold: ms === undefined ? 1000 : ms, stop: true }); },
      guide: agentGuide
    },
    characters: {
      list() { return CharacterOwnershipService.list().map(c => ({ id: c.id, name: c.name, role: c.role, description: c.description, usernames: c.usernames.slice(), claim: CharacterOwnershipService.hasClaim(c.id) ? characterSummary(c.id) : null })); },
      get active() { return characterSummary(); },
      claim: claimCharacter,
      release: releaseCharacter,
      handoff: handoffCharacter,
      reclaim(opts) { return handoffCharacter("human", opts); },
      register: registerCharacter,
      bindUsername,
      autoClaim: autoClaimCharacter
    },
    registerControllable,
    events() { return statusLog.slice(); },
    spacecraft:{get parked(){return shipParked;},brake:brakeShip,park(value){return setShipParked(value===undefined?true:!!value);}},
    physics:{
      model:"shared-body-mass-gravity-field-collision-boundary-and-support-surface-framework",
      worldSchema: WORLD_SCHEMA_VERSION,
      get worldEntityCount(){return worldEntities.size;},
      gravitationalConstant:PHYSICS_G,
      kineticField:{movement:"fixed-speed while thrust is held; immediate stop on release",speed:24,inertia:false,drift:false,momentumConservation:false,gravity:"queried from reusable local gravity fields"},
      jetpack:{movement:"legacy compatibility alias for Kinetic Field",speed:24,inertia:false,drift:false,momentumConservation:false},
      get bodies(){return Array.from(physicalBodies.values()).map(b=>({id:b.id,kind:b.kind,massKg:b.massKg,densityKgM3:b.densityKgM3,structuralStrength:b.structuralStrength,material:b.material,instanceId:b.instanceId}));},
      get gravityFields(){return Array.from(gravityFields.values()).map(f=>({id:f.id,shape:f.shape,priority:f.priority||0,magnitude:f.magnitude||f.surfaceGravity}));},
      get supportSurfaces(){return walkableSurfaces.map(o=>({id:o.userData.krWalkableSurface,name:o.name||"",visible:o.visible}));},
      get collisionDiagnostics(){
        const stats={...solidCollisionStats};
        stats.worldColliderEntities=Array.from(worldEntities.values()).filter(e=>e.lifecycle==="active"&&e.tags.includes("collision")).length;
        stats.worldWalkableEntities=Array.from(worldEntities.values()).filter(e=>e.lifecycle==="active"&&e.tags.includes("walkable")).length;
        return {
          frame:solidFrame,cellSize:SOLID_SPATIAL_CELL_SIZE,
          maxCellsPerCollider:SOLID_SPATIAL_MAX_CELLS_PER_COLLIDER,
          ...stats,
          candidateReduction:stats.candidateReferences>0
            ?1-(stats.narrowPhaseTests/Math.max(1,stats.candidateReferences)):0
        };
      },
      get supportDiagnostics(){
        return {
          frame:solidFrame,registeredSurfaces:walkableSurfaces.length,
          ...supportSampleStats
        };
      },
      registerSupportSurface(mesh,id){return registerWalkableSurface(mesh,id);},
      registerBody(object,profile){return registerPhysicalBody(object,profile);},
      registerGravityField(id,field){return registerGravityField(id,field);},
      gravityAt(position){const v=queryGravityField(position);return v?{field:v.id,kind:v.kind,magnitude:v.magnitude,up:{x:v.up.x,y:v.up.y,z:v.up.z}}:null;},
      astronomy:{havenDaySeconds:HAVEN_DAY_SECONDS,havenYearSeconds:HAVEN_YEAR_SECONDS,lunaOrbitSeconds:LUNA_ORBIT_SECONDS,lastStopOrbitSeconds:LAST_STOP_ORBIT_SECONDS,orbitalTimeScale:"game-scaled; local gravity fields use inverse-square falloff"},
      bodiesByName:{haven:{surfaceGravity:BODY_PHYSICS.haven.gravity,escapeVelocity:Math.sqrt(2*BODY_PHYSICS.haven.gravity*BODY_PHYSICS.haven.radius)},luna:{surfaceGravity:BODY_PHYSICS.moon.gravity,escapeVelocity:Math.sqrt(2*BODY_PHYSICS.moon.gravity*BODY_PHYSICS.moon.radius)}},
      player:{jumpSpeed:PLAYER_JUMP_SPEED,get inSpaceFlight(){return playerInSpaceFlight;},get flightSpeed(){return playerFlightVelocity?playerFlightVelocity.length():0;}}
    },
    characterController:{type:"planet-radial-heightfield-controller",height:PLAYER_CAPSULE.height,radius:PLAYER_CAPSULE.radius,verticalWallThresholdDegrees:PLAYER_CAPSULE.verticalWallThresholdDegrees,stepHeightBlocked:false,gravity:{haven:BODY_PHYSICS.haven.gravity,luna:BODY_PHYSICS.moon.gravity},jumpSpeed:PLAYER_JUMP_SPEED},
    controls:{flight:"left joystick steers 3D yaw/pitch; hold BOOST to launch and accelerate along the flight nose; drag the open right half of the screen to orbit the chase camera independently; center button recenters the view; release BOOST to stop powered horizontal movement and descend under local gravity; no retained horizontal momentum; keyboard arrows lift/descend and strafe",buggy:"joystick drives, D-pad orbits camera",explorer:"WASD walk; hold Space/BOOST to launch; X fires ray gun"},
    equipment:{kineticField:{get thrusting(){return explorerEquipment.thrusting;}},jetpack:{get thrusting(){return explorerEquipment.thrusting;}},rayGun:{fire:fireRayGun,get shots(){return explorerEquipment.shots;},get hits(){return explorerEquipment.hits;},get oreMined(){return explorerEquipment.oreMined;}},get practiceTargets(){return explorerEquipment.targets.length;},get voxel(){return voxelWorld?voxelWorld.stats:null;}},
    seed: CONFIG.seed,
    game:{get credits(){return ranchGame.credits;},get inventory(){return ranchGame.inventory.map(x=>({...x}));},get quests(){return ranchGame.quests.map(x=>({...x}));},buy(name){return buyRanchItem(name);},addCredits(amount){const n=Math.floor(Number(amount));if(!Number.isFinite(n)||n<=0||n>100000)return false;ranchGame.credits+=n;return true;}},
    npc:{snapshot(){return {characters:[{id:"lemmy",name:"Lemmy",role:"Ranch owner",dialogue:ranchGame.dialogue}],credits:ranchGame.credits,inventory:ranchGame.inventory.map(x=>({...x})),quests:ranchGame.quests.map(x=>({...x}))};},action(c){if(!c||c.character!=="lemmy")return {ok:false,error:"Unknown character"};if(c.action==="talk"){ranchGame.dialogue=String(c.text||"Howdy, partner.").slice(0,240);return {ok:true,dialogue:ranchGame.dialogue};}if(c.action==="buy")return {ok:buyRanchItem(String(c.item||"")),credits:ranchGame.credits};if(c.action==="offer_quest"){acceptRanchQuest();return {ok:true};}return {ok:false,error:"Action not permitted"};}},
    vehicle:{get occupants(){return havenBuggy?Array.from(havenBuggy.userData.occupants.values()).map(({id,type,label,slot})=>({id,type,label,slot})):[];},board(spec){return addVehicleOccupant(spec);},leave(id){return removeVehicleOccupant(id);},get capacity(){return havenBuggy?{...havenBuggy.userData.capacity}:{seats:2,cargo:2};}},
    models: {
      get registered() { return listModularModels(); },
      register(id, specification) { return registerModularModel(id, specification); },
      load(id, options) { return loadModularModel(id, options || {}); },
      loadGeorge() { return loadGeorgeExplorer(); },
      loadTrashCanRobot() { return loadTrashCanExplorer(); },
      selectCharacter(id) { return selectExplorerCharacter(id); },
      get activeCharacter() { return activeExplorerCharacter; },
      get georgeReady() { return !!(georgeExplorer && georgeExplorer.ready); },
      get trashCanRobotReady() { return !!(trashCanExplorer && trashCanExplorer.ready); },
      createSocket(host, name, transform) { return createModelSocket(host, name, transform || {}); },
      attach(host, socketName, moduleObject) { return attachModelModule(host, socketName, moduleObject); },
      get loadedCount() { return modularModels.instances.size; },
      get loaderStatus() {
        return modularModels.loaderPromise ? "requested" : "not-requested";
      }
    },

    destroy() {
      destroyed = true;

      cancelAnimationFrame(animationFrame);

      cleanup.forEach(fn => fn());

      if (renderer) {
        renderer.dispose();

        renderer.domElement.remove();
      }

      if (navLabel && navLabel.parentNode) navLabel.remove();
      if (landingButton && landingButton.parentNode) landingButton.remove();
      if (disembarkButton && disembarkButton.parentNode) disembarkButton.remove();
      if (boardShipButton && boardShipButton.parentNode) boardShipButton.remove();
      if (cameraButton && cameraButton.parentNode) cameraButton.remove();
      for(const c of [boostButton,fireButton,digButton,equipmentReadout,aimReticle])if(c&&c.parentNode)c.remove();
      explorerEquipment.targets.forEach(t=>{if(t.parent)t.parent.remove(t);t.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>m.dispose&&m.dispose());}});});
      explorerEquipment.beams.forEach(b=>{if(b.object.parent)b.object.parent.remove(b.object);b.object.geometry.dispose();b.object.material.dispose();});
      if (buggyInteractButton && buggyInteractButton.parentNode) buggyInteractButton.remove();
      if (habitatGateButton && habitatGateButton.parentNode) habitatGateButton.remove();
      if (modelWorkshopButton && modelWorkshopButton.parentNode) modelWorkshopButton.remove();
      if (modelWorkshopPanel && modelWorkshopPanel.parentNode) modelWorkshopPanel.remove();
      if (modelWorkshopPreview) disposeWorkshopObject(modelWorkshopPreview);
      if (activeShipModel) disposeWorkshopObject(activeShipModel);
      modelWorkshopPreview = null;
      activeShipModel = null;
      if (ranchInteractButton && ranchInteractButton.parentNode) ranchInteractButton.remove();
      if (ranchPanel && ranchPanel.parentNode) ranchPanel.remove();

      modularModels.instances.forEach(instance => {
        instance.traverse(object => {
          if (object.geometry && typeof object.geometry.dispose === "function") {
            object.geometry.dispose();
          }
          if (object.material) {
            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];
            materials.forEach(material => {
              if (material && typeof material.dispose === "function") material.dispose();
            });
          }
        });
        if (instance.parent) instance.parent.remove(instance);
      });
      modularModels.instances.clear();
      modularModels.registry.clear();
      modularModels.loaderPromise = null;

      if (scene) {
        scene.traverse(object => {
          if (object.geometry) {
            object.geometry.dispose();
          }

          if (object.material) {
            const materials = Array.isArray(
              object.material
            )
              ? object.material
              : [object.material];

            materials.forEach(material => {
              material.dispose();
            });
          }
        });
      }

      root.remove();

      delete window.KeplerReach;
    }
  };

  // Start

  initialize();

})();
