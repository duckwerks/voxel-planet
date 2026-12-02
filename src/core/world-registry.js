  // ============================================================
  // SEEDED RANDOM GENERATOR
  // ============================================================

  function seededRandom(seed) {
    let state = seed >>> 0;

    return function () {
      state += 0x6D2B79F5;

      let t = state;

      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Shared physical reference: one world unit represents approximately one metre.
  const WORLD_SCALE = Object.freeze({
    unitsPerMeter: 1, explorerHeight: 2.0, doorwayHeight: 3.2,
    moonBuggyLength: 7.5, motorcycleLength: 3.0, mountLength: 3.2,
    jetpackHeight: 1.2, walkSpeed: 5.2, maxWalkSlopeDegrees: 45,
    cameraClearance: 0.55
  });

  // A lightweight planetary character controller. The capsule dimensions
  // describe the player's collision envelope; terrain contact is solved
  // analytically against Haven's deterministic radial heightfield.
  const PLAYER_CAPSULE = Object.freeze({
    height: WORLD_SCALE.explorerHeight,
    radius: 0.42,
    maxSubstepDistance: 0.20,
    verticalWallThresholdDegrees: 89.5,
    groundSkin: 0.03
  });
  // First-pass planetary gravity model in game-world metres per second squared.
  const BODY_PHYSICS = Object.freeze({
    haven: Object.freeze({ gravity: 9.8, radius: CONFIG.planetRadius }),
    moon: Object.freeze({ gravity: 1.62, radius: CONFIG.moonRadius })
  });
  // UNIVERSAL PHYSICS FOUNDATION. Orbital time is game-scaled; local gravity
  // uses reusable radial or directional fields with inverse-square falloff.
  const PHYSICS_G=6.67430e-11, gravityFields=new Map(), sphericalBoundaries=[];

  // ONE WORLD: stable entity identity and shared state, layered over legacy render/physics adapters.
  const WORLD_SCHEMA_VERSION = "kepler-world/6";
  const worldEntities = new Map();
  const worldObjectIds = new WeakMap();
  let worldRevision = 0;
  function worldVector(v) {
    if (!v) return null;
    if (Array.isArray(v)) return v.slice(0,3).map(Number);
    if (v.isVector3) return [v.x,v.y,v.z];
    if ([v.x,v.y,v.z].every(Number.isFinite)) return [v.x,v.y,v.z];
    return null;
  }
  function registerWorldEntity(object, profile = {}) {
    if (!object || typeof object !== "object") throw new TypeError("World entities require an object reference.");
    const id = String(profile.id || object.name || object.uuid || "");
    if (!id) throw new Error("World entities require a stable id.");
    const existing = worldEntities.get(id) || null;
    if (existing && existing.object !== object) throw new Error('World entity id "' + id + '" is already owned by a different object.');
    const instanceId = Number.isInteger(profile.instanceId) ? profile.instanceId : (existing ? existing.instanceId : null);
    if (object.isObject3D && instanceId === null) {
      const mappedId = worldObjectIds.get(object);
      if (mappedId && mappedId !== id) {
        const mappedEntity = worldEntities.get(mappedId);
        if (mappedEntity && mappedEntity.object === object) throw new Error('World object is already registered as "' + mappedId + '".');
        worldObjectIds.delete(object);
      }
    }
    const e = existing || { id, createdAt: Date.now(), state: Object.create(null), tags: [], lifecycle: "active" };
    e.kind = String(profile.kind || e.kind || "object");
    e.name = String(profile.name || object.name || e.name || id);
    e.representation = profile.representation || (object.isObject3D ? "three-object3d" : "data-object");
    e.owner = profile.owner !== undefined ? profile.owner : (e.owner || null);
    e.persistence = profile.persistence || e.persistence || "session";
    e.material = profile.material || e.material || "unknown";
    for (const k of ["massKg","densityKgM3","structuralStrength"]) if (profile[k] !== undefined) e[k] = Math.max(0, Number(profile[k]) || 0);
    e.instanceId = instanceId;
    e.localPosition = profile.localPosition !== undefined ? worldVector(profile.localPosition) : (e.localPosition || null);
    e.object = object; e.objectUuid = object.uuid || e.objectUuid || null;
    // Non-rendered spatial entities (gravity volumes, boundaries, portals)
    // may anchor their world position to a live Object3D plus local offset.
    if (profile.spatialRoot !== undefined) e.spatialRoot = profile.spatialRoot;
    if (profile.spatialOffset !== undefined) e.spatialOffset = worldVector(profile.spatialOffset);
    e.parentId = profile.parentId !== undefined ? profile.parentId : (e.parentId || null);
    const incomingTags = Array.isArray(profile.tags) ? profile.tags.map(String) : [];
    e.tags = profile.replaceTags
      ? Array.from(new Set(incomingTags))
      : Array.from(new Set([...(e.tags || []), ...incomingTags]));
    if (profile.state && typeof profile.state === "object") Object.assign(e.state, profile.state);
    if (profile.metadata && typeof profile.metadata === "object") e.metadata = { ...(e.metadata || {}), ...profile.metadata };
    e.lifecycle = profile.lifecycle || "active"; e.updatedAt = Date.now();
    worldEntities.set(id,e);
    if (object.isObject3D && e.instanceId === null) {
      worldObjectIds.set(object,id);
      object.userData = object.userData || {};
      object.userData.krWorldId = id;
    }
    worldRevision++;
    return e;
  }
  function syncWorldEntity(e) {
    const o=e && e.object;
    if ((!o || !o.isObject3D) && e && e.spatialRoot && e.spatialRoot.isObject3D) {
      const root=e.spatialRoot;
      root.updateWorldMatrix(true,false);
      const offset=e.spatialOffset||[0,0,0];
      const p=root.localToWorld(new THREE.Vector3(offset[0],offset[1],offset[2]));
      const q=root.getWorldQuaternion(new THREE.Quaternion());
      const z=root.getWorldScale(new THREE.Vector3());
      e.transform={position:[p.x,p.y,p.z],quaternion:[q.x,q.y,q.z,q.w],scale:[z.x,z.y,z.z],coordinateSpace:"world"};
      return e;
    }
    if (!o || !o.isObject3D) return e;
    if (e.instanceId !== null && e.localPosition) {
      e.transform={position:e.localPosition.slice(),coordinateSpace:"parent-local"};
      return e;
    }
    o.updateWorldMatrix(true,false);
    const p=o.getWorldPosition(new THREE.Vector3()), q=o.getWorldQuaternion(new THREE.Quaternion()), z=o.getWorldScale(new THREE.Vector3());
    e.transform={position:[p.x,p.y,p.z],quaternion:[q.x,q.y,q.z,q.w],scale:[z.x,z.y,z.z],localPosition:[o.position.x,o.position.y,o.position.z],coordinateSpace:"world"};
    const parent=o.parent && worldObjectIds.get(o.parent); if(parent)e.parentId=parent;
    return e;
  }
  function worldEntitySnapshot(e) {
    syncWorldEntity(e);
    return {id:e.id,name:e.name,kind:e.kind,representation:e.representation,owner:e.owner,persistence:e.persistence,lifecycle:e.lifecycle,parentId:e.parentId,objectUuid:e.objectUuid,instanceId:e.instanceId,localPosition:e.localPosition,transform:e.transform?{...e.transform}:null,physical:{massKg:e.massKg??null,densityKgM3:e.densityKgM3??null,structuralStrength:e.structuralStrength??null,material:e.material},tags:e.tags.slice(),state:{...e.state},metadata:{...(e.metadata||{})},createdAt:e.createdAt,updatedAt:e.updatedAt};
  }
  function getWorldEntity(id) { const e=worldEntities.get(String(id)); return e?worldEntitySnapshot(e):null; }
  function listWorldEntities(options={}) {
    const limit=Math.max(1,Math.min(5000,Number(options.limit)||500)), kind=options.kind?String(options.kind):null, tag=options.tag?String(options.tag):null, lifecycle=options.lifecycle===undefined?"active":String(options.lifecycle), out=[];
    for(const e of worldEntities.values()){if(kind&&e.kind!==kind)continue;if(lifecycle&&e.lifecycle!==lifecycle)continue;if(tag&&!e.tags.includes(tag))continue;out.push(worldEntitySnapshot(e));if(out.length>=limit)break;}
    return out;
  }
  function queryWorldEntities(options={}) {
    const c=worldVector(options.center), radius=Number.isFinite(Number(options.radius))?Math.max(0,Number(options.radius)):Infinity, r2=radius*radius, kind=options.kind?String(options.kind):null, tag=options.tag?String(options.tag):null, limit=Math.max(1,Math.min(2000,Number(options.limit)||250)), out=[];
    for(const e of worldEntities.values()){
      if(e.lifecycle!=="active"||(kind&&e.kind!==kind)||(tag&&!e.tags.includes(tag)))continue;
      const snap=worldEntitySnapshot(e),p=snap.transform&&snap.transform.position;
      if(c&&p&&snap.transform.coordinateSpace!=="parent-local"){
        const dx=p[0]-c[0],dy=p[1]-c[1],dz=p[2]-c[2],d2=dx*dx+dy*dy+dz*dz;
        if(d2>r2)continue;
        snap.distance=Math.sqrt(d2);
      }else if(c&&radius!==Infinity)continue;
      out.push(snap);
    }
    if(c)out.sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
    return out.slice(0,limit);
  }
  // Shared spatial service. All spatial categories are queried through the same
  // world entity registry and world-space transform resolver.
  function queryWorldSpatial(options={}) {
    const center=worldVector(options.center);
    if (!center || !center.every(Number.isFinite)) throw new TypeError("Spatial queries require a finite world-space center.");
    const radius=options.radius===undefined?Infinity:Number(options.radius);
    if (!(radius>=0) || Number.isNaN(radius)) throw new TypeError("Spatial query radius must be non-negative.");
    const kinds=Array.isArray(options.kinds)?new Set(options.kinds.map(String)):null;
    const tags=Array.isArray(options.tags)?new Set(options.tags.map(String)):null;
    const limit=Math.max(1,Math.min(5000,Number(options.limit)||250));
    const results=[];
    // Filter before truncation so unrelated entities cannot hide nearby physics.
    for(const entity of worldEntities.values()){
      if(entity.lifecycle!=="active" || (kinds&&!kinds.has(entity.kind)) ||
        (tags&&!entity.tags.some(tag=>tags.has(tag)))) continue;
      const snap=worldEntitySnapshot(entity),p=snap.transform&&snap.transform.position;
      if(p && snap.transform.coordinateSpace!=="parent-local"){
        const dx=p[0]-center[0],dy=p[1]-center[1],dz=p[2]-center[2],d2=dx*dx+dy*dy+dz*dz;
        if(d2>radius*radius)continue;
        snap.distance=Math.sqrt(d2);
      } else if(radius!==Infinity) continue;
      results.push(snap);
    }
    results.sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
    return results.slice(0,limit);
  }
  function nearestWorldSpatial(options={}) {
    const results=queryWorldSpatial({...options,limit:1});
    return results[0]||null;
  }
  function queryPhysicalInteractions(options={}) {
    const center=worldVector(options.center);
    if(!center || !center.every(Number.isFinite)) throw new TypeError("Physical interaction queries require a finite world-space center.");
    const radius=options.radius===undefined?12:Number(options.radius);
    if(!Number.isFinite(radius)||radius<0) throw new TypeError("Physical interaction radius must be finite and non-negative.");
    const limit=Math.max(1,Math.min(1000,Number(options.limit)||200));
    const all=queryWorldSpatial({center,radius,limit:5000});
    const solids=all.filter(e=>e.tags.includes("collision")||e.tags.includes("solid"));
    const supports=all.filter(e=>e.tags.includes("walkable")||e.tags.includes("support"));
    const gravity=all.filter(e=>e.kind==="gravity-field"||e.tags.includes("gravity"));
    const boundaries=all.filter(e=>e.kind==="world-boundary"||e.tags.includes("boundary"));
    const terrain=all.filter(e=>e.kind==="terrain"||e.tags.includes("terrain"));
    const structures=all.filter(e=>e.kind==="structure"||e.tags.includes("structure"));
    // Characters, NPCs, fauna and vehicles share actor discovery without
    // replacing their more specific physical-interaction categories.
    const actors=all.filter(e=>e.tags.includes("actor")||e.tags.includes("living-actor")||e.kind==="npc"||e.kind==="fauna"||(e.kind==="character"&&e.representation==="spatial-identity"));
    return {center,radius,revision:worldRevision,entities:all.slice(0,limit),solids:solids.slice(0,limit),supports:supports.slice(0,limit),terrain:terrain.slice(0,limit),structures:structures.slice(0,limit),actors:actors.slice(0,limit),gravityFields:gravity.slice(0,limit),boundaries:boundaries.slice(0,limit),nearestSolid:solids[0]||null,nearestSupport:supports[0]||null};
  }
  function discoverPhysicalInteractions(options={}) {
    const result=queryPhysicalInteractions(options);
    return {revision:result.revision,nearby:result.entities,solids:result.solids,supports:result.supports,terrain:result.terrain,structures:result.structures,actors:result.actors,gravityFields:result.gravityFields,boundaries:result.boundaries,nearestSolid:result.nearestSolid,nearestSupport:result.nearestSupport};
  }
  function evaluateActorPhysics(options={}) {
    if(!THREE)throw new Error("Three.js physics services are not ready.");
    const actor=options.actor||null;
    let position=worldVector(options.position);
    if(!position&&actor&&actor.isObject3D){
      actor.updateWorldMatrix(true,false);
      const p=actor.getWorldPosition(new THREE.Vector3());position=[p.x,p.y,p.z];
    }
    if(!position)throw new TypeError("Actor physics evaluation requires a world position or Object3D.");
    const pos=new THREE.Vector3(position[0],position[1],position[2]);
    let up=worldVector(options.up),forward=worldVector(options.forward);
    if(!up&&actor&&actor.isObject3D){const q=actor.getWorldQuaternion(new THREE.Quaternion());const v=new THREE.Vector3(0,1,0).applyQuaternion(q);up=[v.x,v.y,v.z];}
    if(!up)up=[0,1,0];
    const upVector=new THREE.Vector3(up[0],up[1],up[2]);
    if(upVector.lengthSq()<1e-8)upVector.set(0,1,0);else upVector.normalize();
    if(!forward&&actor&&actor.isObject3D){const v=actor.getWorldDirection(new THREE.Vector3());forward=[v.x,v.y,v.z];}
    if(!forward)forward=[0,0,-1];
    const forwardVector=new THREE.Vector3(forward[0],forward[1],forward[2]);
    if(forwardVector.lengthSq()<1e-8)forwardVector.set(0,0,-1);else forwardVector.normalize();
    const radius=Math.max(0.05,Number(options.radius)||0.45);
    const height=Math.max(radius*2,Number(options.height)||2);
    const lookAhead=Math.max(0,Math.min(30,Number(options.lookAhead)||Math.max(1.5,radius*3)));
    const gravity=queryGravityField(pos);
    const gravityUp=gravity&&gravity.up?gravity.up.clone().normalize():upVector.clone();
    const gravityVector=gravity?gravityUp.clone().multiplyScalar(-Math.max(0,Number(gravity.magnitude)||0)):new THREE.Vector3();
    let support=null;
    if(options.includeSupport!==false){
      try{support=sampleFootSupport(pos,gravityUp,{maxRise:Number.isFinite(options.maxRise)?Math.max(0,options.maxRise):0.65,maxDrop:Number.isFinite(options.maxDrop)?Math.max(0,options.maxDrop):1.5,preferredSupportObject:options.preferredSupportObject||null});}
      catch(error){support=null;}
    }
    const right=new THREE.Vector3().crossVectors(forwardVector,gravityUp);
    if(right.lengthSq()<1e-8)right.set(1,0,0);else right.normalize();
    const rayOrigin=pos.clone().addScaledVector(gravityUp,height*0.5);
    const offsets=[0,-radius*0.8,radius*0.8];
    let obstacle=null;
    if(lookAhead>0&&solidColliders.length){
      const raycaster=new THREE.Raycaster();raycaster.near=0.05;raycaster.far=lookAhead;
      for(const offset of offsets){
        const origin=rayOrigin.clone().addScaledVector(right,offset);
        raycaster.set(origin,forwardVector);
        const hits=raycaster.intersectObjects(solidColliders,true);
        const hit=hits.find(h=>h.object&&h.object.visible&&h.distance>0.05);
        if(hit&&(!obstacle||hit.distance<obstacle.distance)){
          const id=hit.object.userData&&hit.object.userData.krWorldId||worldObjectIds.get(hit.object)||null;
          obstacle={id,distance:hit.distance,point:[hit.point.x,hit.point.y,hit.point.z],normal:hit.face?hit.face.normal.clone().transformDirection(hit.object.matrixWorld).toArray():null,objectName:hit.object.name||null};
        }
      }
    }
    const boundaryContacts=[];
    for(const boundary of sphericalBoundaries){
      if(!boundary.root)continue;
      boundary.root.updateWorldMatrix(true,false);
      const local=boundary.root.worldToLocal(pos.clone()),delta=local.sub(boundary.center),distance=delta.length(),signedDistance=boundary.radius-distance;
      const threshold=Math.max(radius*2,Number(options.boundaryThreshold)||3);
      if(Math.abs(signedDistance)<=threshold||distance>=boundary.radius){
        boundaryContacts.push({id:boundary.id,distanceM:distance,radiusM:boundary.radius,signedDistanceM:signedDistance,inside:distance<=boundary.radius,near:Math.abs(signedDistance)<=threshold,normalLocal:distance>1e-8?delta.normalize().toArray():[0,1,0]});
      }
    }
    const nearby=queryPhysicalInteractions({center:position,radius:Math.max(lookAhead+radius,Number(options.discoveryRadius)||12),limit:Math.max(20,Math.min(250,Number(options.limit)||100))});
    return {
      position,up:gravityUp.toArray(),forward:forwardVector.toArray(),
      gravity:gravity?{fieldId:gravity.id,kind:gravity.kind,magnitudeMS2:gravity.magnitude,vectorMS2:gravityVector.toArray(),altitudeM:gravity.altitude}:null,
      support:support?{grounded:!!support.grounded,supportId:support.supportId||null,position:support.position.toArray(),normal:(support.terrainNormal||support.up||gravityUp).toArray(),slopeDegrees:Number(support.slopeDegrees)||0,terrain:support.terrain||null,terrainSample:support.terrainSample||null}:null,
      obstacle,boundaries:boundaryContacts,nearby:{revision:nearby.revision,solids:nearby.solids,supports:nearby.supports,terrain:nearby.terrain,structures:nearby.structures,actors:nearby.actors,terrainSamples:support&&support.terrainSample?[support.terrainSample]:[],gravityFields:nearby.gravityFields,boundaries:nearby.boundaries},
      probe:{radiusM:radius,heightM:height,lookAheadM:lookAhead}
    };
  }
  function registerPhysicalWorldEntity(object,profile={}) {
    const p={...profile},tags=new Set(Array.isArray(p.tags)?p.tags.map(String):[]);
    const role=String(p.physicalRole||p.kind||"").toLowerCase();
    if(p.solid===true||["solid","collider","structure","rock","obstacle"].includes(role)){tags.add("physical");tags.add("solid");tags.add("collision");}
    if(p.walkable===true||p.support===true||["terrain","ground","support-surface","walkable"].includes(role)){tags.add("physical");tags.add("support");tags.add("walkable");}
    if(["terrain","ground"].includes(role))tags.add("terrain");
    if(["structure","building"].includes(role))tags.add("structure");
    p.tags=Array.from(tags);
    p.kind=p.kind||(["terrain","ground"].includes(role)?"terrain":["structure","building"].includes(role)?"structure":"physical-object");
    delete p.physicalRole;delete p.solid;delete p.walkable;delete p.support;
    return registerWorldEntity(object,p);
  }

  function setWorldEntityState(id,patch) {
    const e=worldEntities.get(String(id));
    if(!e||!patch||typeof patch!=="object"||Array.isArray(patch))return false;
    Object.assign(e.state,patch);e.updatedAt=Date.now();worldRevision++;return true;
  }
  function worldFiniteArray(value,length,label) {
    const a=Array.isArray(value)?value.slice(0,length):(value&&typeof value==="object"?Array.from({length},(_,i)=>value[["x","y","z","w"][i]]):null);
    if(!a||a.length!==length||!a.every(v=>Number.isFinite(Number(v))))throw new TypeError("World transform "+label+" must contain "+length+" finite numbers.");
    return a.map(Number);
  }
  function setWorldEntityTransform(id,patch={}) {
    const e=worldEntities.get(String(id));
    if(!e||!e.object||!e.object.isObject3D||e.instanceId!==null||!patch||typeof patch!=="object"||Array.isArray(patch))return false;
    const o=e.object,space=patch.space==="world"?"world":"local";
    if(patch.position!==undefined){
      const a=worldFiniteArray(patch.position,3,"position"),p=new THREE.Vector3(a[0],a[1],a[2]);
      if(space==="world"&&o.parent){o.parent.updateWorldMatrix(true,false);o.parent.worldToLocal(p);}
      o.position.copy(p);
    }
    if(patch.quaternion!==undefined||patch.rotation!==undefined){
      let q;
      if(patch.quaternion!==undefined){const a=worldFiniteArray(patch.quaternion,4,"quaternion");q=new THREE.Quaternion(a[0],a[1],a[2],a[3]).normalize();}
      else {const a=worldFiniteArray(patch.rotation,3,"rotation");q=new THREE.Quaternion().setFromEuler(new THREE.Euler(a[0],a[1],a[2],"XYZ"));}
      if(space==="world"&&o.parent){o.parent.updateWorldMatrix(true,false);const parentQ=o.parent.getWorldQuaternion(new THREE.Quaternion());q.premultiply(parentQ.invert()).normalize();}
      o.quaternion.copy(q);
    }
    if(patch.scale!==undefined){const a=worldFiniteArray(patch.scale,3,"scale");o.scale.set(a[0],a[1],a[2]);}
    o.updateMatrix();o.updateWorldMatrix(true,false);
    e.updatedAt=Date.now();worldRevision++;
    return worldEntitySnapshot(e);
  }
  function refreshWorldEntities(options={}) {
    const kind=options.kind?String(options.kind):null,tag=options.tag?String(options.tag):null;
    let refreshed=0,changed=0;
    for(const e of worldEntities.values()){
      if(kind&&e.kind!==kind)continue;
      if(tag&&!e.tags.includes(tag))continue;
      const before=e.transform?JSON.stringify(e.transform):"";
      syncWorldEntity(e);
      const after=e.transform?JSON.stringify(e.transform):"";
      if(before!==after)changed++;
      refreshed++;
    }
    if(changed)worldRevision++;
    return {schema:WORLD_SCHEMA_VERSION,revision:worldRevision,refreshed,changed,entityCount:worldEntities.size};
  }
  function removeWorldEntity(id) {
    const k=String(id),e=worldEntities.get(k);if(!e)return false;
    if(e.object&&e.object.isObject3D){
      const ownsObjectIdentity=e.instanceId===null&&worldObjectIds.get(e.object)===k;
      if(ownsObjectIdentity)worldObjectIds.delete(e.object);
      if(e.object.userData&&e.object.userData.krPhysics&&e.object.userData.krPhysics.id===k)delete e.object.userData.krPhysics;
      if(e.instanceId===null){
        if(e.object.userData&&e.object.userData.krWorldId===k)delete e.object.userData.krWorldId;
        const colliderIndex=solidColliders.indexOf(e.object);
        if(colliderIndex>=0){
          solidColliders.splice(colliderIndex,1);
          solidCache.delete(e.object);
          solidSpatialFrame=-1;
          solidSpatialBuckets.clear();
          solidSpatialOversized.length=0;
        }
        const supportId=e.object.userData&&e.object.userData.krWalkableSurface;
        if(supportId){const i=walkableSurfaces.indexOf(e.object);if(i>=0)walkableSurfaces.splice(i,1);}
      }
    }
    PhysicalBodyRegistryService.remove(k);
    if(k.startsWith("gravity-field:"))gravityFields.delete(k.slice("gravity-field:".length));
    if(k.startsWith("world-boundary:")){
      const boundaryId=k.slice("world-boundary:".length);
      const index=sphericalBoundaries.findIndex(b=>b.id===boundaryId);
      if(index>=0)sphericalBoundaries.splice(index,1);
    }
    worldEntities.delete(k);worldRevision++;return true;
  }
  function worldSnapshot(options={}) {
    const limit=Math.max(1,Math.min(5000,Number(options.limit)||500)),kind=options.kind?String(options.kind):null,tag=options.tag?String(options.tag):null,lifecycle=options.lifecycle===undefined?"active":String(options.lifecycle),entities=[];
    let matched=0;
    for(const e of worldEntities.values()){
      if((kind&&e.kind!==kind)||(tag&&!e.tags.includes(tag))||(lifecycle&&e.lifecycle!==lifecycle))continue;
      matched++;
      if(entities.length<limit)entities.push(worldEntitySnapshot(e));
    }
    return {schema:WORLD_SCHEMA_VERSION,revision:worldRevision,entityCount:worldEntities.size,matched,returned:entities.length,truncated:matched>entities.length,entities};
  }

  const HAVEN_DAY_SECONDS=7200, HAVEN_YEAR_SECONDS=21600, LUNA_ORBIT_SECONDS=2700, LAST_STOP_ORBIT_SECONDS=43200;
  function registerGravityField(id,field){
    if(!id||!field||!field.root)throw new Error("Gravity fields require an id and transform root.");
    const key=String(id);
    const record={id:key,...field};
    gravityFields.set(key,record);
    // Gravity volumes are first-class One World entities. Their live force
    // calculation remains in queryGravityField; the registry owns identity,
    // classification, metadata and lifecycle visibility.
    registerWorldEntity(record,{
      id:"gravity-field:"+key,
      kind:"gravity-field",
      name:key,
      tags:["spatial","gravity","gravity-field"],
      persistence:"session",
      spatialRoot:field.root,
      spatialOffset:field.center||[0,0,0],
      metadata:{
        shape:String(field.shape||"unknown"),
        priority:Number(field.priority)||0,
        radius:Number.isFinite(Number(field.radius))?Number(field.radius):null,
        influenceRadius:Number.isFinite(Number(field.influenceRadius))?Number(field.influenceRadius):null,
        magnitude:Number.isFinite(Number(field.magnitude))?Number(field.magnitude):null,
        surfaceGravity:Number.isFinite(Number(field.surfaceGravity))?Number(field.surfaceGravity):null
      }
    });
    return record;
  }
  function queryGravityField(worldPosition){
    if(!worldPosition)return null;
    const point=worldPosition.isVector3?worldPosition:new THREE.Vector3(Number(worldPosition.x),Number(worldPosition.y),Number(worldPosition.z));
    if(![point.x,point.y,point.z].every(Number.isFinite))return null;
    let best=null;
    for(const field of gravityFields.values()){
      const root=field.root;if(!root)continue;root.updateWorldMatrix(true,false);
      const local=root.worldToLocal(point.clone());
      if(field.shape==="box"){
        const b=field.bounds;
        if(local.x<b.minX||local.x>b.maxX||local.y<b.minY||local.y>b.maxY||local.z<b.minZ||local.z>b.maxZ)continue;
        const up=new THREE.Vector3(0,1,0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).normalize();
        const c={id:field.id,kind:"directional",magnitude:field.magnitude,up,priority:field.priority||0,altitude:0};
        if(!best||c.priority>best.priority)best=c;
      }else if(field.shape==="radial"){
        const distance=Math.max(.001,local.length()),altitude=distance-field.radius;
        if(altitude < -2 || altitude > field.influenceRadius)continue;
        const up=local.clone().normalize().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).normalize();
        const magnitude=field.massKg>0?PHYSICS_G*field.massKg/Math.pow(Math.max(distance,field.radius),2):field.surfaceGravity*Math.pow(field.radius/Math.max(distance,field.radius),2);
        const c={id:field.id,kind:"radial",magnitude,up,priority:field.priority||0,altitude};
        if(!best||c.priority>best.priority||(c.priority===best.priority&&c.altitude<best.altitude))best=c;
      }
    }
    return best;
  }
  function registerSphericalBoundary(spec){
    if(!spec||!spec.id||!spec.root||!spec.center||!(spec.radius>0))throw new Error("Spherical boundary requires id, root, center and positive radius.");
    const boundary={id:String(spec.id),root:spec.root,center:spec.center.clone(),radius:spec.radius,portal:typeof spec.portal==="function"?spec.portal:null};
    const existing=sphericalBoundaries.findIndex(b=>b.id===boundary.id);
    if(existing>=0)sphericalBoundaries[existing]=boundary;else sphericalBoundaries.push(boundary);
    // Boundaries join the same identity/lifecycle registry as bodies, supports
    // and colliders; portal execution remains owned by the boundary resolver.
    registerWorldEntity(boundary,{
      id:"world-boundary:"+boundary.id,
      kind:"world-boundary",
      name:boundary.id,
      tags:["spatial","boundary","world-boundary"],
      persistence:"session",
      spatialRoot:boundary.root,
      spatialOffset:[boundary.center.x,boundary.center.y,boundary.center.z],
      metadata:{shape:"sphere",radius:boundary.radius,center:[boundary.center.x,boundary.center.y,boundary.center.z],hasPortal:!!boundary.portal}
    });
    return boundary.id;
  }
  function resolveWorldBoundaries(fromWorld,toWorld){
    let result=toWorld.clone();
    for(const boundary of sphericalBoundaries){
      const root=boundary.root;root.updateWorldMatrix(true,false);
      const from=root.worldToLocal(fromWorld.clone()),to=root.worldToLocal(result.clone()),center=boundary.center;
      const a=from.clone().sub(center),b=to.clone().sub(center),r0=a.length(),r1=b.length(),radius=boundary.radius;
      const crossed=(r0<radius&&r1>=radius)||(r0>radius&&r1<=radius);
      if(!crossed)continue;
      const t=THREE.MathUtils.clamp((radius-r0)/(r1-r0),0,1),crossing=from.clone().lerp(to,t);
      if(boundary.portal&&boundary.portal(crossing))continue;
      const normal=b.lengthSq()>1e-8?b.normalize():a.normalize(),safeRadius=r0<radius?radius-.18:radius+.18;
      result=root.localToWorld(center.clone().addScaledVector(normal,safeRadius));
    }
    return result;
  }
  function registerCorePhysics(){
    const massFromGravity=(g,r)=>g*r*r/PHYSICS_G;
    if(planetWorld){const massKg=massFromGravity(BODY_PHYSICS.haven.gravity,CONFIG.planetRadius),densityKgM3=massKg/((4/3)*Math.PI*Math.pow(CONFIG.planetRadius,3));PhysicalBodyRegistryService.register(planetWorld,{id:"haven",kind:"planet",massKg,densityKgM3,material:"rock-water"});registerGravityField("haven-surface",{root:planetWorld,shape:"radial",radius:CONFIG.planetRadius,massKg,influenceRadius:2400,priority:1});}
    if(moonWorld){const massKg=massFromGravity(BODY_PHYSICS.moon.gravity,CONFIG.moonRadius),densityKgM3=massKg/((4/3)*Math.PI*Math.pow(CONFIG.moonRadius,3));PhysicalBodyRegistryService.register(moonWorld,{id:"luna",kind:"moon",massKg,densityKgM3,material:"rock"});registerGravityField("luna-surface",{root:moonWorld,shape:"radial",radius:CONFIG.moonRadius,massKg,influenceRadius:900,priority:1});}
    if(station){PhysicalBodyRegistryService.register(station,{id:"last-stop",kind:"space-station",massKg:24000000,densityKgM3:4200,material:"steel-composite"});registerGravityField("last-stop-deck",{root:station,shape:"box",bounds:{minX:-41,maxX:154,minY:4.5,maxY:90,minZ:-47,maxZ:47},magnitude:9.8,priority:20});}
    if(solarHabitatStation){PhysicalBodyRegistryService.register(solarHabitatStation,{id:"solar-commons",kind:"space-station",massKg:78000000,densityKgM3:3900,material:"steel-glass"});registerGravityField("solar-commons-dock",{root:solarHabitatStation,shape:"box",bounds:{minX:46,maxX:162,minY:4.5,maxY:90,minZ:-52,maxZ:190},magnitude:9.8,priority:20});}
    if(ship)VehicleWorldIdentityService.register(ship,{id:"space-rv",kind:"spacecraft",role:"spacecraft",controllable:true,massKg:18000,densityKgM3:950,material:"aluminium-composite"});
    if(playerAvatar)PhysicalBodyRegistryService.register(playerAvatar,{id:"player",kind:"character",massKg:85,densityKgM3:985,material:"living"});
    if(centralStar)PhysicalBodyRegistryService.register(centralStar,{id:"sol",kind:"star",massKg:1.989e30,densityKgM3:1408,material:"plasma"});
    if(asteroidBelt&&asteroidBelt.userData.krAsteroidMasses)for(const a of asteroidBelt.userData.krAsteroidMasses)PhysicalBodyRegistryService.register(asteroidBelt,{id:"asteroid-"+a.instanceId,kind:"asteroid",massKg:a.massKg,densityKgM3:a.densityKgM3,material:"rock",instanceId:a.instanceId,localPosition:a.localPosition});
    if(scene)scene.traverse(node=>{
      const p=node.userData&&node.userData.krPhysicsProfile;
      if(p&&(["boat","personal-watercraft"].includes(String(p.kind))))VehicleWorldIdentityService.register(node,{...p,id:p.id||node.name||("entity-"+node.uuid),role:p.kind,controllable:true});
      else if(p&&String(p.kind)==="animal") {
        // Ambient fauna are already published by FaunaWorldPublicationService;
        // independent habitat fauna still need their own physical-body record.
        if(!PhysicalBodyRegistryService.hasObject(node))PhysicalBodyRegistryService.register(node,{...p,id:p.id||node.name||("entity-"+node.uuid)});
      }
      else if(p)PhysicalBodyRegistryService.register(node,{...p,id:p.id||node.name||("entity-"+node.uuid)});
      else if(node.isGroup&&(node.userData.characterName||node.userData.krNpc||node.name.startsWith("KR_NPC_")||node.name.startsWith("KR_SOLAR_COMMONS_NPC_")||node.name.startsWith("KR_DINER_PATRON_")))PhysicalBodyRegistryService.register(node,{id:node.name||("npc-"+node.uuid),kind:"npc",massKg:78,densityKgM3:985,material:"living"});
      else if(node.name==="KR_HAVEN_UTILITY_ROVER")VehicleWorldIdentityService.register(node,{id:"haven-rover",kind:"rover",role:"lunar-utility-rover",controllable:true,massKg:3500,densityKgM3:1100,material:"aluminium-steel"});
      else if(node.name==="KR_WINGED_SPACE_SEMI")VehicleWorldIdentityService.register(node,{id:"winged-space-semi",kind:"hauler",role:"space-semi",controllable:false,massKg:26000,densityKgM3:1200,material:"steel-composite"});
    });
  }
  function createHavenOrbitalSystem(){
    if(!planetWorld||!moonOrbit||!station)return;
    havenOrbitRoot=new THREE.Group();havenOrbitRoot.name="KR_HAVEN_SOLAR_ORBIT";havenOrbitRoot.position.set(-500,180,-1350);scene.add(havenOrbitRoot);
    havenOrbitRoot.attach(planetWorld);havenOrbitRoot.attach(moonOrbit);
    lastStopOrbitRoot=new THREE.Group();lastStopOrbitRoot.name="KR_LAST_STOP_ORBIT";lastStopOrbitRoot.position.copy(planetWorld.position);havenOrbitRoot.add(lastStopOrbitRoot);lastStopOrbitRoot.attach(station);
    const radius=Math.hypot(planetWorld.position.x,planetWorld.position.z);
    havenOrbitLine=new THREE.Mesh(new THREE.TorusGeometry(radius,.28,4,256),new THREE.MeshBasicMaterial({color:0x7894a8,transparent:true,opacity:.16,depthWrite:false}));
    havenOrbitLine.rotation.x=Math.PI/2;havenOrbitLine.position.y=planetWorld.position.y;havenOrbitLine.name="KR_HAVEN_SOLAR_ORBIT_LINE";havenOrbitRoot.add(havenOrbitLine);
    const stopRadius=Math.hypot(station.position.x,station.position.z);
    lastStopOrbitLine=new THREE.Mesh(new THREE.TorusGeometry(stopRadius,.22,4,192),new THREE.MeshBasicMaterial({color:0x7894a8,transparent:true,opacity:.18,depthWrite:false}));
    lastStopOrbitLine.rotation.x=Math.PI/2;lastStopOrbitLine.position.y=station.position.y;lastStopOrbitLine.name="KR_LAST_STOP_ORBIT_LINE";lastStopOrbitRoot.add(lastStopOrbitLine);
  }
  function advanceAstronomy(delta){
    if(!havenOrbitRoot||!planetWorld)return;
    let carryRoot=null,localPosition=null,oldQuaternion=null;
    if(onFoot&&playerAvatar&&!playerInSpaceFlight){
      if(stationInteriorMode&&stationWalkRoot)carryRoot=stationWalkRoot;
      else if(activeSurfaceBody==="moon")carryRoot=moonWorld;
      else if(activeSurfaceBody==="haven")carryRoot=planetWorld;
    }
    if(carryRoot){carryRoot.updateWorldMatrix(true,false);localPosition=carryRoot.worldToLocal(playerAvatar.position.clone());oldQuaternion=carryRoot.getWorldQuaternion(new THREE.Quaternion());}
    havenOrbitRoot.rotation.y+=delta*(Math.PI*2/HAVEN_YEAR_SECONDS);
    planetWorld.rotation.y+=delta*(Math.PI*2/HAVEN_DAY_SECONDS);
    if(moonOrbit)moonOrbit.rotation.y+=delta*(Math.PI*2/LUNA_ORBIT_SECONDS);
    if(lastStopOrbitRoot)lastStopOrbitRoot.rotation.y+=delta*(Math.PI*2/LAST_STOP_ORBIT_SECONDS);
    if(solarHabitatOrbit)solarHabitatOrbit.rotation.y+=delta*.00042;
    if(solarHabitatRing)solarHabitatRing.rotation.y+=delta*.56;
    if(stationRing)stationRing.rotation.z+=delta*.11;
    if(asteroidBelt)asteroidBelt.rotation.y+=delta*.0018;
    if(havenSunLight&&centralStar&&planetWorld){
      havenSunLight.position.copy(centralStar.position);
      havenSunLight.target.position.copy(planetWorld.getWorldPosition(new THREE.Vector3()));
    }
    if(carryRoot&&localPosition){
      carryRoot.updateWorldMatrix(true,false);playerAvatar.position.copy(carryRoot.localToWorld(localPosition));
      const q=carryRoot.getWorldQuaternion(new THREE.Quaternion()).multiply(oldQuaternion.invert());
      playerUp.applyQuaternion(q).normalize();playerHeading.applyQuaternion(q).normalize();
      if(playerFlightForward)playerFlightForward.applyQuaternion(q).normalize();
      orientAvatar();
    }
  }

  const PLAYER_JUMP_SPEED = 4.2;
  const random = seededRandom(CONFIG.seed);

  // The avatar root is positioned just high enough that the lowest point
  // of the resting boot sole clears the sampled terrain by ~1.5 cm.
  // Boot sole bottom is approximately -0.115 units relative to the root.
  const AVATAR_SOLE_CLEARANCE = 0.13;



  // Stable service boundary for consumers outside the world-registry subsystem.
  // This facade delegates to the existing authoritative functions and owns no
  // duplicate entity, physics, gravity, or boundary state.
  const WorldService = Object.freeze({
    registerEntity: (...args) => registerWorldEntity(...args),
    registerPhysicalEntity: (...args) => registerPhysicalWorldEntity(...args),
    syncEntity: (...args) => syncWorldEntity(...args),
    getEntity: (...args) => getWorldEntity(...args),
    listEntities: (...args) => listWorldEntities(...args),
    queryEntities: (...args) => queryWorldEntities(...args),
    querySpatial: (...args) => queryWorldSpatial(...args),
    nearestSpatial: (...args) => nearestWorldSpatial(...args),
    queryPhysicalInteractions: (...args) => queryPhysicalInteractions(...args),
    discoverPhysicalInteractions: (...args) => discoverPhysicalInteractions(...args),
    evaluateActorPhysics: (...args) => evaluateActorPhysics(...args),
    setEntityState: (...args) => setWorldEntityState(...args),
    setEntityTransform: (...args) => setWorldEntityTransform(...args),
    refreshEntities: (...args) => refreshWorldEntities(...args),
    removeEntity: (...args) => removeWorldEntity(...args),
    snapshot: (...args) => worldSnapshot(...args),
    summary: () => ({ schema: WORLD_SCHEMA_VERSION, revision: worldRevision, entities: worldEntities.size }),
    registerPhysicalBody: (...args) => PhysicalBodyRegistryService.register(...args),
    registerGravityField: (...args) => registerGravityField(...args),
    queryGravityField: (...args) => queryGravityField(...args),
    registerSphericalBoundary: (...args) => registerSphericalBoundary(...args),
    resolveBoundaries: (...args) => resolveWorldBoundaries(...args)
  });
