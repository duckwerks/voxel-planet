// Bounded habitat ecology domain service.
// Depends on the authoritative world registry and render-side visual adapter;
// owns habitat observation and explicit-step ecological state transitions only.
const HabitatEcologyService = (() => {
  // ============================================================
  // HABITAT ECOSYSTEM OBSERVATION // v0.6.40
  // Builds a live, spatially grounded food-web opportunity graph from
  // registered habitat residents. These are potential relationships,
  // not claims that feeding or pollination has already occurred.
  // ============================================================
  function habitatEcosystemObservation(id="habitat:solar-commons-geode", options={}) {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const habitat=WorldService.getEntity(habitatId);
    if(!habitat || habitat.kind!=="ecological-habitat") {
      return {schema:"kepler-ecosystem/1",habitatId,available:false,reason:"HABITAT_NOT_FOUND",residents:0,relationships:[]};
    }
    const limit=Math.max(1,Math.min(500,Math.floor(Number(options.limit)||200)));
    const radius=Math.max(1,Math.min(50,Number(options.radius)||12));
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500})
      .filter(item=>item.parentId===habitatId);
    const positioned=residents.filter(item=>item.transform&&item.transform.position&&item.transform.coordinateSpace!=="parent-local");
    const flora=positioned.filter(item=>item.metadata&&item.metadata.category==="flora");
    const fauna=positioned.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const staff=positioned.filter(item=>item.metadata&&item.metadata.category==="staff");
    const point=item=>new THREE.Vector3(...item.transform.position);
    const links=[];
    const relationshipRules={
      grazer:{type:"forage-opportunity",target:"flora",rangeM:radius,description:"Ground grazer near edible vegetation"},
      hopper:{type:"browse-opportunity",target:"flora",rangeM:Math.min(radius,9),description:"Hopper near understory vegetation"},
      glider:{type:"pollination-opportunity",target:"flora",rangeM:Math.min(radius,12),description:"Glider near flowering understory plants"}
    };
    for(const animal of fauna){
      const species=String(animal.metadata.species||"");
      const rule=relationshipRules[species];
      if(!rule)continue;
      const origin=point(animal);
      let nearest=null,nearestDistance=Infinity;
      for(const plant of flora){
        // Only every third fern is marked as flowering, matching the
        // deterministic bloom placement in the biodome's plant generator.
        if(species==="glider" && !(plant.metadata.species==="fern" && Math.round(Number(plant.metadata.phase||0)/0.71)%3===0))continue;
        const distance=origin.distanceTo(point(plant));
        if(distance<nearestDistance){nearestDistance=distance;nearest=plant;}
      }
      if(nearest && nearestDistance<=rule.rangeM){
        links.push({id:animal.id+"->"+nearest.id,type:rule.type,from:animal.id,to:nearest.id,fromSpecies:species,toSpecies:nearest.metadata.species,distanceM:Number(nearestDistance.toFixed(2)),rangeM:rule.rangeM,status:"potential",description:rule.description});
      }
    }
    const counts={flora:flora.length,fauna:fauna.length,staff:staff.length,total:residents.length,positioned:positioned.length,withoutPosition:residents.length-positioned.length};
    const bySpecies={};
    for(const resident of residents){const key=String(resident.metadata&&resident.metadata.species||resident.metadata&&resident.metadata.role||"unknown");bySpecies[key]=(bySpecies[key]||0)+1;}
    return {
      schema:"kepler-ecosystem/1",habitatId,available:true,observedAt:Date.now(),
      habitat:{name:habitat.name,type:habitat.metadata&&habitat.metadata.habitatType||null,environment:habitat.metadata&&habitat.metadata.environment||null},
      population:counts,bySpecies,
      foodWeb:{model:"proximity-based potential relationships",relationshipCount:links.length,relationships:links.slice(0,limit)},
      relationships:links.slice(0,limit),
      limits:{radiusM:radius,maxRelationships:limit,simulation:"observation only; no feeding, pollination, growth, reproduction, health, mortality or population changes are simulated"}
    };
  }

  // ============================================================
  // HABITAT ECOLOGY SIMULATION // v0.6.41
  // Explicit, bounded simulation steps. No hidden timer and no
  // autonomous population changes: callers choose elapsed game-hours.
  // ============================================================
  function habitatEnvironmentSnapshot(habitat) {
    const stored=habitat&&habitat.state&&habitat.state.environment||{};
    const value=(key,fallback,min,max)=>THREE.MathUtils.clamp(Number.isFinite(Number(stored[key]))?Number(stored[key]):fallback,min,max);
    return {
      temperatureC:value("temperatureC",21,0,40),
      light:value("light",0.82,0,1),
      waterReserve:value("waterReserve",0.9,0,1),
      airQuality:value("airQuality",0.98,0,1),
      updatedAt:stored.updatedAt||null
    };
  }
  function setHabitatEnvironment(id="habitat:solar-commons-geode",patch={}) {
    const habitatId=String(id||"habitat:solar-commons-geode"),habitat=WorldService.getEntity(habitatId);
    if(!habitat||habitat.kind!=="ecological-habitat")return {updated:false,reason:"HABITAT_NOT_FOUND"};
    if(!patch||typeof patch!=="object"||Array.isArray(patch))return {updated:false,reason:"INVALID_ENVIRONMENT_PATCH"};
    const current=habitatEnvironmentSnapshot(habitat),next={...current};
    const ranges={temperatureC:[0,40],light:[0,1],waterReserve:[0,1],airQuality:[0,1]};
    for(const [key,value] of Object.entries(patch)){
      if(!(key in ranges))return {updated:false,reason:"UNKNOWN_ENVIRONMENT_FIELD",field:key};
      const n=Number(value);
      if(!Number.isFinite(n)||n<ranges[key][0]||n>ranges[key][1])return {updated:false,reason:"ENVIRONMENT_VALUE_OUT_OF_RANGE",field:key,range:ranges[key]};
      next[key]=n;
    }
    next.updatedAt=Date.now();
    WorldService.setEntityState(habitatId,{environment:next});
    return {updated:true,habitatId,environment:next};
  }
  function simulateHabitatEcology(id="habitat:solar-commons-geode", options={}) {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const habitat=WorldService.getEntity(habitatId);
    if(!habitat || habitat.kind!=="ecological-habitat")return {schema:"kepler-ecosystem-simulation/2",habitatId,available:false,reason:"HABITAT_NOT_FOUND",events:[]};
    const requested=Number(options.elapsedHours);
    if(!Number.isFinite(requested) || requested<=0)return {schema:"kepler-ecosystem-simulation/2",habitatId,available:false,reason:"POSITIVE_ELAPSED_HOURS_REQUIRED",events:[]};
    const elapsedHours=Math.min(24,requested);
    const environment=habitatEnvironmentSnapshot(habitat);
    const temperatureSuitability=THREE.MathUtils.clamp(1-Math.abs(environment.temperatureC-21)/22,0.15,1);
    const waterSuitability=THREE.MathUtils.clamp(environment.waterReserve/0.55,0,1);
    const lightSuitability=THREE.MathUtils.clamp(environment.light/0.55,0,1);
    const airSuitability=THREE.MathUtils.clamp(environment.airQuality/0.55,0,1);
    const habitatQuality=Number((temperatureSuitability*0.25+waterSuitability*0.3+lightSuitability*0.2+airSuitability*0.25).toFixed(3));
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500})
      .filter(item=>item.parentId===habitatId && item.state && item.state.alive!==false);
    const flora=residents.filter(item=>item.metadata&&item.metadata.category==="flora");
    const fauna=residents.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const herbivores=fauna.filter(item=>["grazer","hopper"].includes(String(item.metadata.species||"")));
    const position=item=>item.transform&&item.transform.position&&item.transform.coordinateSpace!=="parent-local"?new THREE.Vector3(...item.transform.position):null;
    const plantRecords=flora.map(item=>({item,point:position(item),state:item.state||{}}));
    const events=[];
    let regenerated=0,consumed=0,fed=0,stressedPlants=0,stressedAnimals=0;
    // Recycled water replenishes slowly; the living canopy and understory consume reserve.
    const waterUse=elapsedHours*(0.00035*flora.length+0.00012*fauna.length);
    const recycledWater=elapsedHours*0.00018;
    environment.waterReserve=Number(THREE.MathUtils.clamp(environment.waterReserve-waterUse+recycledWater,0,1).toFixed(4));
    environment.updatedAt=Date.now();
    // Plant growth depends on managed temperature, illumination, water and air quality.
    for(const plant of plantRecords) {
      const old=Math.max(0,Math.min(1,Number.isFinite(Number(plant.state.biomass))?Number(plant.state.biomass):1));
      const baseRate=plant.item.metadata.species==="tree"?0.004:0.012;
      const suitability=temperatureSuitability*waterSuitability*lightSuitability*airSuitability;
      const growth=elapsedHours*baseRate*suitability;
      const stress=habitatQuality<0.48;
      const loss=stress?elapsedHours*0.003*(0.48-habitatQuality)/0.48:0;
      const biomass=Number(THREE.MathUtils.clamp(old+growth-loss,0,1).toFixed(4));
      if(biomass>old+0.0001)regenerated++;
      if(stress)stressedPlants++;
      plant.state={...plant.state,alive:true,biomass,lastEcologyStepAt:Date.now(),environmentalStress:stress};
      WorldService.setEntityState(plant.item.id,{biomass,lastEcologyStepAt:plant.state.lastEcologyStepAt,environmentalStress:stress});
      EcologyVisualService.apply(plant.item.id,"flora",biomass,stress);
    }
    // Herbivores feed on compatible plants in reach; all fauna respond to water and habitat quality.
    for(const animal of fauna) {
      const species=String(animal.metadata.species||""),origin=position(animal),oldState=animal.state||{};
      let hunger=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.hunger))?Number(oldState.hunger):0.2,0,1);
      let energy=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.energy))?Number(oldState.energy):0.8,0,1);
      let hydration=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.hydration))?Number(oldState.hydration):0.9,0,1);
      let health=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.health))?Number(oldState.health):1,0,1);
      hunger=Math.min(1,hunger+elapsedHours*(species==="grazer"?0.035:species==="hopper"?0.045:0.018));
      hydration=THREE.MathUtils.clamp(hydration-elapsedHours*0.025+elapsedHours*0.035*environment.waterReserve,0,1);
      let nearest=null,nearestDistance=Infinity;
      if(origin&&["grazer","hopper"].includes(species))for(const plant of plantRecords) {
        if(!plant.point||plant.state.biomass<0.08)continue;
        if(species==="hopper"&&plant.item.metadata.species!=="fern")continue;
        const distance=origin.distanceTo(plant.point),range=species==="grazer"?5.5:4.5;
        if(distance<=range&&distance<nearestDistance){nearest=plant;nearestDistance=distance;}
      }
      let ate=false;
      if(nearest&&hunger>=0.2) {
        const bite=Math.min(species==="grazer"?0.12:0.08,nearest.state.biomass);
        if(bite>0) {
          nearest.state.biomass=Number((nearest.state.biomass-bite).toFixed(4));
          WorldService.setEntityState(nearest.item.id,{biomass:nearest.state.biomass,lastEcologyStepAt:Date.now()});
          EcologyVisualService.apply(nearest.item.id,"flora",nearest.state.biomass,false);
          hunger=Math.max(0,hunger-(species==="grazer"?0.42:0.34));energy=Math.min(1,energy+0.18);
          ate=true;fed++;consumed+=bite;
          events.push({type:"feeding",animalId:animal.id,plantId:nearest.item.id,foodAmount:bite,distanceM:Number(nearestDistance.toFixed(2))});
        }
      }
      if(!ate)energy=Math.max(0,energy-elapsedHours*0.008);
      const stress=habitatQuality<0.42||hydration<0.35;
      if(stress){health=Math.max(0,health-elapsedHours*0.0025*(1-habitatQuality+Math.max(0,0.35-hydration)));stressedAnimals++;}
      else health=Math.min(1,health+elapsedHours*0.0005);
      WorldService.setEntityState(animal.id,{hunger:Number(hunger.toFixed(4)),energy:Number(energy.toFixed(4)),hydration:Number(hydration.toFixed(4)),health:Number(health.toFixed(4)),environmentalStress:stress,lastEcologyStepAt:Date.now(),lastFeedingStep:ate});
      EcologyVisualService.apply(animal.id,"fauna",health,stress);
    }
    WorldService.setEntityState(habitatId,{environment});
    return {
      schema:"kepler-ecosystem-simulation/2",habitatId,available:true,elapsedHours,
      environment:{...environment,temperatureSuitability:Number(temperatureSuitability.toFixed(3)),waterSuitability:Number(waterSuitability.toFixed(3)),lightSuitability:Number(lightSuitability.toFixed(3)),airSuitability:Number(airSuitability.toFixed(3)),habitatQuality},
      processed:{plants:flora.length,animals:fauna.length,herbivores:herbivores.length},
      changes:{plantsRegenerated:regenerated,animalsFed:fed,biomassConsumed:Number(consumed.toFixed(4)),plantsUnderStress:stressedPlants,animalsUnderStress:stressedAnimals,waterUsed:Number(waterUse.toFixed(4)),waterRecycled:Number(recycledWater.toFixed(4))},
      events,limits:{maximumStepHours:24,clock:"explicit caller-supplied game time",automaticTicking:false,reproduction:false,mortality:false,visualGrowth:false,environmentModel:"bounded habitat-condition proxies; not fluid, atmospheric or weather simulation",visualFeedback:"plant scale reflects biomass; fauna posture scale reflects health; updated on explicit simulation steps"}
    };
  }

    function habitatEcologyState(id="habitat:solar-commons-geode") {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500}).filter(item=>item.parentId===habitatId);
    const plants=residents.filter(item=>item.metadata&&item.metadata.category==="flora");
    const animals=residents.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const avg=items=>items.length?Number((items.reduce((sum,item)=>sum+Number(item.state&&item.state.biomass||0),0)/items.length).toFixed(3)):null;
    return {schema:"kepler-ecosystem-state/2",habitatId,environment:(()=>{const h=WorldService.getEntity(habitatId);return h?habitatEnvironmentSnapshot(h):null;})(),plants:{count:plants.length,averageBiomass:avg(plants)},animals:animals.map(item=>({id:item.id,species:item.metadata&&item.metadata.species,hunger:Number(item.state&&item.state.hunger||0),energy:Number(item.state&&item.state.energy||1),hydration:Number(item.state&&item.state.hydration||0.9),health:Number(item.state&&item.state.health||1),environmentalStress:!!(item.state&&item.state.environmentalStress),visualState:EcologyVisualService.getState(item.id),lastFeedingStep:!!(item.state&&item.state.lastFeedingStep)}))};
  }
  return Object.freeze({
    observe: habitatEcosystemObservation,
    environmentSnapshot: habitatEnvironmentSnapshot,
    setEnvironment: setHabitatEnvironment,
    simulate: simulateHabitatEcology,
    state: habitatEcologyState
  });
})();
