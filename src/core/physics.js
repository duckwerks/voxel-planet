  function resolveSurfaceStep(fromPosition,desiredPosition){
    const start=sampleSurface(fromPosition);
    const movement=desiredPosition.clone().sub(fromPosition);
    const distance=movement.length();
    if(distance<1e-6)return start;
    const steps=Math.max(1,Math.ceil(distance/PLAYER_CAPSULE.maxSubstepDistance));
    let accepted=start;
    for(let i=1;i<=steps;i++){
      const candidate=sampleSurface(fromPosition.clone().addScaledVector(movement,i/steps));
      if(candidate.slopeDegrees>=PLAYER_CAPSULE.verticalWallThresholdDegrees)break;
      accepted=candidate;
    }
    return accepted;
  }
  const solidColliders = [];
  const walkableSurfaces = [];
  let walkSurfaceRaycaster = null;
  let walkSurfaceNormalMatrix = null;
  const WALK_SURFACE_MAX_SLOPE_DEGREES = 62;
  // Maximum vertical drop accepted during one grounded-walk support sample.
  // Larger drops become falling transitions; gradual walkable ramps remain valid.
  const MAX_GROUNDED_STEP_DOWN = 0.55;

  // SOLID-WORLD COLLISION // shared two-metre explorer capsule.
  // v0.3.82b: oriented-box (OBB) collision. Every collider keeps a cached
  // box in its OWN local frame; the player's capsule is transformed into
  // that frame for the test. Buildings tilted to follow the planet's
  // curvature therefore collide with their true shape (the old world-axis
  // AABB inflated them into invisible walls), the per-call Box3 rebuild is
  // gone, and the contact face normal lets us slide along walls.
  let solidFrame = 0;
  let solidCache = new WeakMap();
  let solidScratchData = null;
  // The spatial hash is rebuilt at most once per frame, on the first
  // character-collision query. Static and moving colliders share one index.
  const SOLID_SPATIAL_CELL_SIZE = 24;
  const SOLID_SPATIAL_MAX_CELLS_PER_COLLIDER = 512;
  let solidSpatialFrame = -1;
  let solidSpatialBuckets = new Map();
  let solidSpatialOversized = [];
  let solidSpatialCandidates = [];
  let solidSpatialSeen = new Set();
  // Per-frame counters make broadphase behavior observable during in-browser
  // acceptance runs without changing collision decisions or player movement.
  const solidCollisionStats = {
    queries:0,candidateReferences:0,broadPhaseSurvivors:0,
    narrowPhaseTests:0,indexBuilds:0,indexedColliders:0,
    occupiedCells:0,oversizedColliders:0,
    movementCalls:0,requestedDistance:0,acceptedDistance:0,
    sweepPasses:0,sweepSteps:0,maxSweepSteps:0,
    blockedContacts:0,slideProjections:0,overlapEscapeStarts:0,
    stepUpAttempts:0,stepUpSuccesses:0
  };
  function resetSolidCollisionStats(){
    solidCollisionStats.queries=0;
    solidCollisionStats.candidateReferences=0;
    solidCollisionStats.broadPhaseSurvivors=0;
    solidCollisionStats.narrowPhaseTests=0;
    solidCollisionStats.indexBuilds=0;
    solidCollisionStats.indexedColliders=0;
    solidCollisionStats.occupiedCells=0;
    solidCollisionStats.oversizedColliders=0;
    solidCollisionStats.movementCalls=0;
    solidCollisionStats.requestedDistance=0;
    solidCollisionStats.acceptedDistance=0;
    solidCollisionStats.sweepPasses=0;
    solidCollisionStats.sweepSteps=0;
    solidCollisionStats.maxSweepSteps=0;
    solidCollisionStats.blockedContacts=0;
    solidCollisionStats.slideProjections=0;
    solidCollisionStats.overlapEscapeStarts=0;
    solidCollisionStats.stepUpAttempts=0;
    solidCollisionStats.stepUpSuccesses=0;
  }
  // Support sampling has its own counters because a successful obstacle
  // broadphase does not prove that floors, decks, roofs and ramps are found.
  const supportSampleStats = {
    samples:0,raycasts:0,raycastHits:0,invalidHits:0,
    slopeRejected:0,rangeRejected:0,structuralSelections:0,
    terrainFallbacks:0,misses:0
  };
  function resetSupportSampleStats(){
    supportSampleStats.samples=0;
    supportSampleStats.raycasts=0;
    supportSampleStats.raycastHits=0;
    supportSampleStats.invalidHits=0;
    supportSampleStats.slopeRejected=0;
    supportSampleStats.rangeRejected=0;
    supportSampleStats.structuralSelections=0;
    supportSampleStats.terrainFallbacks=0;
    supportSampleStats.misses=0;
  }
  const SOLID_SKIN = PLAYER_CAPSULE.radius + PLAYER_CAPSULE.groundSkin;

  function rebuildSolidColliderCache(){
    solidColliders.length=0;
    walkableSurfaces.length=0;
    solidCache=new WeakMap();
    solidSpatialFrame=-1;
    solidSpatialBuckets.clear();
    solidSpatialOversized.length=0;
    if(!scene)return;
    const colliderParts = new Set();
    scene.traverse(node=>{
      if(!node.userData)return;
      if(node.userData.krSolidCollider)colliderParts.add(node);
      if(node.userData.krSolidRoot){
        node.traverse(part=>{
          if(part.isMesh&&part.geometry)colliderParts.add(part);
        });
      }
      if(node.userData.krWalkableSurface)walkableSurfaces.push(node);
    });
    solidColliders.push(...colliderParts);
    // ONE WORLD bridge: collision geometry is still handled by the mature
    // solid broad/narrow-phase pipeline, but every collider now has a shared
    // entity identity and can be discovered through World queries.
    for(const object of solidColliders){
      const existingId=worldObjectIds.get(object);
      const id=existingId||((object.userData&&object.userData.krWorldId)||("collider:"+(object.uuid||object.name)));
      registerWorldEntity(object,{id,tags:["collision","solid"],persistence:"session"});
      object.userData=object.userData||{};
      object.userData.krWorldId=id;
    }
    // Walkable surfaces share that same identity whenever they are also
    // colliders; support-only meshes receive their own stable World identity.
    for(const surface of walkableSurfaces){
      const existingId=worldObjectIds.get(surface);
      const supportLabel=String(surface.userData.krWalkableSurface||surface.name||surface.uuid);
      const id=existingId||surface.userData.krWorldId||("support:"+supportLabel);
      registerWorldEntity(surface,{id,tags:["support","walkable"],persistence:"session"});
      surface.userData=surface.userData||{};
      surface.userData.krWorldId=id;
    }
  }
  function solidScratch(){
    if(!solidScratchData)solidScratchData={a:new THREE.Vector3(),b:new THREE.Vector3(),m:new THREE.Vector3(),start:new THREE.Vector3(),end:new THREE.Vector3(),range:[0,1],corner:new THREE.Vector3(),mat:new THREE.Matrix4(),inv:new THREE.Matrix4()};
    return solidScratchData;
  }
  // The collider's bounds expressed in its own local frame.
  function buildSolidRecord(object,previous){
    const s=solidScratch(),box=new THREE.Box3();
    object.updateWorldMatrix(true,true);
    s.inv.copy(object.matrixWorld).invert();
    object.traverse(node=>{
      if(!node.isMesh||!node.geometry)return;
      let bb=null;
      if(node.isInstancedMesh){if(node.boundingBox===null||node.boundingBox===undefined)node.computeBoundingBox();bb=node.boundingBox;}
      else{if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();bb=node.geometry.boundingBox;}
      if(!bb||bb.isEmpty())return;
      s.mat.multiplyMatrices(s.inv,node.matrixWorld);
      for(let i=0;i<8;i++){
        s.corner.set(i&1?bb.max.x:bb.min.x,i&2?bb.max.y:bb.min.y,i&4?bb.max.z:bb.min.z).applyMatrix4(s.mat);
        box.expandByPoint(s.corner);
      }
    });
    const rec=previous||{inv:new THREE.Matrix4(),nm:new THREE.Matrix3(),center:new THREE.Vector3(),radius:0,spatialCenter:new THREE.Vector3(),spatialRadius:0,worldBoundsMin:new THREE.Vector3(),worldBoundsMax:new THREE.Vector3(),worldCorner:new THREE.Vector3(),sx:1,sy:1,sz:1,frame:-1,worldFrame:-1,object};
    if(!rec.worldBoundsMin)rec.worldBoundsMin=new THREE.Vector3();
    if(!rec.worldBoundsMax)rec.worldBoundsMax=new THREE.Vector3();
    if(!rec.worldCorner)rec.worldCorner=new THREE.Vector3();
    rec.box=box.isEmpty()?null:box;
    rec.stamp=performance.now();
    rec.frame=-1;
    if(rec.box){
      rec.localCenter=rec.box.getCenter(new THREE.Vector3());
      rec.localRadius=rec.box.getSize(new THREE.Vector3()).length()*0.5;
    }
    return rec;
  }
  function solidRecord(object){
    let rec=solidCache.get(object);
    // Groups (shops, rover) may animate internally, so refresh their bounds occasionally.
    if(!rec||(object.userData.krSolidRoot&&performance.now()-rec.stamp>1500)){rec=buildSolidRecord(object,rec);solidCache.set(object,rec);}
    return rec.box?rec:null;
  }
  // Cheap broad phase (uses last frame's matrix), then an exact refresh.
  function solidRecordNear(object,position,reach){
    const rec=solidRecord(object);
    if(!rec)return null;
    // Refresh the collider's world transform before broad-phase rejection.
    // Otherwise a parented/moving collider can be tested against its previous
    // frame's centre and incorrectly culled before its current transform is read.
    if(rec.worldFrame!==solidFrame){
      object.updateWorldMatrix(true,false);
      rec.worldFrame=solidFrame;
    }
    // The spatial index stores a world-space AABB formed from all eight
    // transformed local-bound corners. Point-to-AABB distance is conservative
    // even when parent transforms introduce shear through nested rotations/scales.
    const mn=rec.worldBoundsMin,mx=rec.worldBoundsMax;
    const dx=Math.max(mn.x-position.x,0,position.x-mx.x);
    const dy=Math.max(mn.y-position.y,0,position.y-mx.y);
    const dz=Math.max(mn.z-position.z,0,position.z-mx.z);
    const lim=reach+2;
    if(dx*dx+dy*dy+dz*dz>lim*lim)return null;
    let node=object;
    while(node){if(!node.visible)return null;node=node.parent;}
    if(rec.frame!==solidFrame){
      rec.inv.copy(object.matrixWorld).invert();
      rec.nm.getNormalMatrix(object.matrixWorld);
      const m=object.matrixWorld.elements;
      rec.sx=Math.max(1e-6,Math.hypot(m[0],m[1],m[2]));rec.sy=Math.max(1e-6,Math.hypot(m[4],m[5],m[6]));rec.sz=Math.max(1e-6,Math.hypot(m[8],m[9],m[10]));
      rec.frame=solidFrame;
    }
    return rec;
  }
  function solidSpatialCellKey(x,y,z){return x+","+y+","+z;}
  function ensureSolidSpatialIndex(){
    if(solidSpatialFrame===solidFrame)return;
    solidSpatialBuckets.clear();
    solidSpatialOversized.length=0;
    const cellSize=SOLID_SPATIAL_CELL_SIZE;
    for(let i=0;i<solidColliders.length;i++){
      const object=solidColliders[i],rec=solidRecord(object);
      if(!rec)continue;
      if(rec.worldFrame!==solidFrame){
        object.updateWorldMatrix(true,false);
        rec.worldFrame=solidFrame;
      }
      // Transform the local collider bounds into a conservative world AABB.
      // Unlike max-column-length sphere scaling, this remains safe under
      // nested rotations combined with non-uniform parent scales.
      const e=object.matrixWorld,box=rec.box,mn=rec.worldBoundsMin,mx=rec.worldBoundsMax,corner=rec.worldCorner;
      mn.set(Infinity,Infinity,Infinity);
      mx.set(-Infinity,-Infinity,-Infinity);
      for(let c=0;c<8;c++){
        corner.set(c&1?box.max.x:box.min.x,c&2?box.max.y:box.min.y,c&4?box.max.z:box.min.z).applyMatrix4(e);
        mn.min(corner);mx.max(corner);
      }
      const minX=Math.floor(mn.x/cellSize),maxX=Math.floor(mx.x/cellSize);
      const minY=Math.floor(mn.y/cellSize),maxY=Math.floor(mx.y/cellSize);
      const minZ=Math.floor(mn.z/cellSize),maxZ=Math.floor(mx.z/cellSize);
      const cellCount=(maxX-minX+1)*(maxY-minY+1)*(maxZ-minZ+1);
      if(!Number.isFinite(cellCount)||cellCount>SOLID_SPATIAL_MAX_CELLS_PER_COLLIDER){
        solidSpatialOversized.push(object);
        continue;
      }
      for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)for(let z=minZ;z<=maxZ;z++){
        const key=solidSpatialCellKey(x,y,z);
        let bucket=solidSpatialBuckets.get(key);
        if(!bucket){bucket=[];solidSpatialBuckets.set(key,bucket);}
        bucket.push(object);
      }
    }
    solidSpatialFrame=solidFrame;
    solidCollisionStats.indexBuilds++;
    solidCollisionStats.indexedColliders=solidColliders.length;
    solidCollisionStats.occupiedCells=solidSpatialBuckets.size;
    solidCollisionStats.oversizedColliders=solidSpatialOversized.length;
  }
  function nearbySolidColliders(position,reach){
    ensureSolidSpatialIndex();
    const size=SOLID_SPATIAL_CELL_SIZE;
    const minX=Math.floor((position.x-reach)/size),maxX=Math.floor((position.x+reach)/size);
    const minY=Math.floor((position.y-reach)/size),maxY=Math.floor((position.y+reach)/size);
    const minZ=Math.floor((position.z-reach)/size),maxZ=Math.floor((position.z+reach)/size);
    const found=solidSpatialCandidates;
    found.length=0;
    solidSpatialSeen.clear();
    for(let i=0;i<solidSpatialOversized.length;i++){
      const object=solidSpatialOversized[i];
      if(!solidSpatialSeen.has(object)){solidSpatialSeen.add(object);found.push(object);}
    }
    for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)for(let z=minZ;z<=maxZ;z++){
      const bucket=solidSpatialBuckets.get(solidSpatialCellKey(x,y,z));
      if(!bucket)continue;
      for(let i=0;i<bucket.length;i++){
        const object=bucket[i];
        if(!solidSpatialSeen.has(object)){solidSpatialSeen.add(object);found.push(object);}
      }
    }
    solidCollisionStats.candidateReferences+=found.length;
    return found;
  }
  function slabClip(o,d,mn,mx,range){
    if(Math.abs(d)<1e-9)return o>=mn&&o<=mx;
    let ta=(mn-o)/d,tb=(mx-o)/d;
    if(ta>tb){const t=ta;ta=tb;tb=t;}
    if(ta>range[0])range[0]=ta;
    if(tb<range[1])range[1]=tb;
    return range[0]<=range[1];
  }
  // Returns null when the capsule is clear, otherwise the world-space normal
  // of the face being pressed into (pointing out of the solid).
  function solidHitAt(position,up,moveDir,skinOverride,profile){
    profile=profile||{};
    const radius=Math.max(0.05,Number(profile.radius)||PLAYER_CAPSULE.radius);
    const height=Math.max(radius*2,Number(profile.height)||PLAYER_CAPSULE.height);
    const s=solidScratch(),skin=skinOverride===undefined?(profile.skin===undefined?radius+PLAYER_CAPSULE.groundSkin:Math.max(0,Number(profile.skin)||0)):skinOverride,reach=height+Math.max(0,skin);
    s.start.copy(position).addScaledVector(up,radius);s.end.copy(position).addScaledVector(up,Math.max(radius,height-radius));
    const excluded=Array.isArray(profile.exclude)?profile.exclude:(profile.exclude?[profile.exclude]:[]);
    const isExcluded=object=>{for(const root of excluded){if(!root)continue;let node=object;while(node){if(node===root)return true;node=node.parent;}}return false;};
    let bestNormal=null,bestDepth=Infinity,bestAgainst=-Infinity;solidCollisionStats.queries++;
    const candidates=nearbySolidColliders(position,reach+2);
    for(let i=0;i<candidates.length;i++){
      if(isExcluded(candidates[i]))continue;
      const rec=solidRecordNear(candidates[i],position,reach);if(!rec)continue;
      solidCollisionStats.broadPhaseSurvivors++;solidCollisionStats.narrowPhaseTests++;
      const A=s.a.copy(s.start).applyMatrix4(rec.inv),B=s.b.copy(s.end).applyMatrix4(rec.inv);
      const ex=skin/rec.sx,ey=skin/rec.sy,ez=skin/rec.sz;
      const mnx=rec.box.min.x-ex,mny=rec.box.min.y-ey,mnz=rec.box.min.z-ez,mxx=rec.box.max.x+ex,mxy=rec.box.max.y+ey,mxz=rec.box.max.z+ez;
      s.range[0]=0;s.range[1]=1;
      if(!slabClip(A.x,B.x-A.x,mnx,mxx,s.range)||!slabClip(A.y,B.y-A.y,mny,mxy,s.range)||!slabClip(A.z,B.z-A.z,mnz,mxz,s.range))continue;
      const cx=(mnx+mxx)*0.5,cy=(mny+mxy)*0.5,cz=(mnz+mxz)*0.5,abx=B.x-A.x,aby=B.y-A.y,abz=B.z-A.z,len2=abx*abx+aby*aby+abz*abz;
      let t=len2>1e-12?((cx-A.x)*abx+(cy-A.y)*aby+(cz-A.z)*abz)/len2:0;t=Math.max(0,Math.min(1,t));
      const qx=A.x+abx*t,qy=A.y+aby*t,qz=A.z+abz*t;
      const faces=[[mxx-qx,1,0,0],[qx-mnx,-1,0,0],[mxy-qy,0,1,0],[qy-mny,0,-1,0],[mxz-qz,0,0,1],[qz-mxz,0,0,-1]];
      let face=faces[0];for(let k=1;k<6;k++)if(Math.abs(faces[k][0])<Math.abs(face[0]))face=faces[k];
      const depth=Math.abs(face[0]),normal=s.m.set(face[1],face[2],face[3]).applyNormalMatrix(rec.nm).normalize(),against=moveDir&&moveDir.isVector3?-moveDir.dot(normal):0;
      if(depth<bestDepth-1e-5||(Math.abs(depth-bestDepth)<=1e-5&&against>bestAgainst)){if(!bestNormal)bestNormal=new THREE.Vector3();bestNormal.copy(normal);bestDepth=depth;bestAgainst=against;}
    }
    return bestNormal;
  }
  function solidOverlapAt(position,up){return !!solidHitAt(position,up,null);}

  function resolveSolidMovement(fromPosition,toPosition,up,profile){
    profile=profile||{};const accepted=fromPosition.clone(),target=toPosition.clone(),distance=target.distanceTo(accepted);
    solidCollisionStats.movementCalls++;solidCollisionStats.requestedDistance+=distance;if(distance<1e-6)return target;
    if(!profile.strictOverlap&&solidHitAt(accepted,up,null,-0.25,profile)){solidCollisionStats.overlapEscapeStarts++;solidCollisionStats.acceptedDistance+=distance;return target;}
    const maxStep=Math.max(0.08,Number(profile.maxSubstepDistance)||PLAYER_CAPSULE.maxSubstepDistance*0.75),blocking=(normal,vec)=>normal&&vec.dot(normal)<-0.005*vec.length();
    for(let pass=0;pass<3;pass++){
      const remaining=target.clone().sub(accepted),length=remaining.length();if(length<1e-5)break;
      const steps=Math.max(1,Math.min(512,Math.ceil(length/maxStep)));solidCollisionStats.sweepPasses++;solidCollisionStats.sweepSteps+=steps;solidCollisionStats.maxSweepSteps=Math.max(solidCollisionStats.maxSweepSteps,steps);
      const step=remaining.clone().divideScalar(steps);let collided=false;
      for(let i=0;i<steps;i++){
        const candidate=accepted.clone().add(step),normal=solidHitAt(candidate,up,step,undefined,profile);
        if(!blocking(normal,step)){accepted.copy(candidate);continue;}
        solidCollisionStats.blockedContacts++;let low=0,high=1,contactNormal=normal.clone();
        for(let refine=0;refine<12;refine++){const mid=(low+high)*0.5,probe=accepted.clone().addScaledVector(step,mid),hit=solidHitAt(probe,up,step,undefined,profile);if(blocking(hit,step)){high=mid;contactNormal.copy(hit);}else low=mid;}
        accepted.addScaledVector(step,Math.max(0,low-0.002));const residual=target.clone().sub(accepted),into=residual.dot(contactNormal);
        if(into<0){residual.addScaledVector(contactNormal,-into);solidCollisionStats.slideProjections++;}
        target.copy(accepted).add(residual);collided=true;break;
      }
      if(!collided)break;
    }
    solidCollisionStats.acceptedDistance+=fromPosition.distanceTo(accepted);return accepted;
  }
  // Capture a support object's world transform once an actor becomes grounded.
  // The returned frame is deliberately plain data plus a Matrix4 so external
  // controllers can retain it between simulation ticks.
  function captureSupportFrame(supportObject){
    if(!THREE||!supportObject||!supportObject.isObject3D)throw new TypeError("captureSupportFrame requires a Three.js support Object3D.");
    supportObject.updateWorldMatrix(true,false);
    return {object:supportObject,worldMatrix:supportObject.matrixWorld.clone(),valid:true};
  }
  // Apply the support's world-space transform delta to any actor Object3D.
  // Actor local transforms are reconstructed relative to their current parent,
  // so this also works for actors nested in vehicles or scene groups.
  function carryActorWithSupport(actorObject,frame,orientation={}){
    if(!THREE||!actorObject||!actorObject.isObject3D||!frame||!frame.object||!frame.worldMatrix||!frame.worldMatrix.isMatrix4)
      throw new TypeError("carryActorWithSupport requires an actor Object3D and a captured support frame.");
    const support=frame.object;
    if(!support.parent||support.visible===false){frame.valid=false;return {carried:false,reason:"support-unavailable"};}
    support.updateWorldMatrix(true,false);
    actorObject.updateWorldMatrix(true,false);
    const previousMatrix=frame.worldMatrix.clone(),currentMatrix=support.matrixWorld.clone();
    const deltaMatrix=currentMatrix.clone().multiply(previousMatrix.clone().invert());
    const actorWorld=deltaMatrix.multiply(actorObject.matrixWorld.clone());
    if(actorObject.parent){
      actorObject.parent.updateWorldMatrix(true,false);
      actorWorld.premultiply(actorObject.parent.matrixWorld.clone().invert());
    }
    actorWorld.decompose(actorObject.position,actorObject.quaternion,actorObject.scale);
    actorObject.updateMatrix();actorObject.updateWorldMatrix(false,true);
    const previousQ=new THREE.Quaternion(),currentQ=new THREE.Quaternion(),tmpScale=new THREE.Vector3(),tmpPosition=new THREE.Vector3();
    previousMatrix.decompose(tmpPosition,previousQ,tmpScale);
    currentMatrix.decompose(tmpPosition,currentQ,tmpScale);
    const rotationDelta=currentQ.multiply(previousQ.invert());
    const up=orientation.up&&orientation.up.isVector3?orientation.up.clone().applyQuaternion(rotationDelta).normalize():null;
    const forward=orientation.forward&&orientation.forward.isVector3?orientation.forward.clone().applyQuaternion(rotationDelta).normalize():null;
    frame.worldMatrix.copy(currentMatrix);frame.valid=true;
    return {carried:true,position:actorObject.getWorldPosition(new THREE.Vector3()).toArray(),
      quaternion:actorObject.getWorldQuaternion(new THREE.Quaternion()).toArray(),
      up:up?up.toArray():null,forward:forward?forward.toArray():null,rotationDelta:rotationDelta.toArray()};
  }
  function refreshSupportFrame(frame){
    if(!frame||!frame.object||!frame.worldMatrix||!frame.worldMatrix.isMatrix4)return false;
    if(!frame.object.parent||frame.object.visible===false){frame.valid=false;return false;}
    frame.object.updateWorldMatrix(true,false);frame.worldMatrix.copy(frame.object.matrixWorld);frame.valid=true;return true;
  }

  // Shared world-space movement entry point for built-in and external actors.
  // Profiles describe bottom-anchored capsules; own collider hierarchies can
  // be excluded while solid sweeps, gravity and spherical boundaries stay common.
  function resolvePhysicalActorStep(options={}){
    if(!THREE)throw new Error("Three.js physics services are not ready.");
    const from=worldVector(options.from),to=worldVector(options.to);
    if(!from||!to||![...from,...to].every(Number.isFinite))throw new TypeError("Actor movement requires finite world-space from/to positions.");
    const fromPosition=new THREE.Vector3(...from),desired=new THREE.Vector3(...to),gravity=queryGravityField(fromPosition);
    let up=worldVector(options.up);if(!up&&gravity&&gravity.up)up=gravity.up.toArray();if(!up)up=[0,1,0];
    const upVector=new THREE.Vector3(...up);if(upVector.lengthSq()<1e-8)upVector.set(0,1,0);else upVector.normalize();
    const profile={radius:Math.max(0.05,Number(options.radius)||PLAYER_CAPSULE.radius),height:Math.max(0.1,Number(options.height)||PLAYER_CAPSULE.height),
      maxSubstepDistance:Math.max(0.05,Number(options.maxSubstepDistance)||PLAYER_CAPSULE.maxSubstepDistance*0.75),skin:options.skin,exclude:options.exclude||null,strictOverlap:options.strictOverlap===true};
    let position=resolveSolidMovement(fromPosition,desired,upVector,profile);const beforeBoundary=position.clone();if(options.boundaries!==false)position=resolveWorldBoundaries(fromPosition,position);
    let support=null;if(options.support===true){try{support=sampleFootSupport(position,upVector,{maxRise:Number.isFinite(options.maxRise)?Math.max(0,options.maxRise):0.65,maxDrop:Number.isFinite(options.maxDrop)?Math.max(0,options.maxDrop):1.5});}catch(_){support=null;}if(support)position.copy(support.position);}
    const g=queryGravityField(position);
    return {position:position.toArray(),requested:desired.toArray(),resolved:position.toArray(),blocked:position.distanceTo(desired)>0.025,boundaryAdjusted:options.boundaries!==false&&position.distanceTo(beforeBoundary)>0.025,
      gravity:g?{fieldId:g.id,magnitudeMS2:g.magnitude,up:g.up.toArray()}:null,
      support:support?{grounded:!!support.grounded,supportId:support.supportId||null,normal:(support.terrainNormal||support.up).toArray(),slopeDegrees:Number(support.slopeDegrees)||0}:null,
      profile:{radiusM:profile.radius,heightM:profile.height}};
  }

  const ambientFauna = [];
  let faunaOffspringSequence = 0;
  let faunaPhysicsProbeTime = 0;
  let faunaPhysicsProbeCount = 0;
  const saloonDancers = [];
  // Shared Haven surface basis used by the wildlife animation loop.
  let havenEast = null, havenNorth = null, havenUp = null;
  let onFoot = false;
  let stationInteriorMode = false;
  let lastStopDinerRef = null;
  let stationWalkRoot = null;
  let solarHabitatOrbit = null;
  let solarHabitatStation = null;
  let solarHabitatRing = null;
  let havenOrbitRoot = null, lastStopOrbitRoot = null;
  let havenOrbitLine = null, lastStopOrbitLine = null;
  let centralStar = null, havenSunLight = null;
  let solarCommonsLandingMarker = null;
  let playerGrounded = true;
  // Previous transform of the registered surface currently supporting the player.
  let playerSupportFrame = null;
  let playerVerticalSpeed = 0;
  let playerAirHeight = 0;
  let playerHeading = null;
  let playerFlightForward = null;
  let playerUp = null;
  let playerRight = null;
  let playerMove = null;
  let playerCameraTarget = null;
  let cameraRaycaster = null;
  let cameraYaw = 0;
  let cameraPitch = 0.32;
  let cameraMode = "third";

  // Camera observation boundary. Camera behavior and mutable state remain in
  // their existing owners; consumers receive only a primitive snapshot.
  const CameraService = Object.freeze({
    get mode() { return cameraMode; },
    snapshot() {
      return {
        mode: cameraMode,
        yaw: cameraYaw,
        pitch: cameraPitch,
        flightYaw: flightCameraYaw,
        flightPitch: flightCameraPitch
      };
    }
  });  let lookInputX = 0, lookInputY = 0;
  let touchFlightYaw = 0, touchFlightPitch = 0;
  let touchFlightThrust = 0, touchFlightStrafe = 0;
  // Third-person flight camera orbit is independent of the astronaut's nose.
  let flightCameraYaw = 0, flightCameraPitch = 0.18;
  // Camera observation boundary. Camera behavior and mutable state remain in
  // their existing owners; consumers receive only a primitive snapshot.
  const CameraService = Object.freeze({
    get mode() { return cameraMode; },
    snapshot() {
      return {
        mode: cameraMode,
        yaw: cameraYaw,
        pitch: cameraPitch,
        flightYaw: flightCameraYaw,
        flightPitch: flightCameraPitch
      };
    }
  });
  let jetpackAltitude = 0;
  let cameraButton = null;
  let lookPad = null;
  let landingState = "idle";
  let shipParked = false;
  let parkedShipPosition = null;
  let parkedShipQuaternion = null;
  let brakeButton = null;
  let parkButton = null;
  let landingNormal = null;
  let landingQuaternion = null;
  let landingDestination = null;

  let destroyed = false;
  let animationFrame = 0;
  let lastTime = 0;

  const velocity = { x: 0, y: 0, z: 0 };
  const keys = Object.create(null);
  const cleanup = [];

