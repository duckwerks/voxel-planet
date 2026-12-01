  // ============================================================
  // PROCEDURAL PLANET TERRAIN
  // ============================================================

  function terrainNoise(x, y, z) {
    const a = Math.sin(x * 9.1 + y * 4.3 + z * 7.2);
    const b = Math.sin(x * 21.7 - y * 13.1 + z * 17.3);
    const c = Math.sin(x * 43.2 + y * 31.4 - z * 27.1);
    return a * 0.55 + b * 0.28 + c * 0.17;
  }

  // Continental forms, eroded lowlands and ridged mountain chains.
  // Shared with surface placement so structures follow the terrain.
  function terrainProfile(x, y, z) {
    const continents = terrainNoise(x * 0.72 + 2.1, y * 0.72 - 1.4, z * 0.72 + 3.7);
    const broad = terrainNoise(x * 1.02 - 1.8, y * 1.02 + 2.6, z * 1.02 - 0.9);
    const detail = terrainNoise(x * 2.15 - 4.2, y * 2.15 + 1.7, z * 2.15 - 2.3);
    const ridgeField = terrainNoise(x * 1.22 + 8.4, y * 1.22 - 5.1, z * 1.22 + 0.8);
    const ridges = Math.pow(Math.max(0, (0.78 - Math.abs(ridgeField)) / 0.78), 2.4);
    // Low-frequency macro relief establishes broad geographic regions. The
    // smaller detail octave is restrained so the surface reads as plains,
    // hills, valleys and mountain chains rather than spiky noise.
    const macro = terrainNoise(x * 0.34 + 17.2, y * 0.34 - 9.6, z * 0.34 + 5.1);
    let land = continents > -0.12;
    let elevation = land
      ? 1.15 + continents * 2.1 + macro * 2.15 + broad * 1.35 + detail * 0.18 + ridges * 1.55
      : -3.0 + macro * 0.42 + broad * 0.24 + detail * 0.06;
    const portLat=0.02,portLon=1.75,portX=Math.cos(portLat)*Math.cos(portLon),portY=Math.sin(portLat),portZ=Math.cos(portLat)*Math.sin(portLon);
    const portDistance=Math.acos(THREE.MathUtils.clamp(x*portX+y*portY+z*portZ,-1,1))*CONFIG.planetRadius;
    const portBasin=1-THREE.MathUtils.smoothstep(portDistance,72,104);
    if(portBasin>0.001){land=false;elevation=THREE.MathUtils.lerp(elevation,-5.4,portBasin);}
    const hc=terrainProfile._c||(terrainProfile._c=(()=>{const tan=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(portX,portY,portZ).normalize())).normalize(),a=92/CONFIG.planetRadius;return {sx:portX*Math.cos(a)+tan.x*Math.sin(a),sy:portY*Math.cos(a)+tan.y*Math.sin(a),sz:portZ*Math.cos(a)+tan.z*Math.sin(a)};})());
    const shoreX=hc.sx,shoreY=hc.sy,shoreZ=hc.sz;
    const shoreDistance=Math.acos(THREE.MathUtils.clamp(x*shoreX+y*shoreY+z*shoreZ,-1,1))*CONFIG.planetRadius;
    const shoreIsland=1-THREE.MathUtils.smoothstep(shoreDistance,17,31);
    if(shoreIsland>0.001){land=true;elevation=THREE.MathUtils.lerp(elevation,2.1,shoreIsland);}
    const anchorLon=0.08,anchorLat=0.12;
    const ax=Math.cos(anchorLat)*Math.cos(anchorLon),ay=Math.sin(anchorLat),az=Math.cos(anchorLat)*Math.sin(anchorLon);
    const distance=Math.acos(THREE.MathUtils.clamp(x*ax+y*ay+z*az,-1,1))*CONFIG.planetRadius;
    const blend=THREE.MathUtils.smoothstep(distance,105,130);
    elevation=THREE.MathUtils.lerp(2.8,elevation,blend);
    if(distance<130)land=true;
    const landform = !land ? "ocean-basin"
      : (ridges > 0.42 && elevation > 5.5) ? "mountain-chain"
      : (broad < -0.30 && elevation < 5.5) ? "valley"
      : elevation > 7.5 ? "plateau"
      : (Math.abs(broad) > 0.20 || Math.abs(macro) > 0.34) ? "rolling-hills"
      : "plain";
    return { continents, macro, broad, detail, ridges, land, landform, elevation };
  }

  // Independent, open Luna test terrain: low rolling relief and shallow basins.
  function moonTerrainProfile(x, y, z) {
    // Broad plains, six large shallow craters and soft rims. The lunar
    // test range intentionally has no high-frequency ridge noise.
    const broad=terrainNoise(x*0.58+13.2,y*0.58-6.4,z*0.58+2.8);
    const rolling=terrainNoise(x*1.05-8.7,y*1.05+4.2,z*1.05-11.5);
    const fine=terrainNoise(x*1.8+2.1,y*1.8-9.3,z*1.8+5.4);
    const craters=[
      [0.94,0.20,0.28,10.5,1.75],[-0.42,0.72,0.55,8.5,1.35],
      [0.12,-0.58,0.80,11.5,1.90],[-0.82,-0.18,0.53,7.5,1.25],
      [0.48,0.78,-0.40,9.0,1.45],[-0.22,0.12,-0.97,8.0,1.30]
    ];
    let crater=0,rim=0;
    for(const c of craters){
      const len=Math.hypot(c[0],c[1],c[2]);
      const dot=THREE.MathUtils.clamp((x*c[0]+y*c[1]+z*c[2])/len,-1,1);
      const t=Math.acos(dot)*CONFIG.moonRadius/c[3];
      if(t<1)crater+=c[4]*Math.pow(1-t*t,2);
      rim+=0.20*Math.exp(-Math.pow((t-1.02)/0.17,2));
    }
    const elevation=broad*0.18+rolling*0.065+fine*0.012-crater+rim;
    const landform = crater > 1.2 ? "crater-basin" : rim > 0.12 ? "crater-rim" : Math.abs(broad) > 0.24 ? "rolling-plains" : "plain";
    return {broad,rolling,fine,crater,elevation,land:true,landform};
  }

  // Geographic regions provide stable spatial identity independently of the
  // rendered mesh. A 30-degree latitude/longitude grid gives every point on a
  // body a reproducible region key while landform remains a separate terrain
  // classification. This is a data layer only; it does not alter elevation.
  const TERRAIN_REGION_GRID = Object.freeze({ latitudeDegrees: 30, longitudeDegrees: 30, latitudeBands: 6, longitudeBands: 12 });
  // Terrain features are continuous descriptors derived from the authoritative
  // terrain profile. They describe broad geography without introducing region
  // seams or changing the established heightfield.
  function terrainFeatureDescriptor(body, sample) {
    const id = String(body || "haven").toLowerCase();
    const land = !!(sample && sample.land);
    let featureClass = "plain", strength = 0;
    let fields;
    if (id === "moon") {
      const crater = Math.max(0, Number(sample && sample.crater) || 0);
      const rim = Math.max(0, Number(sample && sample.rim) || 0);
      const broad = Math.abs(Number(sample && sample.broad) || 0);
      const basinStrength = THREE.MathUtils.clamp(crater / 1.9, 0, 1);
      const rimStrength = THREE.MathUtils.clamp(rim / 0.20, 0, 1);
      const plainStrength = THREE.MathUtils.clamp(1 - Math.max(basinStrength, rimStrength, broad * 0.8), 0, 1);
      featureClass = basinStrength >= rimStrength && basinStrength > 0.12 ? "crater-basin"
        : rimStrength > 0.12 ? "crater-rim"
        : broad > 0.24 ? "rolling-plains" : "plain";
      strength = featureClass === "crater-basin" ? basinStrength
        : featureClass === "crater-rim" ? rimStrength
        : featureClass === "rolling-plains" ? THREE.MathUtils.clamp(broad, 0, 1) : plainStrength;
      fields = { craterBasin: basinStrength, craterRim: rimStrength, rollingPlain: THREE.MathUtils.clamp(broad,0,1), openPlain: plainStrength };
    } else {
      const continents = Number(sample && sample.continents) || 0;
      const macro = Number(sample && sample.macro) || 0;
      const broad = Number(sample && sample.broad) || 0;
      const ridges = THREE.MathUtils.clamp(Number(sample && sample.ridges) || 0, 0, 1);
      const elevation = Number(sample && sample.elevation) || 0;
      const mountain = THREE.MathUtils.clamp((ridges - 0.18) / 0.72, 0, 1) * THREE.MathUtils.clamp((elevation - 4.2) / 4.0, 0, 1);
      const valley = THREE.MathUtils.clamp((-broad - 0.12) / 0.65, 0, 1) * THREE.MathUtils.clamp((6.2 - elevation) / 5.0, 0, 1);
      const plateau = THREE.MathUtils.clamp((elevation - 6.0) / 4.0, 0, 1) * (1 - mountain * 0.65);
      const rolling = THREE.MathUtils.clamp((Math.abs(broad) * 0.65 + Math.abs(macro) * 0.55 - 0.12) / 0.75, 0, 1);
      const basin = land ? 0 : THREE.MathUtils.clamp((0.2 - continents) / 0.8, 0, 1);
      if (!land) { featureClass = "ocean-basin"; strength = basin; }
      else if (mountain >= valley && mountain >= plateau && mountain > 0.12) { featureClass = "mountain-chain"; strength = mountain; }
      else if (valley >= plateau && valley > 0.12) { featureClass = "valley"; strength = valley; }
      else if (plateau > 0.16) { featureClass = "plateau"; strength = plateau; }
      else if (rolling > 0.18) { featureClass = "rolling-hills"; strength = rolling; }
      else { featureClass = "plain"; strength = THREE.MathUtils.clamp(1 - rolling,0,1); }
      fields = { mountainSystem: mountain, valleySystem: valley, plateau: plateau, rollingUplands: rolling, oceanBasin: basin };
    }
    const cleanFields = {};
    for (const key of Object.keys(fields)) cleanFields[key] = Math.round(THREE.MathUtils.clamp(fields[key],0,1) * 1000) / 1000;
    return { body: id === "moon" || id === "luna" ? "moon" : "haven", class: featureClass, strength: Math.round(THREE.MathUtils.clamp(strength,0,1) * 1000) / 1000, fields: cleanFields, continuity: "continuous profile-derived fields; class boundaries are descriptive, not terrain discontinuities" };
  }

  // Summarize a region using nine deterministic interior samples. This is a
  // descriptive composition, not a claim that one label covers the whole cell.
  function terrainRegionFeatureSummary(body, latMin, lonMin) {
    const info = terrainBodyInfo(body);
    const counts = Object.create(null);
    const samples = [];
    const offsets = [0.2, 0.5, 0.8];
    for (const fy of offsets) for (const fx of offsets) {
      const lat = latMin + 30 * fy, lon = lonMin + 30 * fx;
      const lr = THREE.MathUtils.degToRad(lat), or = THREE.MathUtils.degToRad(lon);
      const d = new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
      const profile = info.profile(d.x,d.y,d.z);
      const feature = terrainFeatureDescriptor(info.id,profile);
      counts[feature.class] = (counts[feature.class] || 0) + 1;
      samples.push(feature);
    }
    const dominantClass = Object.keys(counts).sort((a,b) => counts[b]-counts[a] || a.localeCompare(b))[0] || "plain";
    return {
      sampleCount: samples.length,
      dominantClass,
      composition: Object.keys(counts).sort().map(key => ({class:key,count:counts[key],fraction:Math.round(counts[key]/samples.length*1000)/1000})),
      note: "Nine interior point samples; composition is an estimate, not an area-weighted survey."
    };
  }

  // Persistent feature identities sit above the continuous terrain profile.
  // Haven candidates are seeded at fixed geographic cell centers and retained
  // only when the authoritative profile identifies a sufficiently strong
  // mountain, valley, plateau or ocean basin there. Their spherical footprints
  // cross region boundaries; IDs never depend on changing local classifications.
  let TERRAIN_FEATURE_CATALOGUE_CACHE = null;
  function terrainFeatureCatalogue(body) {
    const info = terrainBodyInfo(body);
    if (!info) throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if (!TERRAIN_FEATURE_CATALOGUE_CACHE) TERRAIN_FEATURE_CATALOGUE_CACHE = {};
    if (TERRAIN_FEATURE_CATALOGUE_CACHE[info.id]) return TERRAIN_FEATURE_CATALOGUE_CACHE[info.id].map(feature => ({...feature,centerDirection:feature.centerDirection.slice()}));
    const records = [];
    if (info.id === "moon") {
      const craters = [
        [0.94,0.20,0.28,10.5,1.75],[-0.42,0.72,0.55,8.5,1.35],
        [0.12,-0.58,0.80,11.5,1.90],[-0.82,-0.18,0.53,7.5,1.25],
        [0.48,0.78,-0.40,9.0,1.45],[-0.22,0.12,-0.97,8.0,1.30]
      ];
      const names=["Artemis Crater","Kepler Crater","Daedalus Crater","Mareen Crater","Aster Crater","Farpoint Crater"];
      craters.forEach((c,index) => {
        const center = new THREE.Vector3(c[0],c[1],c[2]).normalize();
        records.push({
          id:"luna-crater-"+String(index+1).padStart(2,"0"),body:"moon",name:names[index],
          class:"crater-system",kind:"impact-crater",centerDirection:[center.x,center.y,center.z],
          centerLatitude:THREE.MathUtils.radToDeg(Math.asin(center.y)),
          centerLongitude:THREE.MathUtils.radToDeg(Math.atan2(center.z,center.x)),
          radius:Math.round(c[3]*1.35*100)/100,radiusUnit:"world units",
          influenceRadiusDegrees:THREE.MathUtils.radToDeg(c[3]*1.35/CONFIG.moonRadius),
          source:"existing authoritative lunar crater center and radius"
        });
      });
    } else {
      const classes = {
        "mountain-chain":{name:"Mountain System",kind:"orogenic-system",radius:25},
        "valley":{name:"Valley System",kind:"valley-corridor",radius:22},
        "plateau":{name:"High Plateau",kind:"upland-region",radius:22},
        "ocean-basin":{name:"Ocean Basin",kind:"marine-basin",radius:27}
      };
      for(let latBand=0;latBand<6;latBand++) for(let lonBand=0;lonBand<12;lonBand++) {
        const lat=-75+latBand*30, lon=-165+lonBand*30;
        const lr=THREE.MathUtils.degToRad(lat),or=THREE.MathUtils.degToRad(lon);
        const center=new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
        const sample=info.profile(center.x,center.y,center.z);
        const descriptor=terrainFeatureDescriptor(info.id,sample);
        const spec=classes[descriptor.class];
        if(!spec || descriptor.strength<0.34) continue;
        records.push({
          id:info.id+"-"+descriptor.class+"-lat"+String(latBand).padStart(2,"0")+"-lon"+String(lonBand).padStart(2,"0"),
          body:info.id,name:spec.name+" "+String(latBand+1).padStart(2,"0")+"-"+String(lonBand+1).padStart(2,"0"),
          class:descriptor.class,kind:spec.kind,centerDirection:[center.x,center.y,center.z],
          centerLatitude:lat,centerLongitude:lon,influenceRadiusDegrees:spec.radius,
          centerStrength:descriptor.strength,centerElevation:sample.elevation,
          source:"deterministic geographic seed sampled from the authoritative terrain profile"
        });
      }
    }
    records.sort((a,b)=>a.id.localeCompare(b.id));
    TERRAIN_FEATURE_CATALOGUE_CACHE[info.id]=records;
    return records.map(feature=>({...feature,centerDirection:feature.centerDirection.slice()}));
  }

  function terrainNamedFeatureQuery(body,direction) {
    const info=terrainBodyInfo(body);
    const v=direction&&direction.isVector3?direction.clone():new THREE.Vector3(
      Number(direction&&(direction.x??direction[0]))||0,
      Number(direction&&(direction.y??direction[1]))||0,
      Number(direction&&(direction.z??direction[2]))||0
    );
    if(v.lengthSq()<1e-12)throw new TypeError("Named feature query requires a non-zero direction.");
    v.normalize();
    const nearby=[];
    for(const feature of terrainFeatureCatalogue(info.id)) {
      const c=new THREE.Vector3(...feature.centerDirection);
      const distance=THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(v.dot(c),-1,1)));
      if(distance>feature.influenceRadiusDegrees)continue;
      const t=THREE.MathUtils.clamp(1-distance/feature.influenceRadiusDegrees,0,1);
      nearby.push({...feature,distanceDegrees:Math.round(distance*1000)/1000,influence:Math.round((t*t*(3-2*t))*1000)/1000});
    }
    nearby.sort((a,b)=>b.influence-a.influence||a.id.localeCompare(b.id));
    return {body:info.id,features:nearby,catalogueCount:terrainFeatureCatalogue(info.id).length,model:"stable spherical feature identities with smooth distance-based influence; footprints may cross geographic region boundaries"};
  }

  function terrainFeatureRegionCoverage(body,latMin,lonMin) {
    const matches=[];
    for(const feature of terrainFeatureCatalogue(body)) {
      const center=new THREE.Vector3(...feature.centerDirection);
      let hit=false;
      for(const fy of [0.2,0.5,0.8])for(const fx of [0.2,0.5,0.8]) {
        const lat=latMin+30*fy,lon=lonMin+30*fx;
        const lr=THREE.MathUtils.degToRad(lat),or=THREE.MathUtils.degToRad(lon);
        const d=new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
        const distance=THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(d.dot(center),-1,1)));
        if(distance<=feature.influenceRadiusDegrees){hit=true;break;}
      }
      if(hit)matches.push(feature.id);
    }
    return matches;
  }

  function terrainFeatureCatalogueQuery(options={}) {
    const body=String(options.body||"haven").toLowerCase();
    const records=terrainFeatureCatalogue(body);
    if(options.id) {
      const feature=records.find(item=>item.id===String(options.id));
      if(!feature)return null;
      const latBand=Math.min(5,Math.max(0,Math.floor((feature.centerLatitude+90)/30)));
      const lonBand=Math.min(11,Math.max(0,Math.floor((feature.centerLongitude+180)/30)));
      return {...feature,seedRegion:body+"-lat"+String(latBand).padStart(2,"0")+"-lon"+String(lonBand).padStart(2,"0")};
    }
    return records;
  }

  function terrainRegionNamedFeatureCoverage(body,latMin,lonMin) {
    return terrainFeatureRegionCoverage(body,latMin,lonMin);
  }

  // Deterministic first-pass environmental climate model. It is a data layer:
  // it does not alter terrain, rendering, weather simulation or gameplay.
  // Temperature uses latitude and elevation; Haven moisture uses sampled
  // ocean adjacency as a coarse maritime influence. Luna remains airless/dry.
  // First-pass planetary hydrology: deterministic local downhill tracing over
  // the authoritative spherical heightfield. This is a geographic analysis
  // service only; it does not create water meshes or change terrain.
  function terrainHydrologyDirection(body,direction) {
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,waterModel:"none",reason:"Luna is modelled as an airless body; no surface-water drainage network is assumed."};
    const start=direction&&direction.isVector3?direction.clone():new THREE.Vector3(
      Number(direction&&(direction.x??direction[0]))||0,
      Number(direction&&(direction.y??direction[1]))||0,
      Number(direction&&(direction.z??direction[2]))||0
    );
    if(start.lengthSq()<1e-12)throw new TypeError("Hydrology query requires a non-zero direction.");
    start.normalize();
    const profileAt=d=>info.profile(d.x,d.y,d.z);
    const origin=profileAt(start);
    const stepDegrees=0.65,step=THREE.MathUtils.degToRad(stepDegrees),maxSteps=180;
    const directions=[];
    for(let i=0;i<16;i++)directions.push(i*Math.PI/8);
    let current=start.clone(),currentSample=origin,tracedSteps=0,path=[{direction:[current.x,current.y,current.z],elevation:currentSample.elevation,land:!!currentSample.land}],totalDrop=0,travelled=0,termination="step-limit";
    const visited=new Set();
    for(let n=0;n<maxSteps;n++){
      if(!currentSample.land){termination="ocean";break;}
      const north=new THREE.Vector3(0,1,0);
      let east=north.clone().cross(current);
      if(east.lengthSq()<1e-8)east.set(1,0,0);
      east.normalize();
      const tangentNorth=current.clone().cross(east).normalize();
      let best=null,bestElevation=currentSample.elevation,bestAngle=0;
      for(const angle of directions){
        const tangent=east.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangentNorth,Math.sin(angle));
        const candidate=current.clone().multiplyScalar(Math.cos(step)).addScaledVector(tangent,Math.sin(step)).normalize();
        const candidateSample=profileAt(candidate);
        if(candidateSample.elevation<bestElevation-1e-5){best=candidate;bestElevation=candidateSample.elevation;bestAngle=angle;}
      }
      if(!best){termination="local-sink";break;}
      const key=Math.round(best.x*10000)+":"+Math.round(best.y*10000)+":"+Math.round(best.z*10000);
      if(visited.has(key)){termination="cycle-guard";break;}
      visited.add(key);
      tracedSteps++;
      const drop=currentSample.elevation-bestElevation;
      totalDrop+=drop;
      travelled+=info.radius*step;
      current=best;
      currentSample=profileAt(current);
      if(path.length<64)path.push({direction:[current.x,current.y,current.z],elevation:currentSample.elevation,land:!!currentSample.land});
      if(!currentSample.land){termination="ocean";break;}
    }
    const latitude=Math.asin(THREE.MathUtils.clamp(current.y,-1,1))*180/Math.PI;
    const longitude=Math.atan2(current.z,current.x)*180/Math.PI;
    const latBand=Math.min(5,Math.max(0,Math.floor((latitude+90)/30)));
    const lonBand=Math.min(11,Math.max(0,Math.floor((longitude+180)/30)));
    const terminalRegion="haven-lat"+String(latBand).padStart(2,"0")+"-lon"+String(lonBand).padStart(2,"0");
    const waterOutlet=currentSample.land? "inland-sink":"ocean";
    const startLat=Math.asin(THREE.MathUtils.clamp(start.y,-1,1))*180/Math.PI;
    const startLon=Math.atan2(start.z,start.x)*180/Math.PI;
    const startLatBand=Math.min(5,Math.max(0,Math.floor((startLat+90)/30)));
    const startLonBand=Math.min(11,Math.max(0,Math.floor((startLon+180)/30)));
    const startRegion="haven-lat"+String(startLatBand).padStart(2,"0")+"-lon"+String(startLonBand).padStart(2,"0");
    return {
      body:"haven",available:true,model:"local deterministic steepest-descent trace on the procedural heightfield",
      start:{direction:[start.x,start.y,start.z],elevation:origin.elevation,land:!!origin.land,regionId:startRegion},
      outlet:{direction:[current.x,current.y,current.z],elevation:currentSample.elevation,land:!!currentSample.land,regionId:terminalRegion,type:waterOutlet},
      basinId:"haven-drainage-"+terminalRegion,
      drainageClass:waterOutlet==="ocean"?"ocean-draining":"closed-basin-candidate",
      totalDrop:Math.round(totalDrop*1000)/1000,
      tracedDistance:Math.round(travelled*100)/100,
      stepCount:tracedSteps,termination,
      candidateRiver:waterOutlet==="ocean"&&totalDrop>0.08&&travelled>2,
      path,
      limitations:"Exploratory local trace, not a globally accumulated watershed or validated river network. No rainfall, infiltration, discharge, seasonal water or surface-water rendering is simulated."
    };
  }
  function terrainHydrologyQuery(options={}) {
    const info=terrainBodyInfo(options.body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    let direction;
    if(options.position!==undefined){
      if(!info.root)throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true,false);
      const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(
        Number(options.position&&(options.position.x??options.position[0]))||0,
        Number(options.position&&(options.position.y??options.position[1]))||0,
        Number(options.position&&(options.position.z??options.position[2]))||0
      );
      direction=info.root.worldToLocal(p).normalize();
    } else direction=options.direction;
    return terrainHydrologyDirection(info.id,direction);
  }
  // A coarse but globally connected drainage graph over Haven's stable
  // 30-degree geographic regions. This is computed on demand and cached;
  // it does not run during ordinary terrain sampling or rendering.
  let terrainHydrologyNetworkCache=null;
  function buildTerrainHydrologyNetwork(body="haven") {
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,model:"none",nodes:[],basins:[],reason:"Luna is airless and has no assumed surface-water drainage network."};
    if(terrainHydrologyNetworkCache)return terrainHydrologyNetworkCache;
    const nodes=new Map();
    const makeId=(lat,lon)=>"haven-lat"+String(lat).padStart(2,"0")+"-lon"+String(lon).padStart(2,"0");
    for(let lat=0;lat<6;lat++)for(let lon=0;lon<12;lon++){
      const latitude=-75+lat*30,longitude=-165+lon*30;
      const lr=THREE.MathUtils.degToRad(latitude),or=THREE.MathUtils.degToRad(longitude);
      const direction=new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
      const sample=info.profile(direction.x,direction.y,direction.z);
      const id=makeId(lat,lon);
      nodes.set(id,{id,latitudeBand:lat,longitudeBand:lon,latitude,longitude,direction:[direction.x,direction.y,direction.z],elevation:sample.elevation,land:!!sample.land,landform:sample.landform||"plain",downstreamRegionId:null,downstreamType:null,terminal:false,basinId:null,accumulation:sample.land?1:0,upstreamRegionIds:[]});
    }
    const neighborIds=(node)=>{
      const out=new Set();
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(dx===0&&dy===0)continue;
        const lat=node.latitudeBand+dy;
        if(lat<0||lat>5)continue;
        const lon=(node.longitudeBand+dx+12)%12;
        out.add(makeId(lat,lon));
      }
      return Array.from(out);
    };
    for(const node of nodes.values()){
      if(!node.land){node.terminal=true;node.downstreamType="ocean";continue;}
      const from=new THREE.Vector3(...node.direction);
      let best=null,bestSlope=0;
      for(const id of neighborIds(node)){
        const candidate=nodes.get(id);
        if(!candidate)continue;
        const to=new THREE.Vector3(...candidate.direction);
        const angle=from.angleTo(to);
        if(angle<1e-8)continue;
        const drop=node.elevation-candidate.elevation;
        if(drop<=0.001)continue;
        const slope=drop/(info.radius*angle);
        if(!best||slope>bestSlope){best=candidate;bestSlope=slope;}
      }
      if(best){
        node.downstreamRegionId=best.id;
        node.downstreamType=best.land?"land":"ocean";
        best.upstreamRegionIds.push(node.id);
      }else{
        node.terminal=true;
        node.downstreamType="closed-basin";
      }
    }
    // Strictly downhill edges make the graph acyclic. Resolve every land
    // region to its terminal outlet and count contributing upstream regions.
    const basinMap=new Map();
    for(const node of nodes.values()){
      if(!node.land)continue;
      let cursor=node,steps=0;
      const visited=new Set();
      while(cursor&&cursor.downstreamRegionId&&steps<72&&!visited.has(cursor.id)){
        visited.add(cursor.id);
        const next=nodes.get(cursor.downstreamRegionId);
        if(!next)break;
        next.accumulation++;
        cursor=next;
        steps++;
      }
      const terminal=cursor||node;
      const outletType=terminal.land?"closed-basin":"ocean";
      const basinId="haven-watershed-"+terminal.id;
      node.basinId=basinId;
      if(!basinMap.has(basinId))basinMap.set(basinId,{id:basinId,outletRegionId:terminal.id,outletType,regionIds:[],sourceRegionCount:0,totalAccumulation:0});
      const basin=basinMap.get(basinId);
      basin.regionIds.push(node.id);
      basin.totalAccumulation+=node.accumulation;
      if(node.upstreamRegionIds.length===0)basin.sourceRegionCount++;
    }
    // Propagate basin identity to ocean cells reached by upstream land nodes.
    for(const node of nodes.values()){
      if(!node.land)continue;
      let cursor=node,steps=0;
      const visited=new Set();
      while(cursor&&cursor.downstreamRegionId&&steps<72&&!visited.has(cursor.id)){
        visited.add(cursor.id);
        const next=nodes.get(cursor.downstreamRegionId);
        if(!next)break;
        if(!next.land){next.basinId=node.basinId;break;}
        cursor=next;steps++;
      }
    }
    const basinList=Array.from(basinMap.values()).map(b=>({
      ...b,regionCount:b.regionIds.length,
      meanAccumulation:Math.round(b.totalAccumulation/Math.max(1,b.regionIds.length)*100)/100,
      riverCorridorCandidates:b.regionIds.filter(id=>nodes.get(id).accumulation>=3).sort((a,b)=>nodes.get(b).accumulation-nodes.get(a).accumulation)
    })).sort((a,b)=>b.regionCount-a.regionCount||a.id.localeCompare(b.id));
    terrainHydrologyNetworkCache={
      body:"haven",available:true,model:"global coarse drainage graph; each land region routes to its steepest lower adjacent region on the 30-degree grid",
      grid:{latitudeBands:6,longitudeBands:12,regionCount:72,latitudeDegrees:30,longitudeDegrees:30},
      nodeCount:nodes.size,landRegionCount:Array.from(nodes.values()).filter(n=>n.land).length,
      oceanRegionCount:Array.from(nodes.values()).filter(n=>!n.land).length,
      basinCount:basinList.length,basins:basinList,
      nodes:Array.from(nodes.values()).map(n=>({...n,upstreamRegionIds:n.upstreamRegionIds.slice()})),
      limitations:"Coarse geographic routing, not a high-resolution watershed survey. Accumulation counts contributing grid regions, not water volume or rainfall. Local traces, rainfall, infiltration, discharge, lakes and rendered rivers are not simulated."
    };
    return terrainHydrologyNetworkCache;
  }
  function terrainHydrologyBasinQuery(options={}) {
    const info=terrainBodyInfo(options.body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,reason:"Luna has no assumed surface-water watershed network."};
    let direction;
    if(options.position!==undefined){
      if(!info.root)throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true,false);
      const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(
        Number(options.position&&(options.position.x??options.position[0]))||0,
        Number(options.position&&(options.position.y??options.position[1]))||0,
        Number(options.position&&(options.position.z??options.position[2]))||0
      );
      direction=info.root.worldToLocal(p).normalize();
    }else{
      const d=options.direction;
      direction=d&&d.isVector3?d.clone():new THREE.Vector3(
        Number(d&&(d.x??d[0]))||0,
        Number(d&&(d.y??d[1]))||0,
        Number(d&&(d.z??d[2]))||0
      );
    }
    if(!direction||direction.lengthSq()<1e-12)throw new TypeError("Watershed query requires a non-zero direction or world position.");
    direction.normalize();
    const region=terrainRegionInfo(info.id,direction,info.profile(direction.x,direction.y,direction.z));
    const network=buildTerrainHydrologyNetwork(info.id);
    const node=network.nodes.find(n=>n.id===region.id);
    if(!node)return {body:info.id,available:true,regionId:region.id,land:false,basinId:null,reason:"No drainage basin is assigned to this ocean region."};
    const basin=network.basins.find(b=>b.id===node.basinId)||null;
    return {body:info.id,available:true,regionId:node.id,land:node.land,elevation:node.elevation,landform:node.landform,downstreamRegionId:node.downstreamRegionId,downstreamType:node.downstreamType,terminal:node.terminal,basinId:node.basinId,accumulation:node.accumulation,upstreamRegionIds:node.upstreamRegionIds.slice(),basin:basin?{id:basin.id,outletRegionId:basin.outletRegionId,outletType:basin.outletType,regionCount:basin.regionCount,sourceRegionCount:basin.sourceRegionCount,riverCorridorCandidates:basin.riverCorridorCandidates.slice()}:null,model:network.model};
  }
  // Finer 5-degree drainage lattice for Haven. Constructed only when queried,
  // cached for subsequent lookups, and kept separate from terrain render/update.
  let terrainHydrologyFineCache=null;
  function buildTerrainHydrologyFineNetwork(body="haven") {
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,reason:"Luna is airless; no surface-water drainage lattice is modelled."};
    if(terrainHydrologyFineCache)return terrainHydrologyFineCache;
    const latCount=36,lonCount=72,stepDegrees=5,step=THREE.MathUtils.degToRad(stepDegrees);
    const idAt=(lat,lon)=>"haven-flow-lat"+String(lat).padStart(2,"0")+"-lon"+String(lon).padStart(2,"0");
    const nodes=new Map();
    for(let lat=0;lat<latCount;lat++)for(let lon=0;lon<lonCount;lon++){
      const latitude=-87.5+lat*stepDegrees,longitude=-177.5+lon*stepDegrees;
      const lr=THREE.MathUtils.degToRad(latitude),or=THREE.MathUtils.degToRad(longitude);
      const direction=new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
      const sample=info.profile(direction.x,direction.y,direction.z);
      nodes.set(idAt(lat,lon),{id:idAt(lat,lon),latIndex:lat,lonIndex:lon,latitude,longitude,direction:[direction.x,direction.y,direction.z],elevation:sample.elevation,land:!!sample.land,downstreamId:null,downstreamType:null,terminal:false,basinId:null,accumulation:sample.land?1:0,upstreamIds:[]});
    }
    const neighbors=node=>{
      const out=[];
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue;
        const lat=node.latIndex+dy;
        if(lat<0||lat>=latCount)continue;
        const lon=(node.lonIndex+dx+lonCount)%lonCount;
        out.push(nodes.get(idAt(lat,lon)));
      }
      return out;
    };
    for(const node of nodes.values()){
      if(!node.land){node.terminal=true;node.downstreamType="ocean";continue;}
      const from=new THREE.Vector3(...node.direction);
      let best=null,bestSlope=0;
      for(const candidate of neighbors(node)){
        if(!candidate)continue;
        const angle=from.angleTo(new THREE.Vector3(...candidate.direction));
        if(angle<1e-8)continue;
        const drop=node.elevation-candidate.elevation;
        if(drop<=0.001)continue;
        const slope=drop/(info.radius*angle);
        if(slope>bestSlope){best=candidate;bestSlope=slope;}
      }
      if(best){
        node.downstreamId=best.id;
        node.downstreamType=best.land?"land":"ocean";
        best.upstreamIds.push(node.id);
      }else{
        node.terminal=true;
        node.downstreamType="closed-basin";
      }
    }
    // Correct single-pass topological flow accumulation. Each land cell
    // contributes one unit; its accumulated upstream contribution is added
    // exactly once to its downstream receiver. Strictly downhill routing
    // guarantees an acyclic graph, so Kahn ordering visits every land cell.
    const indegree=new Map();
    const flowQueue=[];
    for(const node of nodes.values()){
      node.accumulation=node.land?1:0;
      const incoming=node.land?node.upstreamIds.filter(id=>nodes.get(id)?.land).length:0;
      indegree.set(node.id,incoming);
      if(node.land&&incoming===0)flowQueue.push(node);
    }
    let processedLandCells=0;
    for(let head=0;head<flowQueue.length;head++){
      const node=flowQueue[head];
      processedLandCells++;
      const receiver=node.downstreamId?nodes.get(node.downstreamId):null;
      if(receiver){
        receiver.accumulation+=node.accumulation;
        if(receiver.land){
          const remaining=(indegree.get(receiver.id)||0)-1;
          indegree.set(receiver.id,remaining);
          if(remaining===0)flowQueue.push(receiver);
        }
      }
    }
    const landCellCount=Array.from(nodes.values()).filter(n=>n.land).length;
    if(processedLandCells!==landCellCount)throw new Error("Hydrology routing graph is not acyclic: processed "+processedLandCells+" of "+landCellCount+" land cells.");
    const basinMap=new Map();
    for(const node of nodes.values()){
      if(!node.land)continue;
      let cursor=node,steps=0;
      const visited=new Set();
      while(cursor&&cursor.downstreamId&&steps<latCount*lonCount&&!visited.has(cursor.id)){
        visited.add(cursor.id);
        const next=nodes.get(cursor.downstreamId);
        if(!next)break;
        cursor=next;
        steps++;
      }
      const terminal=cursor||node;
      const basinId="haven-watershed-"+terminal.id;
      node.basinId=basinId;
      if(!basinMap.has(basinId))basinMap.set(basinId,{id:basinId,outletId:terminal.id,outletType:terminal.land?"closed-basin":"ocean",nodeIds:[],sourceCount:0,totalAccumulation:0});
      const basin=basinMap.get(basinId);
      basin.nodeIds.push(node.id);
      basin.totalAccumulation+=node.accumulation;
      if(node.upstreamIds.length===0)basin.sourceCount++;
    }
    const basins=Array.from(basinMap.values()).map(b=>({
      id:b.id,outletId:b.outletId,outletType:b.outletType,nodeCount:b.nodeIds.length,sourceCount:b.sourceCount,
      meanAccumulation:Math.round(b.totalAccumulation/Math.max(1,b.nodeIds.length)*100)/100,
      riverCorridorIds:b.nodeIds.filter(id=>nodes.get(id).accumulation>=8).sort((a,b)=>nodes.get(b).accumulation-nodes.get(a).accumulation).slice(0,160)
    })).sort((a,b)=>b.nodeCount-a.nodeCount||a.id.localeCompare(b.id));
    terrainHydrologyFineCache={
      body:"haven",available:true,model:"5-degree global drainage lattice; each land cell routes to its steepest lower adjacent cell",
      grid:{latitudeBands:latCount,longitudeBands:lonCount,cellCount:latCount*lonCount,latitudeDegrees:stepDegrees,longitudeDegrees:stepDegrees},
      nodeCount:nodes.size,landNodeCount:landCellCount,oceanNodeCount:Array.from(nodes.values()).filter(n=>!n.land).length,
      accumulationModel:"single-pass topological flow accumulation; each land cell contributes exactly once",
      processedLandCells,maximumAccumulation:Math.max(0,...Array.from(nodes.values()).filter(n=>n.land).map(n=>n.accumulation)),
      basinCount:basins.length,basins,nodes:Array.from(nodes.values())
    };
    return terrainHydrologyFineCache;
  }
  function terrainHydrologyFineFlowQuery(options={}) {
    const info=terrainBodyInfo(options.body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,reason:"Luna has no assumed surface-water drainage network."};
    let direction;
    if(options.position!==undefined){
      if(!info.root)throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true,false);
      const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(Number(options.position&&(options.position.x??options.position[0]))||0,Number(options.position&&(options.position.y??options.position[1]))||0,Number(options.position&&(options.position.z??options.position[2]))||0);
      direction=info.root.worldToLocal(p).normalize();
    }else{
      const d=options.direction;
      direction=d&&d.isVector3?d.clone():new THREE.Vector3(Number(d&&(d.x??d[0]))||0,Number(d&&(d.y??d[1]))||0,Number(d&&(d.z??d[2]))||0);
    }
    if(!direction||direction.lengthSq()<1e-12)throw new TypeError("Flow query requires a non-zero direction or world position.");
    direction.normalize();
    const latitude=THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(direction.y,-1,1)));
    const longitude=THREE.MathUtils.radToDeg(Math.atan2(direction.z,direction.x));
    const latIndex=Math.min(35,Math.max(0,Math.floor((latitude+90)/5)));
    const lonIndex=((Math.floor((longitude+180)/5)%72)+72)%72;
    const id="haven-flow-lat"+String(latIndex).padStart(2,"0")+"-lon"+String(lonIndex).padStart(2,"0");
    const network=buildTerrainHydrologyFineNetwork("haven");
    const node=network.nodes.find(n=>n.id===id);
    const basin=node&&network.basins.find(b=>b.id===node.basinId);
    return node?{body:"haven",available:true,nodeId:node.id,latitude:node.latitude,longitude:node.longitude,land:node.land,elevation:node.elevation,downstreamId:node.downstreamId,downstreamType:node.downstreamType,terminal:node.terminal,basinId:node.basinId,accumulation:node.accumulation,upstreamIds:node.upstreamIds.slice(),riverCorridorCandidate:node.accumulation>=8,basin:basin?{id:basin.id,outletId:basin.outletId,outletType:basin.outletType,nodeCount:basin.nodeCount,sourceCount:basin.sourceCount}:null,grid:network.grid}:null;
  }
  function terrainHydrologyFineNetworkSummary(options={}) {
    const network=buildTerrainHydrologyFineNetwork(options.body||"haven");
    if(!network.available)return network;
    const result={body:network.body,available:true,model:network.model,accumulationModel:network.accumulationModel,grid:network.grid,nodeCount:network.nodeCount,landNodeCount:network.landNodeCount,oceanNodeCount:network.oceanNodeCount,processedLandCells:network.processedLandCells,maximumAccumulation:network.maximumAccumulation,basinCount:network.basinCount,basins:network.basins,limitations:"5-degree terrain-derived routing lattice. Accumulation counts contributing cells, not water volume. No rainfall, infiltration, discharge, seasonal flow, lake filling or rendered water is simulated."};
    if(options.includeNodes===true)result.nodes=network.nodes;
    return result;
  }
  // Water geography is a deterministic interpretation of the cached drainage
  // lattice. It is queryable world data; this release does not add water meshes.
  let terrainWaterGeographyCache=null;
  function buildTerrainWaterGeography(body="haven") {
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,reason:"Luna is airless; surface-water geography is not generated."};
    if(terrainWaterGeographyCache)return terrainWaterGeographyCache;
    const network=buildTerrainHydrologyFineNetwork("haven");
    const nodes=new Map(network.nodes.map(n=>[n.id,n]));
    const latCount=36,lonCount=72;
    const neighbors=node=>{
      const out=[];
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy)continue;
        const lat=node.latIndex+dy;
        if(lat<0||lat>=latCount)continue;
        const lon=(node.lonIndex+dx+lonCount)%lonCount;
        const id="haven-flow-lat"+String(lat).padStart(2,"0")+"-lon"+String(lon).padStart(2,"0");
        const other=nodes.get(id);
        if(other)out.push(other);
      }
      return out;
    };
    const coastCells=[];
    for(const node of network.nodes){
      if(!node.land)continue;
      const oceanNeighbors=neighbors(node).filter(n=>!n.land);
      if(oceanNeighbors.length)coastCells.push({
        id:"haven-coast-"+node.id,nodeId:node.id,latitude:node.latitude,longitude:node.longitude,
        direction:node.direction.slice(),elevation:node.elevation,
        oceanNeighborIds:oceanNeighbors.map(n=>n.id),coastClass:oceanNeighbors.length>=3?"open-coast":oceanNeighbors.length===1?"inlet-or-headland":"coastal"
      });
    }
    const riverEdges=new Set(),riverSystems=[];
    for(const node of network.nodes){
      if(!node.land||node.upstreamIds.length!==0)continue;
      let cursor=node,steps=0,path=[],seen=new Set(),peak=0;
      while(cursor&&cursor.land&&steps<network.nodeCount&&!seen.has(cursor.id)){
        seen.add(cursor.id);
        path.push({nodeId:cursor.id,direction:cursor.direction.slice(),latitude:cursor.latitude,longitude:cursor.longitude,elevation:cursor.elevation,accumulation:cursor.accumulation});
        peak=Math.max(peak,cursor.accumulation);
        if(cursor.downstreamId)riverEdges.add(cursor.id+">"+cursor.downstreamId);
        cursor=cursor.downstreamId?nodes.get(cursor.downstreamId):null;
        steps++;
      }
      if(path.length<2)continue;
      const terminal=cursor||node;
      const hasOceanOutlet=terminal&&!terminal.land;
      const isCandidate=peak>=8&&path.length>=2;
      if(isCandidate)riverSystems.push({
        id:"haven-river-"+node.id,basinId:node.basinId||null,sourceNodeId:node.id,
        outletNodeId:terminal.id,outletType:hasOceanOutlet?"ocean":terminal.downstreamType==="closed-basin"?"closed-basin":"unknown",
        path,cellCount:path.length,peakAccumulation:peak,
        confidence:"procedural corridor candidate; no discharge or seasonal flow is simulated"
      });
    }
    riverSystems.sort((a,b)=>b.peakAccumulation-a.peakAccumulation||a.id.localeCompare(b.id));
    const lakes=[];
    for(const basin of network.basins){
      if(basin.outletType!=="closed-basin")continue;
      const terminal=nodes.get(basin.outletId);
      if(!terminal||!terminal.land)continue;
      const catchment=basin.nodeCount;
      if(catchment<2)continue;
      const basinNodes=network.nodes.filter(n=>n.land&&n.basinId===basin.id);
      const basinNodeIds=new Set(basinNodes.map(n=>n.id));
      let spillElevation=Infinity,spillNodeId=null;
      for(const basinNode of basinNodes)for(const adjacent of neighbors(basinNode)){
        if(!adjacent.land||basinNodeIds.has(adjacent.id))continue;
        if(adjacent.elevation<spillElevation){spillElevation=adjacent.elevation;spillNodeId=adjacent.id;}
      }
      if(!Number.isFinite(spillElevation)||spillElevation<=terminal.elevation+0.02)continue;
      const filled=new Set(),queue=[terminal],cellArea=node=>{
        const lat=THREE.MathUtils.degToRad(node.latitude),half=THREE.MathUtils.degToRad(2.5);
        return info.radius*info.radius*THREE.MathUtils.degToRad(5)*(Math.sin(lat+half)-Math.sin(lat-half));
      };
      while(queue.length){
        const current=queue.pop();
        if(!current||filled.has(current.id)||!basinNodeIds.has(current.id)||current.elevation>spillElevation)continue;
        filled.add(current.id);
        for(const adjacent of neighbors(current))if(basinNodeIds.has(adjacent.id)&&!filled.has(adjacent.id)&&adjacent.elevation<=spillElevation)queue.push(adjacent);
      }
      if(!filled.size)continue;
      const filledNodes=Array.from(filled).map(id=>nodes.get(id)).filter(Boolean);
      const shorelineIds=[];
      for(const filledNode of filledNodes)if(neighbors(filledNode).some(n=>!filled.has(n.id)))shorelineIds.push(filledNode.id);
      const estimatedArea=filledNodes.reduce((sum,n)=>sum+cellArea(n),0);
      const waterLevelElevation=spillElevation;
      lakes.push({
        id:"haven-lake-candidate-"+terminal.id,basinId:basin.id,outletNodeId:terminal.id,spillNodeId,
        centerDirection:terminal.direction.slice(),centerLatitude:terminal.latitude,centerLongitude:terminal.longitude,
        terminalElevation:terminal.elevation,spillElevation,waterLevelElevation,
        estimatedSurfaceAreaSquareMetres:Math.round(estimatedArea),filledCellCount:filled.size,
        filledCellIds:Array.from(filled).sort(),shorelineCellIds:shorelineIds.sort(),
        catchmentCellCount:catchment,status:"provisional-depression-fill",
        confidence:"coarse 5-degree depression-fill estimate; water level is the lowest sampled basin-edge saddle, not a detailed physical lake simulation"
      });
    }
    const waterBodies=[{
      id:"haven-ocean",type:"ocean",name:"Haven Global Ocean",
      connectivity:"single connected ocean assumed across all ocean-classified terrain cells",
      shorelineCellCount:coastCells.length,shorelineCellIds:coastCells.map(c=>c.id),
      note:"Ocean extent follows the existing land/ocean classification in the terrain profile."
    },...lakes.map(l=>({id:l.id,type:"lake-candidate",name:"Unresolved Lake Candidate",basinId:l.basinId,catchmentCellCount:l.catchmentCellCount,connectivity:"not yet established; candidate is not rendered or assigned a solved water surface"}))];
    terrainWaterGeographyCache={
      body:"haven",available:true,model:"terrain-derived coast adjacency and drainage-lattice river/lake candidates",
      grid:network.grid,waterBodies,coastlines:{cellCount:coastCells.length,cells:coastCells},
      rivers:{systemCount:riverSystems.length,edgeCount:riverEdges.size,systems:riverSystems},
      lakes:{candidateCount:lakes.length,candidates:lakes},
      limitations:"This is a coarse geographic data layer, not fluid simulation. River corridors follow the 5-degree drainage lattice and are not yet rendered channels. Closed basins are lake candidates only: no spill elevation, lake level, bathymetry, inundation, shoreline refinement, rainfall, discharge or seasonal variation is simulated."
    };
    return terrainWaterGeographyCache;
  }
  function terrainWaterQuery(options={}) {
    const info=terrainBodyInfo(options.body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    if(info.id==="moon")return {body:"moon",available:false,reason:"Luna has no assumed surface-water geography."};
    let direction;
    if(options.position!==undefined){
      if(!info.root)throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true,false);
      const p=options.position&&options.position.isVector3?options.position.clone():new THREE.Vector3(Number(options.position&&(options.position.x??options.position[0]))||0,Number(options.position&&(options.position.y??options.position[1]))||0,Number(options.position&&(options.position.z??options.position[2]))||0);
      direction=info.root.worldToLocal(p).normalize();
    }else{
      const d=options.direction;
      direction=d&&d.isVector3?d.clone():new THREE.Vector3(Number(d&&(d.x??d[0]))||0,Number(d&&(d.y??d[1]))||0,Number(d&&(d.z??d[2]))||0);
    }
    if(!direction||direction.lengthSq()<1e-12)throw new TypeError("Water geography query requires a non-zero direction or world position.");
    direction.normalize();
    const latitude=THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(direction.y,-1,1)));
    const longitude=THREE.MathUtils.radToDeg(Math.atan2(direction.z,direction.x));
    const latIndex=Math.min(35,Math.max(0,Math.floor((latitude+90)/5)));
    const lonIndex=((Math.floor((longitude+180)/5)%72)+72)%72;
    const nodeId="haven-flow-lat"+String(latIndex).padStart(2,"0")+"-lon"+String(lonIndex).padStart(2,"0");
    const geography=buildTerrainWaterGeography("haven");
    const coast=geography.coastlines.cells.find(c=>c.nodeId===nodeId)||null;
    const riverSystems=geography.rivers.systems.filter(r=>r.path.some(p=>p.nodeId===nodeId)).map(r=>({id:r.id,basinId:r.basinId,outletType:r.outletType,cellCount:r.cellCount,peakAccumulation:r.peakAccumulation}));
    const lake=geography.lakes.candidates.find(l=>l.filledCellIds.includes(nodeId))||null;
    return {body:"haven",available:true,nodeId,coastline:coast,riverSystems,lakeCandidate:lake,lakeSurface:lake?{waterLevelElevation:lake.waterLevelElevation,estimatedSurfaceAreaSquareMetres:lake.estimatedSurfaceAreaSquareMetres,filledCellCount:lake.filledCellCount,shorelineCellIds:lake.shorelineCellIds}:null,waterBodies:geography.waterBodies.filter(w=>w.type==="ocean"||w.basinId&&lake&&w.basinId===lake.basinId)};
  }
  function terrainWaterGeographySummary(options={}) {
    const geography=buildTerrainWaterGeography(options.body||"haven");
    if(!geography.available)return geography;
    const result={body:geography.body,available:true,model:geography.model,grid:geography.grid,waterBodies:geography.waterBodies,coastlines:{cellCount:geography.coastlines.cellCount},rivers:{systemCount:geography.rivers.systemCount,edgeCount:geography.rivers.edgeCount,systems:geography.rivers.systems.map(r=>({id:r.id,basinId:r.basinId,sourceNodeId:r.sourceNodeId,outletNodeId:r.outletNodeId,outletType:r.outletType,cellCount:r.cellCount,peakAccumulation:r.peakAccumulation}))},lakes:{candidateCount:geography.lakes.candidateCount,candidates:geography.lakes.candidates},limitations:geography.limitations};
    if(options.includeGeometry===true){result.coastlines=geography.coastlines;result.rivers=geography.rivers;}
    return result;
  }
  // Visible water surfaces are generated from the authoritative cached water
  // geography. The 5-degree data is refined by terrain samples before drawing.
  let terrainWaterRenderState={body:"haven",created:false,lakeCount:0,riverCount:0,coastline:"existing global ocean shell",resolution:"5-degree source cells refined to 1-degree surface samples"};
  function createHavenSurfaceWaterRendering(world) {
    if(!world||world.userData.krSurfaceWaterCreated)return terrainWaterRenderState;
    const geography=buildTerrainWaterGeography("haven");
    if(!geography||!geography.available)return terrainWaterRenderState;
    const root=new THREE.Group();
    root.name="KR_HAVEN_SURFACE_WATER_SYSTEM";
    root.userData.noCameraCollision=true;
    const lakeMaterial=new THREE.MeshPhysicalMaterial({color:0x269bb5,metalness:.04,roughness:.16,clearcoat:.95,clearcoatRoughness:.1,transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide});
    const riverMaterial=new THREE.MeshPhysicalMaterial({color:0x35b4ca,metalness:.02,roughness:.2,clearcoat:.9,transparent:true,opacity:.9,depthWrite:false});
    const makeDirection=(lat,lon)=>{
      const lr=THREE.MathUtils.degToRad(lat),or=THREE.MathUtils.degToRad(lon);
      return new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
    };
    let lakeCount=0,riverCount=0;
    const selectedLakes=geography.lakes.candidates.slice().sort((a,b)=>b.estimatedSurfaceAreaSquareMetres-a.estimatedSurfaceAreaSquareMetres).slice(0,24);
    for(const lake of selectedLakes){
      const positions=[],indices=[];
      const subdivision=5;
      for(const cellId of lake.filledCellIds){
        const match=/^haven-flow-lat(\d{2})-lon(\d{2})$/.exec(cellId);
        if(!match)continue;
        const latIndex=Number(match[1]),lonIndex=Number(match[2]);
        const latMin=-90+latIndex*5,lonMin=-180+lonIndex*5;
        for(let y=0;y<subdivision;y++)for(let x=0;x<subdivision;x++){
          const lat0=latMin+y,lat1=latMin+y+1,lon0=lonMin+x,lon1=lonMin+x+1;
          const center=makeDirection((lat0+lat1)*.5,(lon0+lon1)*.5);
          const sample=terrainProfile(center.x,center.y,center.z);
          if(!sample.land||sample.elevation>lake.waterLevelElevation+.05)continue;
          const base=positions.length/3;
          for(const [lat,lon] of [[lat0,lon0],[lat0,lon1],[lat1,lon1],[lat1,lon0]]){
            const d=makeDirection(lat,lon);
            const radius=CONFIG.planetRadius+lake.waterLevelElevation+.16;
            positions.push(d.x*radius,d.y*radius,d.z*radius);
          }
          indices.push(base,base+2,base+1,base,base+3,base+2);
        }
      }
      if(!indices.length)continue;
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh=new THREE.Mesh(geometry,lakeMaterial);
      mesh.name="KR_HAVEN_LAKE_"+lake.id;
      mesh.userData.noCameraCollision=true;
      mesh.userData.krWaterFeature={id:lake.id,kind:"lake",basinId:lake.basinId,waterLevelElevation:lake.waterLevelElevation,estimatedSurfaceAreaSquareMetres:lake.estimatedSurfaceAreaSquareMetres,sourceResolutionDegrees:5,renderSubcellDegrees:1};
      mesh.renderOrder=3;
      root.add(mesh);
      WorldService.registerEntity(mesh,{id:lake.id,kind:"water-body",name:"Haven Lake",material:"water",tags:["water","lake","environment","non-solid"],state:{waterLevelElevation:lake.waterLevelElevation,basinId:lake.basinId}});
      lakeCount++;
    }
    const riverSystems=geography.rivers.systems.slice().sort((a,b)=>b.peakAccumulation-a.peakAccumulation).slice(0,16);
    let remainingSamples=2600;
    for(const river of riverSystems){
      if(river.path.length<2||remainingSamples<12)continue;
      const points=[];
      for(let i=0;i<river.path.length-1&&remainingSamples>0;i++){
        const a=new THREE.Vector3(...river.path[i].direction).normalize();
        const b=new THREE.Vector3(...river.path[i+1].direction).normalize();
        const angle=a.angleTo(b),steps=Math.max(2,Math.min(8,Math.ceil(angle/THREE.MathUtils.degToRad(.7))));
        for(let j=0;j<steps;j++){
          if(points.length&&i>0&&j===0)continue;
          const t=j/steps;
          const d=a.clone().lerp(b,t).normalize();
          const sample=terrainProfile(d.x,d.y,d.z);
          const p=d.multiplyScalar(CONFIG.planetRadius+sample.elevation+.22);
          points.push(p);
          remainingSamples--;
          if(remainingSamples<=0)break;
        }
      }
      const last=river.path[river.path.length-1];
      if(last&&remainingSamples>0){
        const d=new THREE.Vector3(...last.direction).normalize(),sample=terrainProfile(d.x,d.y,d.z);
        points.push(d.multiplyScalar(CONFIG.planetRadius+sample.elevation+.22));
        remainingSamples--;
      }
      if(points.length<3)continue;
      const curve=new THREE.CatmullRomCurve3(points,false,"centripetal",.35);
      const radius=THREE.MathUtils.clamp(.42+Math.log2(Math.max(2,river.peakAccumulation))*.22,.55,1.8);
      const geometry=new THREE.TubeGeometry(curve,Math.max(12,points.length*2),radius,5,false);
      const mesh=new THREE.Mesh(geometry,riverMaterial);
      mesh.name="KR_HAVEN_RIVER_"+river.id;
      mesh.userData.noCameraCollision=true;
      mesh.userData.krWaterFeature={id:river.id,kind:"river",basinId:river.basinId,outletType:river.outletType,peakAccumulation:river.peakAccumulation,sourceResolutionDegrees:5,renderedWidthMetres:radius*2};
      mesh.renderOrder=4;
      root.add(mesh);
      WorldService.registerEntity(mesh,{id:river.id,kind:"watercourse",name:"Haven River",material:"water",tags:["water","river","environment","non-solid"],state:{basinId:river.basinId,outletType:river.outletType,peakAccumulation:river.peakAccumulation}});
      riverCount++;
    }
    world.add(root);
    world.userData.krSurfaceWaterCreated=true;
    terrainWaterRenderState={body:"haven",created:true,lakeCount,riverCount,coastline:"existing global ocean shell",resolution:"5-degree drainage source cells; lake surfaces refined to 1-degree samples; river paths terrain-sampled between drainage nodes",limitations:"Water surfaces are visual representations of provisional terrain-derived geography. River discharge, animation, erosion, dynamic water levels and detailed shoreline simulation are not implemented."};
    return terrainWaterRenderState;
  }
  function terrainWaterRenderingSummary(){return {...terrainWaterRenderState};}
  function terrainClimateDescriptor(body,direction,sample) {
    const info=terrainBodyInfo(body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    const v=direction&&direction.isVector3?direction.clone():new THREE.Vector3(
      Number(direction&&(direction.x??direction[0]))||0,
      Number(direction&&(direction.y??direction[1]))||0,
      Number(direction&&(direction.z??direction[2]))||0
    );
    if(v.lengthSq()<1e-12)throw new TypeError("Climate query requires a non-zero direction.");
    v.normalize();
    const latitude=Math.abs(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y,-1,1))));
    const elevation=Number(sample&&sample.elevation)||0;
    const elevationCooling=THREE.MathUtils.clamp(Math.max(0,elevation)/24,0,0.32);
    const latitudeCooling=THREE.MathUtils.clamp(latitude/90,0,1)*0.78;
    const thermal=THREE.MathUtils.clamp(1-latitudeCooling-elevationCooling,0,1);
    let moisture=0,maritimeInfluence=0,climateClass,biome,aridity;
    if(info.id==="moon") {
      moisture=0;
      climateClass=latitude>=67?"polar-vacuum":"cold-vacuum";
      biome="airless-regolith";
      aridity="airless";
    } else {
      let oceanHits=0,observations=0;
      const north=new THREE.Vector3(0,1,0);
      let east=north.clone().cross(v);
      if(east.lengthSq()<1e-8)east.set(1,0,0);
      east.normalize();
      const tangentNorth=v.clone().cross(east).normalize();
      const angles=[5,10,18];
      for(const degrees of angles)for(let k=0;k<8;k++) {
        const a=k*Math.PI/4;
        const tangent=east.clone().multiplyScalar(Math.cos(a)).addScaledVector(tangentNorth,Math.sin(a));
        const probe=v.clone().multiplyScalar(Math.cos(THREE.MathUtils.degToRad(degrees))).addScaledVector(tangent,Math.sin(THREE.MathUtils.degToRad(degrees))).normalize();
        const nearby=info.profile(probe.x,probe.y,probe.z);
        if(!nearby.land)oceanHits++;
        observations++;
      }
      maritimeInfluence=oceanHits/Math.max(1,observations);
      const latitudeMoisture=0.58+0.22*Math.cos(THREE.MathUtils.degToRad(latitude*1.25));
      const terrainDrying=THREE.MathUtils.clamp(Math.max(0,elevation-7)/24,0,0.24);
      moisture=THREE.MathUtils.clamp(latitudeMoisture*0.62+maritimeInfluence*0.58-terrainDrying,0,1);
      climateClass=latitude<23.5?"tropical":latitude<38?"subtropical":latitude<58?"temperate":latitude<72?"subarctic":"polar";
      aridity=moisture<0.24?"arid":moisture<0.43?"semiarid":moisture<0.67?"subhumid":"humid";
      if(thermal<0.22)biome="alpine-tundra";
      else if(climateClass==="polar"||climateClass==="subarctic")biome=moisture>0.48?"boreal-woodland":"tundra";
      else if(thermal>0.68&&moisture<0.28)biome="hot-desert";
      else if(moisture<0.28)biome="temperate-desert";
      else if(moisture<0.48)biome=thermal>0.55?"savanna-and-grassland":"steppe";
      else if(thermal>0.72)biome="tropical-woodland";
      else if(moisture>0.70)biome="temperate-forest";
      else biome="mixed-grassland-and-woodland";
    }
    return {
      body:info.id,
      latitude:Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y,-1,1)))*100)/100,
      elevation:Math.round(elevation*100)/100,
      temperatureIndex:Math.round(thermal*1000)/1000,
      moistureIndex:Math.round(moisture*1000)/1000,
      maritimeInfluence:Math.round(maritimeInfluence*1000)/1000,
      climateClass,aridity,biome,
      model:info.id==="moon"?"airless-body baseline; no atmospheric climate is implied":"latitude/elevation thermal proxy plus local ocean-adjacency moisture proxy",
      confidence:"coarse procedural classification; not a simulated atmospheric or hydrological model"
    };
  }
  function terrainClimateQuery(options={}) {
    const info=terrainBodyInfo(options.body);
    if(!info)throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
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
    const sample=info.profile(direction&&direction.isVector3?direction.x:Number(direction&&(direction.x??direction[0]))||0,direction&&direction.isVector3?direction.y:Number(direction&&(direction.y??direction[1]))||0,direction&&direction.isVector3?direction.z:Number(direction&&(direction.z??direction[2]))||0);
    return terrainClimateDescriptor(info.id,direction,sample);
  }
  function terrainRegionClimateSummary(body,latMin,lonMin) {
    const info=terrainBodyInfo(body);
    const counts={climate:{},biome:{},aridity:{}},samples=[];
    for(const fy of [0.2,0.5,0.8])for(const fx of [0.2,0.5,0.8]) {
      const lat=latMin+30*fy,lon=lonMin+30*fx,lr=THREE.MathUtils.degToRad(lat),or=THREE.MathUtils.degToRad(lon);
      const d=new THREE.Vector3(Math.cos(lr)*Math.cos(or),Math.sin(lr),Math.cos(lr)*Math.sin(or));
      const c=terrainClimateDescriptor(info.id,d,info.profile(d.x,d.y,d.z));
      for(const [group,key] of [["climate",c.climateClass],["biome",c.biome],["aridity",c.aridity]])counts[group][key]=(counts[group][key]||0)+1;
      samples.push(c);
    }
    const fractions=group=>Object.fromEntries(Object.entries(counts[group]).map(([key,n])=>[key,Math.round(n/9*1000)/1000]));
    return {sampleCount:9,climateFractions:fractions("climate"),biomeFractions:fractions("biome"),aridityFractions:fractions("aridity"),note:"Nine deterministic interior samples; coarse composition estimate, not area-weighted or meteorological data."};
  }

  function terrainFeatureQuery(options = {}) {
    const info = terrainBodyInfo(options.body);
    if (!info) throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    let direction;
    if (options.position !== undefined) {
      if (!info.root) throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true,false);
      const p = options.position && options.position.isVector3 ? options.position.clone() : new THREE.Vector3(
        Number(options.position && (options.position.x ?? options.position[0])) || 0,
        Number(options.position && (options.position.y ?? options.position[1])) || 0,
        Number(options.position && (options.position.z ?? options.position[2])) || 0
      );
      direction = info.root.worldToLocal(p).normalize();
    } else {
      const d = options.direction;
      direction = d && d.isVector3 ? d.clone() : new THREE.Vector3(
        Number(d && (d.x ?? d[0])) || 0,
        Number(d && (d.y ?? d[1])) || 0,
        Number(d && (d.z ?? d[2])) || 0
      );
    }
    if (direction.lengthSq() < 1e-12) throw new TypeError("Terrain feature query requires a non-zero direction or a position away from the body centre.");
    direction.normalize();
    const profile = info.profile(direction.x,direction.y,direction.z);
    return {body:info.id,direction:[direction.x,direction.y,direction.z],elevation:profile.elevation,landform:profile.landform||"plain",feature:terrainFeatureDescriptor(info.id,profile),namedFeatures:terrainNamedFeatureQuery(info.id,direction),climate:terrainClimateDescriptor(info.id,direction,profile),region:terrainRegionInfo(info.id,direction,profile).id};
  }

  function terrainRegionInfo(body, direction, sample) {
    const v = direction && direction.isVector3 ? direction.clone() : new THREE.Vector3(
      Number(direction && (direction.x ?? direction[0])) || 0,
      Number(direction && (direction.y ?? direction[1])) || 0,
      Number(direction && (direction.z ?? direction[2])) || 0
    );
    if (v.lengthSq() < 1e-12) throw new TypeError("Terrain region direction must be non-zero.");
    v.normalize();
    const latitude = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)));
    const longitude = THREE.MathUtils.radToDeg(Math.atan2(v.z, v.x));
    const latBand = Math.min(5, Math.max(0, Math.floor((latitude + 90) / 30)));
    const lonBand = Math.min(11, Math.max(0, Math.floor((longitude + 180) / 30)));
    const latMin = -90 + latBand * 30, lonMin = -180 + lonBand * 30;
    const landform = String(sample && sample.landform || "plain");
    const centerLatitude = latMin + 15, centerLongitude = lonMin + 15;
    const latRad = THREE.MathUtils.degToRad(centerLatitude), lonRad = THREE.MathUtils.degToRad(centerLongitude);
    const centerDirection = new THREE.Vector3(Math.cos(latRad) * Math.cos(lonRad), Math.sin(latRad), Math.cos(latRad) * Math.sin(lonRad));
    const info = terrainBodyInfo(body);
    const centerSample = info ? info.profile(centerDirection.x, centerDirection.y, centerDirection.z) : null;
    const representativeLandform = String(centerSample && centerSample.landform || landform);
    return {
      id: String(body) + "-lat" + String(latBand).padStart(2, "0") + "-lon" + String(lonBand).padStart(2, "0"),
      body: String(body),
      name: (String(body) === "moon" ? "Luna" : "Haven") + " Region " + String(latBand + 1).padStart(2, "0") + "-" + String(lonBand + 1).padStart(2, "0"),
      landform,
      localLandform: landform,
      representativeLandform,
      featureSummary: terrainRegionFeatureSummary(body, latMin, lonMin),
      namedFeatureIds: terrainRegionNamedFeatureCoverage(body,latMin,lonMin),
      climateSummary: terrainRegionClimateSummary(body,latMin,lonMin),
      centerFeature: centerSample ? terrainFeatureDescriptor(body, centerSample) : null,
      centerElevation: centerSample ? centerSample.elevation : null,
      centerLand: centerSample ? !!centerSample.land : null,
      centerDirection: [centerDirection.x, centerDirection.y, centerDirection.z],
      grid: { latitudeBand: latBand, longitudeBand: lonBand, latitudeDegrees: 30, longitudeDegrees: 30 },
      bounds: { latitudeMin: latMin, latitudeMax: latMin + 30, longitudeMin: lonMin, longitudeMax: lonMin + 30 },
      coordinate: { latitude, longitude }
    };
  }

  function terrainRegionQuery(options = {}) {
    const info = terrainBodyInfo(options.body);
    if (!info) throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    let direction;
    if (options.position !== undefined) {
      if (!info.root) throw new Error("Terrain body is not initialized yet.");
      info.root.updateWorldMatrix(true, false);
      const p = options.position && options.position.isVector3 ? options.position.clone() : new THREE.Vector3(
        Number(options.position && (options.position.x ?? options.position[0])) || 0,
        Number(options.position && (options.position.y ?? options.position[1])) || 0,
        Number(options.position && (options.position.z ?? options.position[2])) || 0
      );
      direction = info.root.worldToLocal(p).normalize();
    } else {
      const d = options.direction;
      direction = d && d.isVector3 ? d.clone() : new THREE.Vector3(
        Number(d && (d.x ?? d[0])) || 0,
        Number(d && (d.y ?? d[1])) || 0,
        Number(d && (d.z ?? d[2])) || 0
      );
    }
    if (direction.lengthSq() < 1e-12) throw new TypeError("Terrain region query requires a non-zero direction or a position away from the body centre.");
    direction.normalize();
    return terrainRegionInfo(info.id, direction, info.profile(direction.x, direction.y, direction.z));
  }

  // Authoritative terrain queries. The renderer samples this same deterministic
  // profile; callers can inspect terrain without reading the rendered mesh.
  function terrainBodyInfo(body) {
    const id = String(body || activeSurfaceBody || "haven").toLowerCase();
    if (id === "moon" || id === "luna") return {id:"moon",root:moonWorld,radius:CONFIG.moonRadius,profile:moonTerrainProfile};
    if (id === "haven" || id === "planet") return {id:"haven",root:planetWorld,radius:CONFIG.planetRadius,profile:terrainProfile};
    return null;
  }
  function terrainDirectionSample(body, direction) {
    const info = terrainBodyInfo(body);
    if (!info) throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    const v = direction && direction.isVector3 ? direction.clone() : new THREE.Vector3(
      Number(direction && (direction.x ?? direction[0])) || 0,
      Number(direction && (direction.y ?? direction[1])) || 0,
      Number(direction && (direction.z ?? direction[2])) || 0
    );
    if (v.lengthSq() < 1e-12) throw new TypeError("Terrain direction must be non-zero.");
    v.normalize();
    const sample = info.profile(v.x,v.y,v.z);
    const region = terrainRegionInfo(info.id, v, sample);
    return {body:info.id,direction:[v.x,v.y,v.z],baseRadius:info.radius,surfaceRadius:info.radius+sample.elevation,elevation:sample.elevation,land:!!sample.land,landform:sample.landform||"plain",feature:terrainFeatureDescriptor(info.id,sample),climate:terrainClimateDescriptor(info.id,v,sample),region,profile:{...sample}};
  }
  function terrainWorldSample(body, worldPosition) {
    const info = terrainBodyInfo(body);
    if (!info) throw new Error("Unknown terrain body. Use 'haven' or 'moon'.");
    const p = worldPosition && worldPosition.isVector3 ? worldPosition.clone() : new THREE.Vector3(
      Number(worldPosition && (worldPosition.x ?? worldPosition[0])) || 0,
      Number(worldPosition && (worldPosition.y ?? worldPosition[1])) || 0,
      Number(worldPosition && (worldPosition.z ?? worldPosition[2])) || 0
    );
    if (!info.root) throw new Error("Terrain body is not initialized yet.");
    info.root.updateWorldMatrix(true,false);
    const local=info.root.worldToLocal(p.clone()), radial=local.clone().normalize();
    if(radial.lengthSq()<1e-12)throw new TypeError("World position cannot be at the planet centre.");
    const sample=info.profile(radial.x,radial.y,radial.z);
    const region=terrainRegionInfo(info.id,radial,sample);
    let east=new THREE.Vector3(0,1,0).cross(radial);
    if(east.lengthSq()<1e-7)east.set(1,0,0);
    east.normalize();
    const north=radial.clone().cross(east).normalize();
    const step=1/info.radius;
    const at=d=>{const n=radial.clone().addScaledVector(d,step).normalize();return info.profile(n.x,n.y,n.z).elevation;};
    const metres=info.radius*step*2;
    const ge=(at(east)-at(east.clone().negate()))/metres;
    const gn=(at(north)-at(north.clone().negate()))/metres;
    const normal=radial.clone().addScaledVector(east,-ge).addScaledVector(north,-gn).normalize();
    const surfaceLocal=radial.clone().multiplyScalar(info.radius+sample.elevation);
    const surfaceWorld=info.root.localToWorld(surfaceLocal);
    const rotation=info.root.getWorldQuaternion(new THREE.Quaternion());
    normal.applyQuaternion(rotation).normalize();
    radial.applyQuaternion(rotation).normalize();
    return {body:info.id,position:[p.x,p.y,p.z],surfacePosition:[surfaceWorld.x,surfaceWorld.y,surfaceWorld.z],direction:[radial.x,radial.y,radial.z],elevation:sample.elevation,land:!!sample.land,landform:sample.landform||"plain",feature:terrainFeatureDescriptor(info.id,sample),climate:terrainClimateDescriptor(info.id,radial,sample),region,terrainNormal:[normal.x,normal.y,normal.z],radialUp:[radial.x,radial.y,radial.z],slopeDegrees:THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(normal.dot(radial),-1,1))),profile:{...sample}};
  }
  function createLandingSite(world) {
    const latitude = 0.12;
    const longitude = 0.08 - 100 / (CONFIG.planetRadius * Math.cos(latitude));
    const normal = new THREE.Vector3(
      Math.cos(latitude) * Math.cos(longitude),
      Math.sin(latitude),
      Math.cos(latitude) * Math.sin(longitude)
    ).normalize();
    const ground = terrainProfile(normal.x, normal.y, normal.z).elevation;
    const site = new THREE.Group();
    site.position.copy(normal).multiplyScalar(CONFIG.planetRadius + ground + 0.35);
    site.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

    const deck=new THREE.Mesh(new THREE.BoxGeometry(82,.75,68),makeMaterial(0x53636a,{metalness:.38,roughness:.82}));deck.position.y=-.18;site.add(deck);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.5,9.5,.65,12),makeMaterial(0x667b82,{metalness:.48,roughness:.72}));site.add(pad);
    const padPaint=new THREE.MeshBasicMaterial({color:0x9bdde0});
    for(const x of [-25,25]){
      const secondary=new THREE.Mesh(new THREE.CylinderGeometry(9,9,.62,12),makeMaterial(0x667b82,{metalness:.48,roughness:.72}));secondary.position.set(x,.04,0);site.add(secondary);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(7.8,.16,5,32),padPaint);ring.rotation.x=Math.PI/2;ring.position.set(x,.42,0);site.add(ring);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;const light=new THREE.Mesh(new THREE.SphereGeometry(.24,6,5),new THREE.MeshBasicMaterial({color:0xffd18b}));light.position.set(x+Math.cos(a)*9.8,.5,Math.sin(a)*9.8);site.add(light);}
    }
    const terminalMat=makeMaterial(0x8b9b9b,{metalness:.28,roughness:.7}),terminalGlass=new THREE.MeshStandardMaterial({color:0x79c8d1,emissive:0x17454b,emissiveIntensity:.25,metalness:.4,roughness:.2});
    const terminal=new THREE.Mesh(new THREE.BoxGeometry(25,7,12),terminalMat);terminal.userData.krSolidCollider=true;terminal.position.set(0,3.35,-25);site.add(terminal);
    const terminalWindows=new THREE.Mesh(new THREE.BoxGeometry(22,3.2,.16),terminalGlass);terminalWindows.position.set(0,4.2,-18.9);site.add(terminalWindows);
    const portControlTower=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.8,13,7),terminalMat);portControlTower.userData.krSolidCollider=true;portControlTower.position.set(15,6.5,-26);site.add(portControlTower);
    const towerCab=new THREE.Mesh(new THREE.BoxGeometry(5,3,5),terminalGlass);towerCab.position.set(15,12,-26);site.add(towerCab);
    const towerLight=new THREE.PointLight(0xffc77d,1.7,32);towerLight.position.set(15,14,-26);site.add(towerLight);
    for(let z=-30;z<=30;z+=10){const stripe=new THREE.Mesh(new THREE.BoxGeometry(1,.05,4),padPaint);stripe.position.set(0,.24,z);site.add(stripe);}

    const padCore = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 5.8, 0.68, 12),
      new THREE.MeshBasicMaterial({ color: 0xb59a69 })
    );
    site.add(padCore);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.8, 7, 6),
      makeMaterial(0x7f8d91, { metalness: 0.55 })
    );
    tower.position.set(6.2, 3.5, -5.8);
    site.add(tower);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffbd70 })
    );
    beacon.position.set(6.2, 7.5, -5.8);
    site.add(beacon);

    const mastLight = new THREE.PointLight(0xffb86a, 2.2, 24);
    mastLight.position.copy(beacon.position);
    site.add(mastLight);
    world.add(site);
  }


