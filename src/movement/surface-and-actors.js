  // ============================================================
  // HAVEN SURFACE MOVEMENT
  // Ground height is sampled from the same deterministic terrain
  // profile used to build the visible planet mesh.
  // ============================================================

  function sampleSurface(worldPosition) {
    const surfaceRoot=activeSurfaceBody==="moon"&&moonWorld?moonWorld:planetWorld;
    const surfaceRadius=activeSurfaceBody==="moon"?CONFIG.moonRadius:CONFIG.planetRadius;
    const profile=activeSurfaceBody==="moon"?moonTerrainProfile:terrainProfile;
    const local = surfaceRoot.worldToLocal(worldPosition.clone());
    const radial = local.clone().normalize();
    const terrain = profile(radial.x, radial.y, radial.z);
    // Estimate the terrain gradient along two tangent directions so the
    // explorer follows the actual slope rather than the planet radius.
    let east = new THREE.Vector3(0, 1, 0).cross(radial);
    if (east.lengthSq() < 1e-7) east.set(1, 0, 0);
    east.normalize();
    const north = radial.clone().cross(east).normalize();
    const sampleAngle = activeSurfaceBody==="moon" ? (1.0/CONFIG.moonRadius) : 0.006;
    const sampleAt = direction => {
      const n = radial.clone().addScaledVector(direction, sampleAngle).normalize();
      return profile(n.x, n.y, n.z).elevation;
    };
    const metresPerStep = surfaceRadius * sampleAngle * 2;
    const gradientEast = (sampleAt(east) - sampleAt(east.clone().negate())) / metresPerStep;
    const gradientNorth = (sampleAt(north) - sampleAt(north.clone().negate())) / metresPerStep;
    const normalLocal = radial.clone().addScaledVector(east, -gradientEast)
      .addScaledVector(north, -gradientNorth).normalize();
    // Place the capsule foot point just above the sampled terrain. The
    // character body remains aligned to radial gravity, not this terrain slope.
    const surfaceLocal = radial.clone().multiplyScalar(
      surfaceRadius + terrain.elevation + AVATAR_SOLE_CLEARANCE
    );
    const surfaceWorld = surfaceRoot.localToWorld(surfaceLocal);
    const worldRotation = surfaceRoot.getWorldQuaternion(new THREE.Quaternion());
    const terrainNormalWorld = normalLocal.applyQuaternion(worldRotation).normalize();
    const radialUpWorld = radial.clone().applyQuaternion(worldRotation).normalize();
    const slope = Math.acos(THREE.MathUtils.clamp(terrainNormalWorld.dot(radialUpWorld), -1, 1));
    // Publish a location-scoped sample of the continuous terrain profile.
    // The support position includes sole clearance; surfacePosition does not.
    const terrainSurfaceWorld = surfaceWorld.clone().addScaledVector(radialUpWorld, -AVATAR_SOLE_CLEARANCE);
    const terrainSample = {
      schema: "kepler-terrain-sample/1",
      body: activeSurfaceBody === "moon" ? "moon" : "haven",
      coordinateSpace: "world",
      position: worldPosition.toArray(),
      surfacePosition: terrainSurfaceWorld.toArray(),
      direction: radialUpWorld.toArray(),
      elevation: Number(terrain.elevation) || 0,
      land: !!terrain.land,
      landform: String(terrain.landform || "plain"),
      normal: terrainNormalWorld.toArray(),
      radialUp: radialUpWorld.toArray(),
      slopeDegrees: THREE.MathUtils.radToDeg(slope)
    };
    // Planetary gravity always points toward the planet centre. Terrain normal
    // is deliberately separate and must never tip the whole character/camera.
    const gravityWorld = radialUpWorld.clone().negate();
    return {
      position: surfaceWorld,
      up: radialUpWorld,
      gravity: gravityWorld,
      terrainNormal: terrainNormalWorld,
      terrain,
      terrainSample,
      slope,
      slopeDegrees: THREE.MathUtils.radToDeg(slope),
      grounded: true
    };
  }


  function registerWalkableSurface(mesh, id) {
    if (!mesh || !mesh.isObject3D) throw new Error("A walkable support must be a Three.js Object3D.");
    mesh.userData = mesh.userData || {};
    mesh.userData.krWalkableSurface = String(id || mesh.name || ("support-" + walkableSurfaces.length));
    if (!walkableSurfaces.includes(mesh)) walkableSurfaces.push(mesh);
    // Reuse an existing collider/structure identity when this same mesh is
    // already published; a support role must not create a second world entity.
    const worldId=worldObjectIds.get(mesh)||mesh.userData.krWorldId||("support:"+mesh.userData.krWalkableSurface);
    WorldService.registerEntity(mesh,{id:worldId,kind:"support-surface",tags:["support","walkable"],persistence:"session"});
    mesh.userData.krWorldId=worldId;
    return mesh.userData.krWalkableSurface;
  }
  function sampleFootSupport(worldPosition, up, options) {
    options = options || {};
    supportSampleStats.samples++;
    const gravityUp = up && up.isVector3 ? up.clone().normalize() : new THREE.Vector3(0,1,0);
    const maxRise = options.maxRise === undefined ? 0.55 : Math.max(0, options.maxRise);
    const maxDrop = options.maxDrop === undefined ? 1.25 : Math.max(0, options.maxDrop);
    const terrain = sampleSurface(worldPosition);
    const terrainDelta = terrain.position.clone().sub(worldPosition).dot(gravityUp);
    let best = null, bestDistance = Infinity;
    const preferredSupportObject = options.preferredSupportObject || null;
    if (walkableSurfaces.length) {
      // Registered supports may be attached to rotating stations, elevators, or
      // other moving structures. Refresh their complete parent transform chain
      // before raycasting so support hits and face normals use the current frame.
      for (const supportMesh of walkableSurfaces) {
        if (supportMesh && supportMesh.parent) supportMesh.updateWorldMatrix(true, false);
      }
      const origin = worldPosition.clone().addScaledVector(gravityUp, maxRise + AVATAR_SOLE_CLEARANCE + 0.08);
      walkSurfaceRaycaster.set(origin, gravityUp.clone().negate());
      walkSurfaceRaycaster.near = 0;
      walkSurfaceRaycaster.far = maxRise + maxDrop + AVATAR_SOLE_CLEARANCE + 0.08;
      const hits = walkSurfaceRaycaster.intersectObjects(walkableSurfaces, false);
      supportSampleStats.raycasts++;
      supportSampleStats.raycastHits+=hits.length;
      for (const hit of hits) {
        if (!hit.face || !hit.object.visible || !hit.object.parent) {
          supportSampleStats.invalidHits++;
          continue;
        }
        walkSurfaceNormalMatrix.getNormalMatrix(hit.object.matrixWorld);
        const normal = hit.face.normal.clone().applyMatrix3(walkSurfaceNormalMatrix).normalize();
        const alignment = normal.dot(gravityUp);
        if (alignment < Math.cos(THREE.MathUtils.degToRad(WALK_SURFACE_MAX_SLOPE_DEGREES))) {
          supportSampleStats.slopeRejected++;
          continue;
        }
        const supportPosition = hit.point.clone().addScaledVector(gravityUp, AVATAR_SOLE_CLEARANCE);
        const signed = supportPosition.clone().sub(worldPosition).dot(gravityUp);
        if (signed > maxRise || signed < -maxDrop) {
          supportSampleStats.rangeRejected++;
          continue;
        }
        const distance = Math.abs(signed);
        // At a shared edge, two registered meshes can describe the same
        // physical floor within a few millimetres. Prefer the support already
        // under the explorer for near-equal samples; otherwise use the nearest
        // surface as before. This prevents support ownership flicker at seams.
        const preferredTie = preferredSupportObject && hit.object === preferredSupportObject &&
          best && Math.abs(distance - bestDistance) <= 0.015 && best.supportObject !== preferredSupportObject;
        if (distance < bestDistance - 1e-5 || preferredTie || !best) {
          bestDistance = distance;
          const slope = Math.acos(THREE.MathUtils.clamp(alignment,-1,1));
          best = {position:supportPosition,up:gravityUp.clone(),gravity:gravityUp.clone().negate(),
            terrainNormal:normal,terrain:terrain.terrain,slope,slopeDegrees:THREE.MathUtils.radToDeg(slope),
            grounded:true,supportId:hit.object.userData.krWalkableSurface,supportObject:hit.object,
            supportLocalPoint:hit.object.worldToLocal(hit.point.clone()),
            supportWorldMatrix:hit.object.matrixWorld.clone()};
        }
      }
    }
    if (best) {
      supportSampleStats.structuralSelections++;
      return best;
    }
    if (terrainDelta <= maxRise && terrainDelta >= -maxDrop) {
      supportSampleStats.terrainFallbacks++;
      terrain.supportId = "terrain:" + activeSurfaceBody;
      terrain.supportObject = null;
      return terrain;
    }
    supportSampleStats.misses++;
    return null;
  }
  function resolveFootSupportStep(fromPosition, desiredPosition, up) {
    const movement = desiredPosition.clone().sub(fromPosition), distance = movement.length();
    if (distance < 1e-6) return sampleFootSupport(fromPosition, up);
    const steps = Math.max(1, Math.ceil(distance / PLAYER_CAPSULE.maxSubstepDistance));
    let accepted = sampleFootSupport(fromPosition, up, {maxRise:0.55,maxDrop:1.25});
    if (!accepted) return null;
    for (let i=1;i<=steps;i++) {
      const candidate = fromPosition.clone().addScaledVector(movement, i/steps);
      const support = sampleFootSupport(candidate, up, {
        maxRise:0.55,maxDrop:MAX_GROUNDED_STEP_DOWN,
        preferredSupportObject:accepted.supportObject || null
      });
      if (!support) return null;
      if (support.slopeDegrees >= PLAYER_CAPSULE.verticalWallThresholdDegrees) break;
      accepted = support;
    }
    return accepted;
  }

  // Shared grounded-walking interface for every environment. Each frame supplies
  // its own support provider: registered/terrain support for planetary surfaces,
  // or a local fixed-deck frame for station and vehicle interiors. Collision and
  // the returned movement result are common; environment-specific boundaries
  // remain with the owning frame.
  function clearPlayerSupportFrame() {
    playerSupportFrame = null;
  }

  function rememberPlayerSupport(support) {
    if (!support || !support.supportObject || !support.supportLocalPoint || !support.supportWorldMatrix) {
      clearPlayerSupportFrame();
      return;
    }
    // The built-in explorer now uses the same captured-frame representation
    // exposed to external characters, creatures, vehicles and LLM controllers.
    playerSupportFrame = captureSupportFrame(support.supportObject);
  }

  function carryPlayerWithMovingSupport() {
    if (!playerGrounded || !playerSupportFrame || !playerAvatar) return;
    const result = carryActorWithSupport(playerAvatar, playerSupportFrame, {
      up: playerUp,
      forward: playerHeading
    });
    if (!result.carried) {
      clearPlayerSupportFrame();
      return;
    }
    if (result.up) playerUp.fromArray(result.up).normalize();
    if (result.forward) {
      playerHeading.fromArray(result.forward);
      playerHeading.addScaledVector(playerUp, -playerHeading.dot(playerUp)).normalize();
    }
  }

  function resolveCharacterWalkStep(fromPosition, desiredPosition, up, options) {
    options = options || {};
    const frameUp = up && up.isVector3 ? up.clone().normalize() : new THREE.Vector3(0,1,0);
    if (options.supportMode === "surface") {
      const support = resolveFootSupportStep(fromPosition, desiredPosition, frameUp);
      if (!support) {
        return {position:desiredPosition.clone(),up:frameUp,grounded:false,support:null};
      }
      const directPosition = resolveSolidMovement(fromPosition, support.position, support.up);
      let collisionSafe = directPosition;
      const rise = support.position.clone().sub(fromPosition).dot(frameUp);
      const directError = directPosition.distanceTo(support.position);

      // A short vertical face can block the direct diagonal path even when a
      // valid, reachable support surface exists on top. Try a collision-tested
      // stair-step path: lift, traverse, then settle onto the sampled support.
      // The same solid resolver checks the lift and overhead clearance.
      if (rise > 0.08 && rise <= 0.55 && directError > 0.12) {
        solidCollisionStats.stepUpAttempts++;
        const lift = rise + 0.08;
        const raisedStartTarget = fromPosition.clone().addScaledVector(frameUp,lift);
        const raisedStart = resolveSolidMovement(fromPosition,raisedStartTarget,frameUp);
        if (raisedStart.distanceTo(raisedStartTarget) <= 0.08) {
          const raisedEndTarget = support.position.clone().addScaledVector(frameUp,lift);
          const raisedEnd = resolveSolidMovement(raisedStart,raisedEndTarget,frameUp);
          if (raisedEnd.distanceTo(raisedEndTarget) <= 0.16) {
            const steppedDown = resolveSolidMovement(raisedEnd,support.position,frameUp);
            const stepSupport = sampleFootSupport(steppedDown,support.up,{maxRise:0.18,maxDrop:0.22});
            if (stepSupport && steppedDown.distanceTo(stepSupport.position) <= 0.22) {
              solidCollisionStats.stepUpSuccesses++;
              collisionSafe = stepSupport.position.clone();
            }
          }
        }
      }

      const settled = sampleFootSupport(collisionSafe, support.up, {
        maxRise:0.55,maxDrop:MAX_GROUNDED_STEP_DOWN,
        preferredSupportObject:support.supportObject || null
      }) || support;
      return {position:settled.position.clone(),up:settled.up.clone(),grounded:true,support:settled};
    }
    return {
      position:resolveSolidMovement(fromPosition, desiredPosition, frameUp),
      up:frameUp,
      grounded:true,
      support:null
    };
  }

  function createOnFootAvatar() {
    playerAvatar=new THREE.Group();
    const suit=makeMaterial(0xe0c99c,{roughness:0.84,metalness:0.12});
    const suitLight=makeMaterial(0xf4e4bf,{roughness:0.78,metalness:0.12});
    const dark=makeMaterial(0x34454c,{roughness:0.88});
    const accent=makeMaterial(0xe78b67,{roughness:0.72,metalness:0.14});
    const visor=new THREE.MeshStandardMaterial({color:0x66c6d2,metalness:0.62,roughness:0.16,emissive:0x16434c,emissiveIntensity:0.32});
    const glow=new THREE.MeshBasicMaterial({color:0x9fffe0});
    const torso=new THREE.Mesh(new THREE.BoxGeometry(0.94,1.16,0.58),suit);torso.position.y=1.28;playerAvatar.add(torso);avatarWalkParts.torso=torso;
    const chest=new THREE.Mesh(new THREE.BoxGeometry(0.62,0.52,0.12),dark);chest.position.set(0,1.35,-0.34);playerAvatar.add(chest);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(0.38,0.2,0.035),accent);panel.position.set(0,1.42,-0.415);playerAvatar.add(panel);
    for(let i=0;i<3;i++){const led=new THREE.Mesh(new THREE.SphereGeometry(0.045,6,5),i===1?glow:suitLight);led.position.set(-0.11+i*0.11,1.25,-0.44);playerAvatar.add(led);}
    const belt=new THREE.Mesh(new THREE.BoxGeometry(1,0.16,0.64),accent);belt.position.y=0.72;playerAvatar.add(belt);
    const buckle=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.2,0.08),suitLight);buckle.position.set(0,0.72,-0.36);playerAvatar.add(buckle);
    const helmet=new THREE.Mesh(new THREE.SphereGeometry(0.43,12,9),suitLight);helmet.position.y=2.18;playerAvatar.add(helmet);
    const visorShell=new THREE.Mesh(new THREE.SphereGeometry(0.335,12,9,0,Math.PI*2,0,Math.PI),visor);visorShell.position.set(0,2.2,-0.16);visorShell.scale.set(1,0.78,0.76);playerAvatar.add(visorShell);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(0.34,0.055,6,16),accent);rim.position.set(0,2.2,-0.27);playerAvatar.add(rim);
    const aerial=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.05,0.35,6),dark);aerial.position.set(0.36,2.46,0.04);aerial.rotation.z=-0.35;playerAvatar.add(aerial);
    const tip=new THREE.Mesh(new THREE.SphereGeometry(0.09,7,5),glow);tip.position.set(0.42,2.62,0.04);playerAvatar.add(tip);
    const pack=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.9,0.38),dark);pack.position.set(0,1.34,0.43);playerAvatar.add(pack);
    const packTop=new THREE.Mesh(new THREE.BoxGeometry(.82,.12,.48),accent);packTop.position.set(0,1.78,.44);playerAvatar.add(packTop);
    const jetpackFlames=[];
    for(const side of [-1,1]){
      const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.105,.16,.25,8),suitLight);nozzle.position.set(side*.27,.82,.52);playerAvatar.add(nozzle);
      const flame=new THREE.Mesh(new THREE.ConeGeometry(.13,.68,8),new THREE.MeshBasicMaterial({color:0x65e9ff,transparent:true,opacity:.86}));flame.position.set(side*.27,.38,.52);flame.rotation.x=Math.PI;flame.visible=false;playerAvatar.add(flame);jetpackFlames.push(flame);
      const glowRing=new THREE.Mesh(new THREE.TorusGeometry(.15,.035,5,12),glow);glowRing.position.set(side*.27,.68,.52);playerAvatar.add(glowRing);
    }
    playerAvatar.userData.jetpackFlames=jetpackFlames;
    for(const side of [-1,1]){
      const tank=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.18,0.68,7),accent);tank.position.set(side*0.3,1.42,0.57);playerAvatar.add(tank);
      const shoulder=new THREE.Mesh(new THREE.SphereGeometry(0.29,8,6),suitLight);shoulder.position.set(side*0.62,1.78,0);playerAvatar.add(shoulder);
      const arm=new THREE.Group();arm.position.set(side*0.62,1.73,0);
      const upper=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.19,0.58,7),suit);upper.position.y=-0.34;arm.add(upper);
      const cuff=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,0.16,7),accent);cuff.position.y=-0.65;arm.add(cuff);
      const glove=new THREE.Mesh(new THREE.SphereGeometry(0.19,8,6),dark);glove.position.set(0,-0.79,-0.02);arm.add(glove);
      if(side===1){const gun=new THREE.Group();gun.name="KR_FRONTIER_RAY_GUN";const metal=new THREE.MeshStandardMaterial({color:0x485b60,metalness:.72,roughness:.3});const gunBody=new THREE.Mesh(new THREE.BoxGeometry(.2,.22,.58),metal);gunBody.position.set(0,-.79,-.29);gun.add(gunBody);const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.48,8),new THREE.MeshStandardMaterial({color:0xb6c6bb,metalness:.8,roughness:.22}));barrel.rotation.x=Math.PI/2;barrel.position.set(0,-.77,-.72);gun.add(barrel);const grip=new THREE.Mesh(new THREE.BoxGeometry(.14,.32,.18),accent);grip.position.set(0,-.98,-.12);grip.rotation.x=-.18;gun.add(grip);const coil=new THREE.Mesh(new THREE.TorusGeometry(.105,.035,6,12),new THREE.MeshBasicMaterial({color:0x6ef7ee}));coil.position.set(0,-.77,-.48);gun.add(coil);const muzzleGlow=new THREE.PointLight(0x69f5ef,0,2);muzzleGlow.position.set(0,-.77,-.96);gun.add(muzzleGlow);const muzzle=new THREE.Object3D();muzzle.position.set(0,-.77,-.98);gun.add(muzzle);arm.add(gun);explorerEquipment.gun=gun;explorerEquipment.muzzle=muzzle;explorerEquipment.proceduralGunParent=arm;explorerEquipment.proceduralGunPosition=gun.position.clone();explorerEquipment.proceduralGunRotation=gun.rotation.clone();explorerEquipment.proceduralGunScale=gun.scale.clone();gun.userData.muzzleGlow=muzzleGlow;}
      playerAvatar.add(arm);avatarWalkParts.arms.push({pivot:arm,side});
      const leg=new THREE.Group();leg.position.set(side*0.25,0.72,0.02);
      const thigh=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.2,0.62,7),dark);thigh.position.y=-0.32;leg.add(thigh);
      const knee=new THREE.Mesh(new THREE.SphereGeometry(0.2,7,5),suitLight);knee.position.y=-0.58;leg.add(knee);
      const boot=new THREE.Mesh(new THREE.BoxGeometry(0.38,0.22,0.5),suit);boot.position.set(0,-0.68,-0.08);leg.add(boot);
      const sole=new THREE.Mesh(new THREE.BoxGeometry(0.39,0.07,0.5),accent);sole.position.set(0,-0.8,-0.08);leg.add(sole);
      playerAvatar.add(leg);avatarWalkParts.legs.push({pivot:leg,side});
    }
    playerAvatar.scale.setScalar(WORLD_SCALE.explorerHeight/2.62);
    playerAvatar.userData.controller = {
      type: "planet-radial-capsule",
      height: PLAYER_CAPSULE.height,
      radius: PLAYER_CAPSULE.radius,
      groundSkin: PLAYER_CAPSULE.groundSkin
    };
    playerAvatar.visible=false;scene.add(playerAvatar);
    playerHeading=new THREE.Vector3(0,0,-1);playerFlightForward=new THREE.Vector3(0,0,-1);playerUp=new THREE.Vector3(0,1,0);playerRight=new THREE.Vector3(1,0,0);playerMove=new THREE.Vector3();playerCameraTarget=new THREE.Vector3();
    // Kick off George GLB load (non-blocking). Procedural suit remains until ready.
    try { loadGeorgeExplorer(); } catch (err) { console.warn("[Kepler Reach] George load start failed", err); }
  }

  function hideProceduralSuitMeshes(hide) {
    if (!playerAvatar) return;
    playerAvatar.traverse(obj => {
      if (!obj.isMesh && !obj.isGroup) return;
      // Keep equipment, jetpack FX, and the George root visible
      if (obj.name === "KR_GEORGE_ROOT" || obj.name === "KR_TRASH_CAN_ROBOT_ROOT" || obj.name === "KR_FRONTIER_RAY_GUN") return;
      if (obj.parent && obj.parent.name === "KR_FRONTIER_RAY_GUN") return;
      if (playerAvatar.userData.jetpackFlames && playerAvatar.userData.jetpackFlames.includes(obj)) return;
      // Hide only meshes that were part of the procedural body (no name or suit pieces)
      if (obj.isMesh && obj.parent === playerAvatar) {
        obj.visible = !hide;
      }
      // Also hide limb group children of procedural arms/legs
      if (obj.isGroup && obj.parent === playerAvatar && obj.name !== "KR_GEORGE_ROOT" && obj.name !== "KR_TRASH_CAN_ROBOT_ROOT") {
        // limb groups are unnamed; George root is named
        let isEquip = false;
        obj.traverse(c => { if (c.name === "KR_FRONTIER_RAY_GUN") isEquip = true; });
        if (!isEquip) {
          obj.visible = !hide;
        }
      }
    });
  }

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
    hideProceduralSuitMeshes(activeExplorerCharacter!=="original");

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
      hideProceduralSuitMeshes(activeExplorerCharacter!=="original");
      refreshExplorerSelectorUI();
      setStatus("TRASH-CAN ROBOT ONLINE // SHARED EXPLORER CONTROLS");
      return trashCanExplorer;
    })().catch(err=>{if(candidateModel)disposeModularModelObject(candidateModel);console.error("[Kepler Reach] Trash-Can Robot load failed",err);setStatus("TRASH-CAN ROBOT LOAD ERROR // CURRENT EXPLORER KEPT",true);return null;}).finally(()=>{trashCanLoadPromise=null;});
    return trashCanLoadPromise;
  }

  function attachExplorerGunToImportedModel(model){
    const gun=explorerEquipment.gun;
    if(!gun||!model||!playerAvatar)return;
    model.updateWorldMatrix(true,true);
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
    // Use a model-relative hand region as fallback. A named right-hand bone
    // becomes the attachment frame when the imported rig exposes one.
    const point=new THREE.Vector3(bounds.min.x+size.x*0.77,bounds.min.y+size.y*0.62,bounds.min.z+size.z*0.16);
    let hand=null;
    model.traverse(object=>{
      if(hand||(!object.isBone&&object.type!=="Bone"))return;
      const name=String(object.name||"").toLowerCase().replace(/[^a-z0-9]/g,"");
      if(name.includes("righthand")||name.includes("handright")||name==="handr"||name==="rhand")hand=object;
    });
    if(gun.parent!==playerAvatar)playerAvatar.attach(gun);
    gun.position.copy(playerAvatar.worldToLocal(point));
    gun.rotation.set(0,0,0);gun.scale.set(1,1,1);gun.visible=true;gun.updateMatrixWorld(true);
    // Non-rigged models use their visual root, so whole-body animation carries
    // the equipment instead of leaving it behind on the player root.
    (hand||model).attach(gun);
    gun.visible=true;
  }

  function restoreProceduralExplorerGun(){
    const gun=explorerEquipment.gun,parent=explorerEquipment.proceduralGunParent;
    if(!gun||!parent)return;
    if(gun.parent!==parent)parent.add(gun);
    if(explorerEquipment.proceduralGunPosition)gun.position.copy(explorerEquipment.proceduralGunPosition);
    if(explorerEquipment.proceduralGunRotation)gun.rotation.copy(explorerEquipment.proceduralGunRotation);
    if(explorerEquipment.proceduralGunScale)gun.scale.copy(explorerEquipment.proceduralGunScale);
    gun.visible=true;gun.updateMatrixWorld(true);
  }

  async function selectExplorerCharacter(characterId){
    const selectionGeneration=++explorerSelectionGeneration;
    const requested=characterId==="trash-can"?"trash-can":characterId==="george"?"george":"original";
    if(requested==="trash-can"&&!trashCanExplorer){
      refreshExplorerSelectorUI();setStatus("LOADING TRASH-CAN ROBOT // KEEPING CURRENT CONTROLS");
      const loaded=await loadTrashCanExplorer();
      if(selectionGeneration!==explorerSelectionGeneration)return false;
      if(!loaded){
        activeExplorerCharacter="original";restoreProceduralExplorerGun();refreshExplorerSelectorUI();
        if(georgeExplorer&&georgeExplorer.root)georgeExplorer.root.visible=false;
        if(trashCanExplorer&&trashCanExplorer.root)trashCanExplorer.root.visible=false;
        hideProceduralSuitMeshes(false);setStatus("TRASH-CAN LOAD FAILED // ORIGINAL SPACEMAN RESTORED",true);return false;
      }
    }
    if(requested==="george"&&!georgeExplorer){
      const loaded=await loadGeorgeExplorer();
      if(selectionGeneration!==explorerSelectionGeneration)return false;
      if(!loaded){
        refreshExplorerSelectorUI();
        setStatus("GEORGE UNAVAILABLE // CURRENT EXPLORER KEPT",true);
        return false;
      }
    }
    if(requested==="george"&&(!georgeExplorer||!georgeExplorer.ready))return false;
    activeExplorerCharacter=requested;
    if(georgeExplorer&&georgeExplorer.root)georgeExplorer.root.visible=requested==="george";
    if(trashCanExplorer&&trashCanExplorer.root)trashCanExplorer.root.visible=requested==="trash-can";
    if(requested==="original"){
      restoreProceduralExplorerGun();hideProceduralSuitMeshes(false);
    }else{
      attachExplorerGunToImportedModel(requested==="george"?georgeExplorer&&georgeExplorer.root:trashCanExplorer&&trashCanExplorer.root);
      hideProceduralSuitMeshes(true);
    }
    refreshExplorerSelectorUI();
    setStatus(requested==="trash-can"?"TRASH-CAN ROBOT SELECTED // EXPLORER CONTROLS ONLINE":requested==="george"?"GEORGE-2077 SELECTED // EXPLORER CONTROLS ONLINE":"ORIGINAL SPACEMAN SELECTED // EXPLORER CONTROLS ONLINE");
    return true;
  }

  function updateAvatarAnimation(time){
    // Non-rigged Trash-Can Robot: whole-body mechanical gait until joint pivots are mapped.
    if(activeExplorerCharacter==="trash-can"&&trashCanExplorer&&trashCanExplorer.ready&&trashCanExplorer.root){
      const flying=!!(onFoot&&(playerInSpaceFlight||explorerEquipment.thrusting));
      const walking=!!(avatarIsWalking&&!flying),phase=time*0.0125,model=trashCanExplorer.root;
      model.position.y=trashCanExplorer.baseY+(walking?Math.abs(Math.sin(phase))*0.045:Math.sin(time*0.0018)*0.008);
      model.rotation.x=flying?-0.24:(walking?0.035:0);
      model.rotation.z=walking?Math.sin(phase)*0.032:Math.sin(time*0.0012)*0.009;
      model.rotation.y=trashCanExplorer.baseRotationY+(walking?Math.sin(phase*0.5)*0.018:0);
      return;
    }
    // George GLB: clips if present, else procedural bone/body walk
    if(activeExplorerCharacter==="george"&&georgeExplorer&&georgeExplorer.ready&&georgeExplorer.root) {
      const dt = lastGeorgeAnimTime ? Math.min(0.05, Math.max(0, (time - lastGeorgeAnimTime) / 1000)) : 1/60;
      lastGeorgeAnimTime = time;
      const flying = !!(onFoot && (playerInSpaceFlight || explorerEquipment.thrusting));
      const walking = !!(avatarIsWalking && !flying);

      if (georgeExplorer.mixer && (georgeExplorer.walkAction || georgeExplorer.idleAction)) {
        georgeExplorer.mixer.update(dt);
        if (georgeExplorer.walkAction && georgeExplorer.idleAction) {
          const w = walking ? 1 : 0;
          georgeExplorer.walkAction.setEffectiveWeight(w);
          georgeExplorer.idleAction.setEffectiveWeight(1 - w);
        }
        const bones=georgeExplorer.bones||{},rest=georgeExplorer.boneRest||{},swing=walking?Math.sin(time*0.012):0;
        if(bones.leftArm&&rest.leftArm){bones.leftArm.rotation.z=rest.leftArm.z+1.15;bones.leftArm.rotation.x=rest.leftArm.x-swing*0.25;}
        if(bones.rightArm&&rest.rightArm){bones.rightArm.rotation.z=rest.rightArm.z-1.15;bones.rightArm.rotation.x=rest.rightArm.x+swing*0.25;}
      } else {
        // Procedural walk cycle
        const baseY = georgeExplorer.root.userData.baseY || 0;
        const bones = georgeExplorer.bones || {};
        const rest = georgeExplorer.boneRest || {};
        const hasLegs = !!(bones.leftUpLeg || bones.rightUpLeg);

        const applyPose = (b, key, dx, dy, dz) => {
          if (!b || !rest[key]) return;
          b.rotation.x = rest[key].x + (dx || 0);
          b.rotation.y = rest[key].y + (dy || 0);
          b.rotation.z = rest[key].z + (dz || 0);
        };
        const armPose=georgeExplorer.armDownPose||{};
        const applyArmDown=(key,swing)=>{
          const b=bones[key],r=rest[key],pose=armPose[key];
          if(!b||!r)return;
          b.rotation.set(r.x,r.y,r.z);
          if(pose)b.rotation[pose.axis]+=pose.angle;
          // Small opposing forward/back swing, around an axis other than the
          // one used to lower the arm, so the arm remains hanging beside him.
          const swingAxis=pose?(pose.axis==="x"?"z":"x"):"z";
          b.rotation[swingAxis]+=swing;
        };
        applyArmDown("leftArm",walking?-Math.sin(time*0.012)*0.20:0);
        applyArmDown("rightArm",walking?Math.sin(time*0.012)*0.20:0);
        // Shoulder rest pose is preserved; avoid a fixed shoulder twist that
        // can rotate an otherwise correctly lowered arm back outward.

        if (walking) {
          const t = time * 0.012;
          const swing = Math.sin(t);
          const bob = Math.abs(Math.sin(t)) * 0.06;
          georgeExplorer.root.position.y = baseY + bob;
          georgeExplorer.root.rotation.x = flying ? -0.25 : 0.04;
          georgeExplorer.root.rotation.z = swing * 0.03;

          if (hasLegs) {
            applyPose(bones.leftUpLeg, "leftUpLeg", swing * 0.55, 0, 0);
            applyPose(bones.rightUpLeg, "rightUpLeg", -swing * 0.55, 0, 0);
            applyPose(bones.leftLeg, "leftLeg", -Math.max(0, swing) * 0.45, 0, 0);
            applyPose(bones.rightLeg, "rightLeg", -Math.max(0, -swing) * 0.45, 0, 0);
          }
          // Arm-down pose above already includes a restrained opposing swing.
          if (bones.spine && rest.spine) {
            bones.spine.rotation.y = rest.spine.y + swing * 0.06;
          }
        } else {
          georgeExplorer.root.position.y = baseY;
          georgeExplorer.root.rotation.x = flying ? -0.28 : 0;
          georgeExplorer.root.rotation.z = 0;
        }
      }
      if (flying) georgeExplorer.root.rotation.x = -0.28;
      return;
    }
    if(playerSeatedInShip){
      for(const arm of avatarWalkParts.arms){arm.pivot.rotation.x=0.78;arm.pivot.rotation.z=arm.side*0.10;}
      for(const leg of avatarWalkParts.legs){leg.pivot.rotation.x=1.05;leg.pivot.rotation.z=leg.side*0.035;}
      if(avatarWalkParts.torso)avatarWalkParts.torso.scale.y=1;
      return;
    }
    // Kinetic Field / vector flight: both arms raised ~45° (2 o'clock side profile)
    const flyingPose = !!(onFoot && (playerInSpaceFlight || explorerEquipment.thrusting));
    if(flyingPose){
      for(const arm of avatarWalkParts.arms){
        arm.pivot.rotation.x = -0.95;
        arm.pivot.rotation.z = arm.side * 0.42;
        arm.pivot.rotation.y = 0;
      }
      for(const leg of avatarWalkParts.legs){
        leg.pivot.rotation.x = 0.12;
        leg.pivot.rotation.z = leg.side * 0.02;
      }
      if(avatarWalkParts.torso)avatarWalkParts.torso.scale.y=1.02;
      return;
    }
    const gait=avatarIsWalking?Math.sin(time*0.011)*0.62:0;
    for(const arm of avatarWalkParts.arms){
      arm.pivot.rotation.x=arm.side*gait*0.82;
      arm.pivot.rotation.z=arm.side*0.035;
      arm.pivot.rotation.y=0;
    }
    for(const leg of avatarWalkParts.legs){
      leg.pivot.rotation.x=-leg.side*gait;
      leg.pivot.rotation.z=0;
    }
    if(avatarWalkParts.torso)avatarWalkParts.torso.scale.y=1+Math.sin(time*0.002)*0.008+(avatarIsWalking?0.006:0);
  }

  function orientAvatar() {
    // In powered flight the astronaut's body follows the full 3D flight
    // vector. On foot, the existing upright planetary frame is retained.
    const up=playerUp.clone().normalize();
    let forward=playerInSpaceFlight&&playerFlightForward?playerFlightForward.clone().normalize():playerHeading.clone().addScaledVector(up,-playerHeading.dot(up)).normalize();
    if(forward.lengthSq()<1e-8)forward.set(0,0,-1).applyQuaternion(playerAvatar.quaternion);
    let right=forward.clone().cross(up);
    if(right.lengthSq()<1e-8)right.set(1,0,0).addScaledVector(up,-up.x);
    right.normalize();
    const back=forward.clone().negate(),correctedUp=back.clone().cross(right).normalize();
    const basis=new THREE.Matrix4().makeBasis(right,correctedUp,back);
    playerAvatar.quaternion.setFromRotationMatrix(basis);
    playerRight.copy(right);
    if(playerInSpaceFlight){playerHeading.copy(forward).addScaledVector(up,-forward.dot(up));if(playerHeading.lengthSq()>1e-8)playerHeading.normalize();}
    else{playerHeading.copy(forward);playerUp.copy(correctedUp);}
  }

  function disembark() {
    if (landingState !== "landed" || onFoot || !playerAvatar || !ship) return;
    if(activeLandingBody==="port"&&havenPortRoot){
      stationInteriorMode=true;stationWalkRoot=havenPortRoot;activeSurfaceBody="haven";maritimeOnBoat=false;maritimeDriving=false;
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();playerAvatar.position.copy(havenPortRoot.localToWorld(new THREE.Vector3(0,3.15,17)));
      const q=havenPortRoot.getWorldQuaternion(new THREE.Quaternion());playerUp.set(0,1,0).applyQuaternion(q).normalize();playerHeading.set(0,0,-1).applyQuaternion(q).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";if(cameraButton)cameraButton.style.display="none";
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("L'ASTROLABE // EQUATORIAL OFFSHORE SPACEPORT");showModeHint("L'ASTROLABE  //  MARINA & SPACEPORT");return;
    }


    // v0.4.06: Last Stop home-dock touchdown transitions into the station walking frame.
    if(activeLandingBody==="last"&&lastStopDinerRef){
      stationInteriorMode=true;stationWalkRoot=lastStopDinerRef;activeSurfaceBody="haven";
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
      playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
      playerAvatar.position.copy(lastStopDinerRef.localToWorld(new THREE.Vector3(82,5.9,12)));
      const lsQ=lastStopDinerRef.getWorldQuaternion(new THREE.Quaternion());
      playerUp.set(0,1,0).applyQuaternion(lsQ).normalize();
      playerHeading.set(0,0,-1).applyQuaternion(lsQ).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";
      if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
      orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
      clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";
      if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("ON FOOT // THE LAST STOP SPACE DOCK");showModeHint("THE LAST STOP  //  SPACE DOCK");return;
    }

    // Solar Commons touchdown transitions directly into the station walking frame.
    if(activeLandingBody==="solar"&&solarHabitatStation){
      stationInteriorMode=true;stationWalkRoot=solarHabitatStation;activeSurfaceBody="haven";
      if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
      playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
      playerAvatar.position.copy(solarHabitatStation.localToWorld(new THREE.Vector3(112,5.9,-18)));
      const stationQ=solarHabitatStation.getWorldQuaternion(new THREE.Quaternion());
      playerUp.set(0,1,0).applyQuaternion(stationQ).normalize();
      playerHeading.set(0,0,-1).applyQuaternion(stationQ).normalize();playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;recenterCamera();cameraMode="third";
      if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
      if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
      orientAvatar();onFoot=true;avatarIsWalking=false;playerAvatar.visible=true;ship.visible=true;
      explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
      clearKeys();createPracticeTargets();
      if(disembarkButton)disembarkButton.style.display="none";if(boardShipButton)boardShipButton.style.display="block";
      if(landingButton)landingButton.style.display="none";if(navLabel)navLabel.style.display="none";if(approachLine)approachLine.visible=false;
      setStatus("ON FOOT // SOLAR COMMONS ORBITAL DOCK");showModeHint("SOLAR COMMONS  //  ORBITAL DOCK");return;
    }
    stationInteriorMode = false;stationWalkRoot=null;
    activeSurfaceBody = activeLandingBody;
    const padWorld = landingMarker.getWorldPosition(new THREE.Vector3());
    const padUp = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();

    // Step off the pad toward its local right-hand side.
    const padRight = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();
    const spawn = padWorld.clone().addScaledVector(padRight, 12);
    const surface = sampleSurface(spawn);

    if(playerAvatar.parent!==scene)scene.attach(playerAvatar);
    playerSeatedInShip=false;VehicleOccupancyPublicationService.refresh();
    playerAvatar.position.copy(surface.position);
    playerUp.copy(surface.up);
    playerGrounded = true;
    playerVerticalSpeed = 0;
    playerAirHeight = 0;
    recenterCamera();cameraMode="third";
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: THIRD PERSON";}
    if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}

    // Face away from the ship, projected onto the local tangent plane.
    playerHeading.copy(padRight).addScaledVector(playerUp, -padRight.dot(playerUp)).normalize();
    playerFlightForward.copy(playerHeading);
    orientAvatar();

    onFoot = true;
    avatarIsWalking = false;
    playerAvatar.visible = true;
    ship.visible = true;
    explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);
    clearKeys();
    createPracticeTargets();

    if (disembarkButton) disembarkButton.style.display = "none";
    if (boardShipButton) boardShipButton.style.display = "block";
    try { clearMoveKeys(); releaseMoveStick(); syncControlChrome(); } catch(_){}
    if (landingButton) landingButton.style.display = "none";
    if (navLabel) navLabel.style.display = "none";
    if (approachLine) approachLine.visible = false;

    const bodyName=activeSurfaceBody==="moon"?"LUNA":"HAVEN";
    if(activeSurfaceBody==="moon"){
      setStatus("LUNA MINE // ORANGE SIGN BY THE PAD // SHOOT THE ROCKS");
      showModeHint("LUNA MINE  //  SHOOT GOLDEN ROCKS FOR ORE");
      try { if(!lunaMineRoot) installLunaMineField(); } catch(err){ console.warn(err); }
    } else {
      setStatus("ON FOOT // "+bodyName+" SURFACE // FLY TO LUNA FOR THE MINE");
      showModeHint("ON FOOT  //  "+bodyName+" SURFACE");
      try { spawnPadMineAsteroid(true); } catch (err) { console.warn("[Kepler Reach] voxel spawn failed", err); }
    }
  }

  function boardShip() {
    if (!onFoot || !playerAvatar || !ship) return;

    const padWorld = landingMarker.getWorldPosition(new THREE.Vector3());
    let padUp = new THREE.Vector3(0, 1, 0)
      .applyQuaternion(landingMarker.getWorldQuaternion(new THREE.Quaternion()))
      .normalize();

    const distanceToPad = playerAvatar.position.distanceTo(padWorld);
    const distanceToShip = playerAvatar.position.distanceTo(ship.position);
    const distance = Math.min(distanceToPad, distanceToShip);
    if (distance > 36) {
      setStatus("SHIP OUT OF REACH // WALK BACK TO THE LANDING PAD");
      return;
    }

    // v0.4.06: a ship that was left parked in place (the home dock at game start, or after
    // a manual stop) launches from where it sits instead of teleporting to the last landing pad.
    const launchInPlace = landingState !== "landed" && distanceToShip <= 36;

    // Boarding is also the launch transition. Leaving landingState as
    // "landed" keeps updateFlight() in its stationary touchdown branch.
    // Reset that state and stage the ship clear of Haven's surface.
    setShipParked(false);
    ship.visible = true;
    ship.attach(playerAvatar);
    playerSeatedInShip=true;
    VehicleOccupancyPublicationService.refresh();
    playerAvatar.position.set(-0.88,-0.72,-2.68);
    playerAvatar.rotation.set(0,0,0);
    playerAvatar.visible = true;
    onFoot = false;
    explorerEquipment.thrusting=false;playerInSpaceFlight=false;if(playerFlightVelocity)playerFlightVelocity.set(0,0,0);keys.space=false;
    playerGrounded = true;
    playerVerticalSpeed = 0;
    playerAirHeight = 0;
    buggyMode = false;
    landingState = "idle";
    if (launchInPlace) {
      padUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion())).normalize();
      ship.position.addScaledVector(padUp, 4);
    } else {
      ship.position.copy(landingDestination).addScaledVector(padUp, 10);
      ship.quaternion.copy(landingQuaternion);
    }
    velocity.x = velocity.y = velocity.z = 0;
    clearKeys();

    if (boardShipButton) boardShipButton.style.display = "none";
    if (cameraButton) { cameraButton.style.display = "block"; cameraButton.textContent = cameraMode === "first" ? "VIEW: CHASE" : "VIEW: COCKPIT"; }
    if (mobile) mobile.style.display = "block";
    if (lookPad) lookPad.style.display = "grid";
    // Disembark is only available after the next confirmed touchdown.
    if (disembarkButton) disembarkButton.style.display = "none";
    if (landingButton) {
      landingButton.style.display = "block";
      landingButton.textContent = "LANDING ASSIST";
      landingButton.disabled = false;
      landingButton.style.opacity = "1";
    }
    if (approachLine) approachLine.visible = true;

    // Start with a small outward impulse so the ship visibly clears
    // the landing pad; normal W/A/D/Q/E flight controls take over.
    velocity.x = padUp.x * 9;
    velocity.y = padUp.y * 9;
    velocity.z = padUp.z * 9;

    camera.up.set(0, 1, 0);
    camera.position.copy(ship.position).addScaledVector(padUp, 12);
    lookTarget.copy(ship.position).addScaledVector(padUp, 4);
    camera.lookAt(lookTarget);
    setStatus((launchInPlace?"ABOARD // LAUNCHED FROM PARKED POSITION":"BACK ABOARD // "+(activeLandingBody==="last"?"THE LAST STOP":activeLandingBody==="solar"?"SOLAR COMMONS":activeSurfaceBody==="moon"?"LUNA":"HAVEN")+" LANDING SITE"));
    showModeHint("SPACECRAFT  //  FLIGHT CONTROLS");
  }


  function addVehicleOccupant(spec){return !!(havenBuggy&&havenBuggy.userData.addOccupant&&havenBuggy.userData.addOccupant(spec));}
  function removeVehicleOccupant(id){return !!(havenBuggy&&havenBuggy.userData.removeOccupant&&havenBuggy.userData.removeOccupant(id));}

  function openWildlifeHabitat(){
    if(faunaReleased||!onFoot||!playerAvatar||!habitatGate)return;
    const gatePos=habitatGate.getWorldPosition(new THREE.Vector3());
    if(playerAvatar.position.distanceTo(gatePos)>28){setStatus("WILDLIFE RESERVE GATE // WALK CLOSER");return;}
    faunaReleased=true;faunaReleaseTime=performance.now()*0.001;habitatGateOpen=true;
    if(habitatGateButton){
      habitatGateButton.textContent="WILDLIFE RELEASED";
      habitatGateButton.disabled=true;
      habitatGateButton.style.opacity="0.72";
      // The release confirmation is temporary; the habitat remains open.
      setTimeout(()=>{if(habitatGateButton)habitatGateButton.style.display="none";},5000);
    }
    setStatus("HABITAT GATES OPEN // GRAZERS ARE EXPLORING HAVEN");
  }

  function toggleBuggy() {
    if (buggyMode) { exitBuggy(); return; }
    if (!onFoot || !playerAvatar || !havenBuggy) return;
    const p=havenBuggy.getWorldPosition(new THREE.Vector3());
    if (playerAvatar.position.distanceTo(p)>13) { setStatus("ROVER TOO FAR // WALK CLOSER"); return; }
    buggyMode=true; buggySpeed=0; avatarIsWalking=false; playerAvatar.visible=false;
    addVehicleOccupant({id:"local-driver",type:"player",label:"You",slot:"driver"});
    VehicleOccupancyPublicationService.refresh();
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent="VIEW: CHASE CAMERA";}if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    buggyInteractButton.textContent="EXIT MOON BUGGY"; buggyInteractButton.style.display="block";
    if (boardShipButton) boardShipButton.style.display="none";
    clearKeys(); setStatus("LUNA UTILITY ROVER // W A S D TO DRIVE");
    showModeHint("LUNA UTILITY ROVER  //  W A S D TO DRIVE");
  }

  function exitBuggy() {
    if (!buggyMode || !havenBuggy || !playerAvatar) return;
    removeVehicleOccupant("local-driver");
    const q=havenBuggy.getWorldQuaternion(new THREE.Quaternion());
    const p=havenBuggy.getWorldPosition(new THREE.Vector3());
    const right=new THREE.Vector3(1,0,0).applyQuaternion(q).normalize();
    const surface=sampleSurface(p.addScaledVector(right,3.8));
    playerAvatar.position.copy(surface.position); playerUp.copy(surface.up);
    const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(q);
    playerHeading.copy(fwd).addScaledVector(playerUp,-fwd.dot(playerUp)).normalize();
    playerFlightForward.copy(playerHeading);
    orientAvatar(); buggyMode=false; buggySpeed=0; avatarIsWalking=false; playerAvatar.visible=cameraMode==="third";
    // Publish after the local mode and seat ledger both represent an exited player.
    VehicleOccupancyPublicationService.refresh();
    if(cameraButton){cameraButton.style.display="block";cameraButton.textContent=cameraMode==="first"?"VIEW: FIRST PERSON":"VIEW: THIRD PERSON";}if(lookPad)lookPad.style.display="grid";if(mobile)mobile.style.display="block";try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    buggyInteractButton.style.display="none"; if(boardShipButton)boardShipButton.style.display="block";
    const bodyName=activeSurfaceBody==="moon"?"LUNA":"HAVEN";
    clearKeys(); try{clearMoveKeys();releaseMoveStick();syncControlChrome();}catch(_){}
    setStatus("ON FOOT // "+bodyName+" SURFACE");
    showModeHint("ON FOOT  //  "+bodyName+" SURFACE");
  }

  function updateBuggy(delta) {
    if (!buggyMode || !havenBuggy) return;
    // labels: syncControlChrome()
    const steer=(keys.a?1:0)-(keys.d?1:0), throttle=(keys.w?1:0)-(keys.s?1:0);
    cameraYaw -= lookInputX * 1.45 * delta;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch - lookInputY * 1.0 * delta, -0.18, 0.72);
    buggyHeading += steer*1.35*delta*(buggySpeed<0?-1:1);
    buggySpeed += (throttle*13-buggySpeed)*Math.min(1,(throttle?8.5:3.2)*delta);
    const upAxis=new THREE.Vector3(0,1,0);
    const yaw=new THREE.Quaternion().setFromAxisAngle(upAxis,buggyHeading);
    const pos=havenBuggy.position.clone(), normal=pos.clone().normalize();
    const surfaceQ=new THREE.Quaternion().setFromUnitVectors(upAxis,normal);
    const forwardLocal=new THREE.Vector3(0,0,-1).applyQuaternion(yaw).applyQuaternion(surfaceQ);
    const candidate=pos.addScaledVector(forwardLocal,buggySpeed*delta), nextNormal=candidate.clone().normalize();
    const terrain=moonTerrainProfile(nextNormal.x,nextNormal.y,nextNormal.z);
    nextNormal.multiplyScalar(CONFIG.moonRadius+terrain.elevation+0.95);
    // Keep radial terrain following, but route rover movement through shared
    // solid collision and world-boundary handling; ignore its own meshes.
    moonWorld.updateWorldMatrix(true,false);
    const fromWorld=moonWorld.localToWorld(pos.clone()),targetWorld=moonWorld.localToWorld(nextNormal.clone());
    const roverUp=fromWorld.clone().sub(moonWorld.getWorldPosition(new THREE.Vector3())).normalize();
    const resolved=PhysicalActorMovementService.resolveStep({from:fromWorld.toArray(),to:targetWorld.toArray(),up:roverUp.toArray(),
      radius:BUGGY_COLLISION_RADIUS,height:2.2,maxSubstepDistance:0.3,exclude:[havenBuggy]});
    const resolvedLocal=moonWorld.worldToLocal(new THREE.Vector3(...resolved.position)),resolvedNormal=resolvedLocal.clone().normalize();
    const resolvedTerrain=moonTerrainProfile(resolvedNormal.x,resolvedNormal.y,resolvedNormal.z);
    resolvedLocal.copy(resolvedNormal).multiplyScalar(CONFIG.moonRadius+resolvedTerrain.elevation+0.95);
    havenBuggy.position.copy(resolvedLocal);
    const nextQ=new THREE.Quaternion().setFromUnitVectors(upAxis,nextNormal.clone().normalize());
    havenBuggy.quaternion.copy(nextQ).multiply(yaw);
    for(const wheel of buggyWheels) wheel.rotation.x-=buggySpeed*delta/0.57;
    const worldPos=havenBuggy.getWorldPosition(new THREE.Vector3()), worldQ=havenBuggy.getWorldQuaternion(new THREE.Quaternion());
    const worldUp=new THREE.Vector3(0,1,0).applyQuaternion(worldQ).normalize();
    const worldForward=new THREE.Vector3(0,0,-1).applyQuaternion(worldQ).normalize();
    camera.up.copy(worldUp);
    if(cameraMode==="first"){
      const eye=worldPos.clone().addScaledVector(worldUp,2.15).addScaledVector(worldForward,0.25);
      const viewForward=worldForward.clone().applyAxisAngle(worldUp,cameraYaw);
      viewForward.addScaledVector(worldUp,Math.tan(cameraPitch-0.32)*0.65).normalize();
      camera.position.copy(eye);
      camera.lookAt(eye.clone().addScaledVector(viewForward,12));
      if(cameraButton)cameraButton.textContent="VIEW: DRIVER POV";
    }else{
      const back=worldForward.clone().negate().applyAxisAngle(worldUp,cameraYaw);
      const desired=worldPos.clone().addScaledVector(back,8.5*Math.cos(cameraPitch)).addScaledVector(worldUp,8.5*Math.sin(cameraPitch));
      const buggyTarget=worldPos.clone().addScaledVector(worldUp,1.4);
      desired.copy(resolveCameraSafe(buggyTarget,desired,[havenBuggy,playerAvatar],{minDist:2.5}));
      camera.position.lerp(desired,1-Math.pow(0.00008,delta));
      camera.lookAt(worldPos.clone().addScaledVector(worldUp,1.4).addScaledVector(worldForward,2.2));
      if(cameraButton)cameraButton.textContent="VIEW: CHASE CAMERA";
    }
    const speed=document.getElementById("kr-speed"), loc=document.getElementById("kr-location"), phase=document.getElementById("kr-phase");
    if(speed)speed.textContent="ROVER SPEED: "+Math.abs(buggySpeed).toFixed(1);
    if(loc)loc.textContent="LOCATION: LUNA // UTILITY ROVER";
    if(phase)phase.textContent="MODE: SURFACE VEHICLE";
  }

  let faunaLastUpdateTime=0;
  function updateAmbientFauna(time) {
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
    for(const leaf of habitatGateLeaves){
      const target=habitatGateOpen?leaf.side*1.12:0;
      leaf.hinge.rotation.y+=(target-leaf.hinge.rotation.y)*0.09;
    }
  }

  // Publish a compact, read-only ecology snapshot for human, scripted and
  // LLM controllers. Physics probes are refreshed at 4 Hz rather than every
  // render frame, keeping the observation useful without multiplying raycasts.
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



