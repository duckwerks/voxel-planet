// Character model loading, normalization, and rig discovery.
// The playerAvatar remains the stable physical root; this service owns only imported visuals.
const CharacterModelService = (() => {
  let georgeLoadPromise = null;
  let georgeLoadCandidate = null;
  let trashCanLoadPromise = null;
  const GEORGE_MODEL_URLS = [
    "https://cdn.jsdelivr.net/gh/duckwerks/voxel-planet@main/assets/George-2077.glb",
    "https://raw.githubusercontent.com/duckwerks/voxel-planet/main/assets/George-2077.glb"
  ];

  async function loadGeorgeExplorerInternal() {
    if (!THREE || !playerAvatar || georgeExplorer) return;
    let loader;
    try {
      loader = await getGLTFLoader();
    } catch (err) {
      console.warn("[Kepler Reach] GLTFLoader unavailable; keeping procedural avatar", err);
      return;
    }
    let gltf = null;
    let lastErr = null;
    for (const url of GEORGE_MODEL_URLS) {
      try {
        gltf = await new Promise((resolve, reject) => {
          loader.load(url, resolve, undefined, reject);
        });
        console.info("[Kepler Reach] Loaded George from", url);
        break;
      } catch (err) {
        lastErr = err;
        console.warn("[Kepler Reach] George URL failed", url, err);
      }
    }
    if (!gltf || !gltf.scene) {
      console.warn("[Kepler Reach] George-2077.glb could not be loaded; procedural suit stays", lastErr);
      setStatus("GEORGE MODEL UNAVAILABLE // PROCEDURAL SUIT");
      return;
    }

    if (destroyed || !playerAvatar) {
      disposeModularModelObject(gltf.scene);
      return null;
    }
    const root = gltf.scene;
    georgeLoadCandidate = root;
    root.name = "KR_GEORGE_ROOT";
    root.traverse(o => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.frustumCulled = true;
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m) { m.side = THREE.FrontSide; m.depthWrite = true; }
          }
        }
      }
    });

    // Normalize: feet on y=0, height → explorerHeight in WORLD units.
    // playerAvatar already has a scale factor — compensate so George is not tiny.
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    root.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(root);
    let size = box.getSize(new THREE.Vector3());
    if (!isFinite(size.y) || size.y < 0.01) size.y = 1;
    // NPCs read larger than 2m suit units — bias George up so he matches the scene
    const targetH = WORLD_SCALE.explorerHeight * 1.35; // ~2.7m world height
    const parentScale = (playerAvatar.scale && playerAvatar.scale.x) ? playerAvatar.scale.x : 1;
    // Desired world height = targetH → local scale must divide out parent scale
    const s = (targetH / size.y) / parentScale;
    root.scale.setScalar(s);
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    const minY = box.min.y;
    // Box is in world space while root is under scaled parent; convert deltas to local
    root.position.x -= center.x / parentScale;
    root.position.z -= center.z / parentScale;
    root.position.y -= minY / parentScale;
    // Many character exports face +Z; game forward is -Z
    root.rotation.y = Math.PI;
    root.userData.baseY = root.position.y;
    root.userData.baseScale = s;
    console.info("[Kepler Reach] George scale", { sizeY: size.y, parentScale, localScale: s, targetH });

    // Re-parent gun + jetpack flames on top of George if present
    playerAvatar.add(root);
    root.visible=activeExplorerCharacter==="george";

    // Keep the original procedural spaceman available as a selectable avatar.
    CharacterVisualAttachmentService.hideProceduralSuitMeshes(activeExplorerCharacter!=="original");

    // Mixer for embedded clips
    let mixer = null;
    const clips = gltf.animations || [];
    let idleAction = null, walkAction = null;
    if (false && clips.length && THREE.AnimationMixer) {
      mixer = new THREE.AnimationMixer(root);
      const byName = {};
      for (const c of clips) byName[String(c.name || "").toLowerCase()] = c;
      const idleClip = byName.idle || byName["idle"] || byName.tpose || clips[0];
      const walkClip = byName.walk || byName.walking || byName.run || null;
      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.play();
      }
      if (walkClip) {
        walkAction = mixer.clipAction(walkClip);
        walkAction.play();
        walkAction.setEffectiveWeight(0);
      }
    }

    // Collect bones for a lightweight procedural walk if clips are missing
    const bones = { hips: null, spine: null, leftUpLeg: null, rightUpLeg: null, leftLeg: null, rightLeg: null, leftArm: null, rightArm: null, leftShoulder: null, rightShoulder: null };
    root.traverse(o => {
      if (!o.isBone && o.type !== "Bone") return;
      const n = String(o.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const assign = (key, pred) => { if (!bones[key] && pred(n)) bones[key] = o; };
      const L = n => n.startsWith("l") || n.includes("left");
      const R = n => n.startsWith("r") || n.includes("right");
      assign("hips", n => n.includes("hip") || n.includes("pelvis") || n === "root" || n.includes("hips"));
      assign("spine", n => n.includes("spine") || n.includes("torso") || n.includes("chest"));
      assign("leftUpLeg", n => L(n) && (n.includes("upleg") || n.includes("upperleg") || n.includes("thigh") || n.includes("legtwist")));
      assign("rightUpLeg", n => R(n) && (n.includes("upleg") || n.includes("upperleg") || n.includes("thigh") || n.includes("legtwist")));
      assign("leftLeg", n => L(n) && (n.includes("leg") || n.includes("calf") || n.includes("shin") || n.includes("lowerleg")) && !n.includes("up") && !n.includes("thigh"));
      assign("rightLeg", n => R(n) && (n.includes("leg") || n.includes("calf") || n.includes("shin") || n.includes("lowerleg")) && !n.includes("up") && !n.includes("thigh"));
      assign("leftShoulder", n => L(n) && n.includes("shoulder"));
      assign("rightShoulder", n => R(n) && n.includes("shoulder"));
      assign("leftArm", n => L(n) && (n.includes("upperarm") || n.includes("arm")) && !n.includes("fore") && !n.includes("hand"));
      assign("rightArm", n => R(n) && (n.includes("upperarm") || n.includes("arm")) && !n.includes("fore") && !n.includes("hand"));
    });
    // Some GLB exporters use opaque bone names. Infer missing upper-arm pivots
    // from bone positions relative to the character's actual bounds.
    if(!bones.leftArm||!bones.rightArm){
      root.updateWorldMatrix(true,true);
      const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),candidates=[];
      root.traverse(o=>{
        if(!o.isBone&&o.type!=="Bone")return;
        const world=o.getWorldPosition(new THREE.Vector3()),local=root.worldToLocal(world.clone());
        const normalizedY=size.y>1e-5?(world.y-bounds.min.y)/size.y:0;
        if(normalizedY>0.48&&normalizedY<0.9&&Math.abs(local.x)>size.x*0.12)
          candidates.push({bone:o,x:local.x,score:Math.abs(normalizedY-0.70)+Math.abs(Math.abs(local.x)/Math.max(size.x,1e-5)-0.27)});
      });
      for(const side of ["left","right"]){
        if(bones[side+"Arm"])continue;
        const sign=side==="left"?-1:1;
        const choice=candidates.filter(c=>Math.sign(c.x)===sign).sort((a,b)=>a.score-b.score)[0];
        if(choice)bones[side+"Arm"]=choice.bone;
      }
    }
    // Store rest rotations, then calculate a real "arms-down" correction
    // from the actual skeleton geometry. Do not assume the model uses a
    // particular local bone axis or left/right rotation sign.
    const boneRest = {};
    for (const [k, b] of Object.entries(bones)) {
      if (b) boneRest[k] = { x: b.rotation.x, y: b.rotation.y, z: b.rotation.z };
    }
    const armDownPose={};
    root.updateWorldMatrix(true,true);
    for(const key of ["leftArm","rightArm"]){
      const arm=bones[key],rest=boneRest[key];
      if(!arm||!rest)continue;
      let endpoint=null,bestDistance=-1;
      const shoulder=arm.getWorldPosition(new THREE.Vector3());
      const findDescendants=(node)=>{
        for(const child of node.children||[]){
          if(child.isBone||child.type==="Bone"){
            const p=child.getWorldPosition(new THREE.Vector3()),d=p.distanceTo(shoulder);
            if(d>bestDistance){bestDistance=d;endpoint=child;}
          }
          findDescendants(child);
        }
      };
      findDescendants(arm);
      if(!endpoint)continue;
      const endBefore=endpoint.getWorldPosition(new THREE.Vector3());
      const restY=endBefore.y;
      let best=null,bestY=Infinity;
      const axes=["x","y","z"],angles=[-1.65,-1.35,-1.05,-0.75,0.75,1.05,1.35,1.65];
      for(const axis of axes){
        for(const angle of angles){
          arm.rotation.set(rest.x,rest.y,rest.z);
          arm.rotation[axis]+=angle;
          root.updateWorldMatrix(true,true);
          const y=endpoint.getWorldPosition(new THREE.Vector3()).y;
          if(y<bestY){bestY=y;best={axis,angle};}
        }
      }
      arm.rotation.set(rest.x,rest.y,rest.z);
      root.updateWorldMatrix(true,true);
      // Accept a correction only when it materially lowers the arm endpoint.
      if(best&&bestY<restY-bestDistance*0.18)armDownPose[key]=best;
    }
    // Imported clips repeatedly reset the shoulder transforms and were the
    // reason the previous overlay could not reliably hold George's arms down.
    // Use the game's deterministic procedural gait for George instead.
    mixer=null;idleAction=null;walkAction=null;

    georgeExplorer = {
      root,
      mixer,
      clips,
      idleAction,
      walkAction,
      bones,
      boneRest,
      armDownPose,
      ready: true
    };
    playerAvatar.userData.george = georgeExplorer;
    georgeLoadCandidate = null;
    const boneCount = Object.values(bones).filter(Boolean).length;
    setStatus("GEORGE-2077 ONLINE // SCALE OK" + (boneCount ? (" // " + boneCount + " BONES") : " // PROCEDURAL WALK"));
  }

  function loadGeorgeExplorer() {
    if (georgeExplorer && georgeExplorer.ready) return Promise.resolve(georgeExplorer);
    if (!THREE || !playerAvatar || destroyed) return Promise.resolve(null);
    if (georgeLoadPromise) return georgeLoadPromise;
    georgeLoadPromise = loadGeorgeExplorerInternal()
      .then(() => georgeExplorer && georgeExplorer.ready ? georgeExplorer : null)
      .catch(error => {
        if (georgeLoadCandidate) disposeModularModelObject(georgeLoadCandidate);
        georgeLoadCandidate = null;
        console.warn("[Kepler Reach] George model load failed; keeping current explorer", error);
        return null;
      })
      .finally(() => { georgeLoadPromise = null; });
    return georgeLoadPromise;
  }

  async function loadTrashCanExplorer(){
    if(!THREE||!playerAvatar)return null;
    if(trashCanExplorer&&trashCanExplorer.ready)return trashCanExplorer;
    if(trashCanLoadPromise)return trashCanLoadPromise;
    let candidateModel = null;
    trashCanLoadPromise=(async()=>{
      let loader;
      try{loader=await getGLTFLoader();}
      catch(err){console.warn("[Kepler Reach] GLTFLoader unavailable for Trash-Can Robot",err);return null;}
      const urls=[
        "https://cdn.jsdelivr.net/gh/duckwerks/voxel-planet@main/assets/Robot_Trash-Can.glb",
        "https://raw.githubusercontent.com/duckwerks/voxel-planet/main/assets/Robot_Trash-Can.glb"
      ];
      let gltf=null,lastErr=null;
      for(const url of urls){
        try{gltf=await new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject));console.info("[Kepler Reach] Loaded Trash-Can Robot from",url);break;}
        catch(err){lastErr=err;console.warn("[Kepler Reach] Trash-Can Robot URL failed",url,err);}
      }
      if(!gltf||!gltf.scene){console.warn("[Kepler Reach] Trash-Can Robot GLB unavailable; keeping current explorer",lastErr);setStatus("TRASH-CAN ROBOT UNAVAILABLE // CURRENT EXPLORER KEPT");return null;}
      if (destroyed || !playerAvatar) {
        disposeModularModelObject(gltf.scene);
        return null;
      }
      const model=gltf.scene;
      candidateModel = model;
      model.name="KR_TRASH_CAN_ROBOT_ROOT";
      model.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=false;o.receiveShadow=false;o.frustumCulled=true;
        if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];for(const material of mats)if(material){material.side=THREE.FrontSide;material.depthWrite=true;}}
      });
      // Normalize to the same world-space height as George.
      model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.set(1,1,1);model.updateMatrixWorld(true);
      let bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
      if(!isFinite(size.y)||size.y<0.01)throw new Error("Trash-Can Robot has invalid model bounds");
      const targetHeight=WORLD_SCALE.explorerHeight*1.35;
      const parentScale=playerAvatar.scale&&playerAvatar.scale.x?playerAvatar.scale.x:1;
      const modelScale=(targetHeight/size.y)/parentScale;
      model.scale.setScalar(modelScale);model.updateMatrixWorld(true);
      bounds=new THREE.Box3().setFromObject(model);
      const center=bounds.getCenter(new THREE.Vector3());
      model.position.x-=center.x/parentScale;model.position.z-=center.z/parentScale;model.position.y-=bounds.min.y/parentScale;
      // Match the explorer's -Z forward convention used by the existing George model.
      model.rotation.y=Math.PI;
      model.userData.baseY=model.position.y;
      model.userData.baseRotationY=model.rotation.y;
      model.userData.baseScale=modelScale;
      model.userData.krAssetAttribution={title:"Bender by Futurama",creator:"FySyde",license:"CC-BY-4.0",source:"https://sketchfab.com/3d-models/bender-by-futurama-b61897e3b7ae4a1babedd87936e36883"};
      playerAvatar.add(model);
      model.visible=activeExplorerCharacter==="trash-can";
      trashCanExplorer={root:model,mixer:null,clips:gltf.animations||[],ready:true,baseY:model.position.y,baseRotationY:model.rotation.y,componentGroups:[]};
      candidateModel = null;
      // Retain the GLB's independent rigid groups for later joint-level animation.
      model.traverse(o=>{if(o.isGroup&&/^(Point|Point\.001|Point\.002|Cylinder|Cylinder\.001|Cylinder\.002|Cylinder\.003|Cylinder\.004|Cube)$/.test(o.name||""))trashCanExplorer.componentGroups.push(o);});
      model.visible=activeExplorerCharacter==="trash-can";
      CharacterVisualAttachmentService.hideProceduralSuitMeshes(activeExplorerCharacter!=="original");
      refreshExplorerSelectorUI();
      setStatus("TRASH-CAN ROBOT ONLINE // SHARED EXPLORER CONTROLS");
      return trashCanExplorer;
    })().catch(err=>{if(candidateModel)disposeModularModelObject(candidateModel);console.error("[Kepler Reach] Trash-Can Robot load failed",err);setStatus("TRASH-CAN ROBOT LOAD ERROR // CURRENT EXPLORER KEPT",true);return null;}).finally(()=>{trashCanLoadPromise=null;});
    return trashCanLoadPromise;
  }






  function findRightHandBone(model) {
    if (!model || typeof model.traverse !== "function") return null;
    let hand = null;
    model.traverse(object => {
      if (hand || (!object.isBone && object.type !== "Bone")) return;
      const name = String(object.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (name.includes("righthand") || name.includes("handright") || name === "handr" || name === "rhand") hand = object;
    });
    return hand;
  }
  return Object.freeze({ loadGeorgeExplorer, loadTrashCanExplorer, findRightHandBone });
})();
