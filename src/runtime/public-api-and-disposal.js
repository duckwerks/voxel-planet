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

  function phase4AcceptanceAudit() {
    const capabilities = {
      terrainProfiles: typeof terrainDirectionSample === "function" && typeof terrainWorldSample === "function",
      climateQueries: typeof terrainClimateQuery === "function",
      hydrologyQueries: typeof terrainWaterQuery === "function",
      regionalEcology: typeof PlanetaryEcologyService.simulateRegion === "function" && typeof PlanetaryEcologyService.observe === "function",
      visibleEcologyFeedback: typeof PlanetaryEcologyService.applyVegetationVisualState === "function",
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
            result.ecology=PlanetaryEcologyService.observe({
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
        evaluateActor: options => ActorPhysicsService.observe(options),
        probeActor: options => ActorPhysicsService.observe(options),
        resolveActorStep: options => ActorPhysicsService.resolveStep(options),
        moveActor: options => ActorPhysicsService.resolveStep(options),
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
        const simulatedRegions=PlanetaryEcologyService.regionCount;
        const residentCount=habitatSummaries.reduce((sum,item)=>sum+item.residentCount,0);
        const wildlifeKinds=new Set(ambientFauna.map(creature=>creature.kind));
        const criteria={
          outdoorVegetation:!!vegetation,
          harvestableResources:ecologyResourceNodes.size>0,
          predatorPreyWildlife:wildlifeKinds.has("stalker")&&(wildlifeKinds.has("grazer")||wildlifeKinds.has("hopper")),
          enclosedHabitatResidents:habitatSummaries.length>0&&residentCount>0,
          boundedEcologicalSimulation:typeof PlanetaryEcologyService.simulateRegion==="function"&&typeof HabitatEcologyService.simulate==="function",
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
        observe(options={}) { return PlanetaryEcologyService.observe(options); },
        simulateRegion(options={}) { return PlanetaryEcologyService.simulateRegion(options); },
        regions() { return PlanetaryEcologyService.regions(); },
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
    vehicles: {
      reconcile() { return VehicleStateReconciliationService.reconcile(); },
      lifecycle: {
        register(object, profile) { return VehicleLifecycleService.register(object, profile || {}); },
        get(id) { return VehicleLifecycleService.get(id); },
        list() { return VehicleLifecycleService.list(); },
        setOperational(id, value) { return VehicleLifecycleService.setOperational(id, value); },
        remove(id) { return VehicleLifecycleService.remove(id); }
      },
      describe() { return {schema:"kepler-vehicle-state-reconciliation/1",method:"KeplerReach.vehicles.reconcile()",mode:"read-only",repairs:false,lifecycle:"KeplerReach.vehicles.lifecycle"}; }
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
      get bodies(){return PhysicalBodyRegistryService.list();},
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
      registerBody(object,profile){return PhysicalBodyRegistryService.register(object,profile);},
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
