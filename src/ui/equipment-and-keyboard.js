  // ============================================================
  // UNIFIED CONTROL CHROME
  // Same physical pads everywhere; only labels + input mapping change.
  // ============================================================
  function syncControlChrome() {
    if (!mobile || !lookPad) return;

    // Always show both pads full size — never leave a collapsed ship/jetpack layout stuck
    mobile.style.display = "grid";
    mobile.style.gridTemplateColumns = "repeat(3, 44px)";
    mobile.style.gridTemplateRows = "repeat(3, 44px)";
    mobile.style.gap = "6px";
    mobile.style.width = "148px";
    mobile.style.height = "148px";
    mobile.style.left = "12px";
    mobile.style.bottom = "12px";
    mobile.style.opacity = "1";
    mobile.style.pointerEvents = "auto";

    for (const b of dpadButtons) {
      b.style.display = "";
      b.style.width = "44px";
      b.style.height = "44px";
      b.style.visibility = "visible";
    }

    lookPad.style.display = "grid";
    lookPad.style.gridTemplateColumns = "repeat(3, 40px)";
    lookPad.style.gridTemplateRows = "repeat(3, 40px)";
    lookPad.style.gap = "4px";
    lookPad.style.width = "142px";
    lookPad.style.height = "142px";
    lookPad.style.right = "12px";
    lookPad.style.bottom = "12px";
    lookPad.style.opacity = "1";
    lookPad.style.pointerEvents = "auto";
    for (const child of lookPad.children) {
      child.style.display = "";
    }
    if (recenterButton) {
      recenterButton.style.gridRow = "2";
      recenterButton.style.gridColumn = "2";
      recenterButton.style.display = "";
    }

    // Mode labels only — input routing already branches in applyDpadVector / look handlers
    if (buggyMode) {
      if (moveLabel) moveLabel.textContent = "DRIVE";
      if (lookPadLabel) lookPadLabel.textContent = "LOOK";
    } else if (!onFoot) {
      if (moveLabel) moveLabel.textContent = "STEER";
      if (lookPadLabel) lookPadLabel.textContent = "THRUST";
    } else if (playerInSpaceFlight || explorerEquipment.thrusting) {
      if (moveLabel) moveLabel.textContent = "STEER";
      if (lookPadLabel) lookPadLabel.textContent = "LOOK";
    } else {
      if (moveLabel) moveLabel.textContent = "MOVE";
      if (lookPadLabel) lookPadLabel.textContent = "LOOK";
    }

    // Action cluster: gun/dig/boost
    const foot = !!(onFoot && !buggyMode);
    const shipMode = !onFoot && !buggyMode && !!ship;
    if (boostButton) boostButton.style.display = foot ? "flex" : "none";
    if (fireButton) fireButton.style.display = (foot || shipMode) ? "flex" : "none";
    if (digButton) digButton.style.display = (foot || shipMode) ? "flex" : "none";

    try { applyMobileControlLayout(); } catch (_) {}
  }

  function updateEquipmentHUD(){
    syncControlChrome();
    const visible=!!(onFoot&&!buggyMode&&playerAvatar);
    const flying=visible&&playerInSpaceFlight;
    // Equipment totals remain available through the game API and interaction
    // feedback, but the persistent counter is intentionally not part of the HUD.
    if(equipmentReadout)equipmentReadout.style.display="none";

    // BOOST is an optional on-foot control. It must not replace the
    // spacecraft translation pad or the normal on-foot camera/look pad.
    if(boostButton){
      boostButton.style.display=visible?"flex":"none";
      boostButton.style.width="52px";
      boostButton.style.minWidth="52px";
      boostButton.style.maxWidth="52px";
      boostButton.style.height="52px";
      boostButton.style.padding="0";
      boostButton.style.borderRadius="50%";
      boostButton.style.fontSize="25px";
      // position set by applyMobileControlLayout()
    }

    // lookPad / mobile layout owned by syncControlChrome()


    // Expose the same first/third-person toggle on foot and in the spacecraft.
    // Keep it out of buggy mode, which has its own vehicle camera behavior.
    if(cameraButton){
      const cameraAvailable=onFoot||(!buggyMode&&!!ship);
      cameraButton.style.display=cameraAvailable?"inline-flex":"none";
      cameraButton.textContent=cameraMode==="first"?"1P":"3P";
      cameraButton.title=cameraMode==="first"?"Switch to third-person view":"Switch to first-person view";
      cameraButton.setAttribute("aria-label",cameraButton.title);
    }
    if(brakeButton)brakeButton.style.display=(!onFoot&&!buggyMode)?"block":"none";
    if(parkButton){
      parkButton.style.display=(!onFoot&&!buggyMode)?"block":"none";
      parkButton.textContent=shipParked?"UNPARK":"PARK";
      parkButton.setAttribute("aria-pressed",shipParked?"true":"false");
    }
    const inShip = !onFoot && !buggyMode && !!ship;
    if(fireButton){
      fireButton.style.display=(visible||inShip)?"flex":"none";
      fireButton.textContent="🔫";
    }
    if(digButton){
      digButton.style.display=(visible||inShip)?"flex":"none";
      digButton.textContent="⛏️";
    }
    if(aimReticle)aimReticle.style.display=(visible)?"block":"none";
    // The equipment counter is intentionally hidden in every movement mode.
    if(equipmentReadout)equipmentReadout.style.display="none";
    try { applyMobileControlLayout(); } catch (_) {}

    navReadout.style.display = cameraMode === "first" ? "flex" : "none";
    hud.style.display = "none";

    if(visible){
      // Temporary notifications remain controlled by setStatus() and its timer.
      actionButtons.style.display="flex";
      // Keep the useful on-foot actions; hide the workshop and unrelated
      // interaction buttons until the player is back aboard.
      const contextualButtons=[habitatGateButton,ranchInteractButton,moonRxButton,sanchosButton,whizzDanceButton];
      for(const button of actionButtons.children){
        // These two controls are persistent navigation controls, not
        // contextual actions. Keep the explorer selector available on foot
        // and the camera toggle available on foot and in the Space RV.
        if(button===explorerSelectorButton){
          button.style.display=onFoot&&!buggyMode?"inline-flex":"none";
          continue;
        }
        if(button===cameraButton){
          button.style.display=(onFoot||(!buggyMode&&!!ship))?"inline-flex":"none";
          continue;
        }
        if(contextualButtons.includes(button)){if(playerInSpaceFlight||stationInteriorMode)button.style.display="none";continue;}
        button.style.display=(button===boardShipButton||button===homeButton||(button===buggyInteractButton&&buggyInteractButton.dataset.active==="1")||(button===maritimeInteractButton&&maritimeInteractButton.dataset.active==="1"))?"block":"none";
      }
      modeHint.style.display="none";
    }else{
      actionButtons.style.display="flex";
      for(const b of [habitatGateButton,ranchInteractButton,moonRxButton,sanchosButton,whizzDanceButton])if(b)b.style.display="none";
      // Navigation coordinates are a first-person instrument, not a
      // permanent overlay on the chase-camera view.
      navReadout.style.display = cameraMode === "first" ? "flex" : "none";
      // setStatus() owns notification visibility and its timeout. Never
      // force the notification panel back on from this per-frame updater.
    }
  }

  function createPracticeTargets(){if(!THREE||!scene||!playerAvatar||explorerEquipment.targets.length)return;[-8,0,8].forEach((side,index)=>{const p=playerAvatar.position.clone().addScaledVector(playerHeading,23+(index===1?5:0)).addScaledVector(playerRight,side);const surface=sampleSurface(p);const group=new THREE.Group();group.name="KR_PRACTICE_TARGET_"+(index+1);group.position.copy(surface.position).addScaledVector(surface.up,2.0);group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),playerAvatar.position.clone().sub(group.position).normalize());const ringMat=new THREE.MeshStandardMaterial({color:0x54d8d0,emissive:0x14545a,emissiveIntensity:.8,metalness:.5,roughness:.28});const coreMat=new THREE.MeshStandardMaterial({color:0xf5c36d,emissive:0x8b4812,emissiveIntensity:.9,metalness:.35,roughness:.25});const ring=new THREE.Mesh(new THREE.TorusGeometry(1.12,.075,7,24),ringMat);const core=new THREE.Mesh(new THREE.SphereGeometry(.58,12,9),coreMat);const center=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),new THREE.MeshBasicMaterial({color:0xffffff}));group.add(ring,core,center);for(const mesh of [ring,core,center])mesh.userData.practiceTarget=group;group.userData={practiceTarget:true,hitUntil:0,coreMat,baseCore:0xf5c36d};scene.add(group);explorerEquipment.targets.push(group);});setStatus("RAY GUN RANGE READY // THREE PRACTICE TARGETS DEPLOYED");try{spawnPadMineAsteroid(true);}catch(e){console.warn(e);}}

  function spawnLaserBeam(muzzlePos, endPos, colorHex, life) {
    if (!THREE || !scene) return;
    const muzzle = muzzlePos.clone();
    const end = endPos.clone();
    let along = end.clone().sub(muzzle);
    let beamLen = along.length();
    if (!isFinite(beamLen) || beamLen < 2) {
      // Force a long visible tracer so walking shots never collapse to a blob
      along = new THREE.Vector3(0, 0, -1);
      if (camera) camera.getWorldDirection(along);
      if (along.lengthSq() < 1e-6) along.set(0, 0, -1);
      along.normalize();
      beamLen = 40;
      end.copy(muzzle).addScaledVector(along, beamLen);
    } else {
      along.multiplyScalar(1 / beamLen);
    }
    // Keep a readable minimum length on foot
    if (beamLen < 8) {
      beamLen = 8;
      end.copy(muzzle).addScaledVector(along, beamLen);
    }
    if (Math.abs(along.y) > 0.99) {
      along.x += 0.03;
      along.normalize();
    }

    const mid = muzzle.clone().lerp(end, 0.5);
    const beamGroup = new THREE.Group();
    beamGroup.name = "KR_LASER_BEAM";
    beamGroup.frustumCulled = false;
    beamGroup.renderOrder = 999;

    // depthTest:false so third-person avatar/props never eat the beam
    function mat(color, opacity) {
      const m = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: opacity,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      m.userDataBaseOpacity = opacity;
      return m;
    }

    // Thick tube — reads as a bolt, not a spark
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.08, beamLen, 10, 1, true),
      mat(0xffffff, 1)
    );
    const midCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.2, beamLen, 10, 1, true),
      mat(colorHex, 0.85)
    );
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.4, beamLen, 12, 1, true),
      mat(colorHex, 0.35)
    );
    for (const m of [core, midCyl, glow]) {
      m.frustumCulled = false;
      m.renderOrder = 999;
      beamGroup.add(m);
    }
    beamGroup.position.copy(mid);
    beamGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);

    // Extra hard streak using a line (always reads in profile)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([muzzle.clone(), end.clone()]);
    const lineMat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false,
      linewidth: 2
    });
    lineMat.userDataBaseOpacity = 1;
    const line = new THREE.Line(lineGeo, lineMat);
    line.frustumCulled = false;
    line.renderOrder = 1000;
    scene.add(line);

    // Impact spark (smaller — the beam is the star)
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 10, 8),
      mat(colorHex, 1)
    );
    spark.position.copy(end);
    spark.frustumCulled = false;
    spark.renderOrder = 1000;

    // Muzzle flash
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      mat(0xffffff, 1)
    );
    flash.position.copy(muzzle);
    flash.frustumCulled = false;
    flash.renderOrder = 1000;

    scene.add(beamGroup);
    scene.add(spark);
    scene.add(flash);
    explorerEquipment.beams.push({
      object: beamGroup,
      spark,
      flash,
      line,
      life: life || 0.65,
      maxLife: life || 0.65
    });
  }

  function fireRayGun(){
    if(!onFoot||buggyMode||!playerAvatar||!camera||!THREE){
      setStatus("RAY GUN // MUST BE ON FOOT");
      return;
    }
    const ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0,0),camera);
    ray.far=120;
    // Third-person: prefer aim from chest along camera forward so beam matches reticle
    const camDir=new THREE.Vector3();
    camera.getWorldDirection(camDir);
    camDir.normalize();
    const chest=playerAvatar.position.clone().addScaledVector(playerUp||new THREE.Vector3(0,1,0),1.35);
    let origin=chest.clone();
    let direction=camDir.clone();
    // If first-person, use true camera ray
    if(cameraMode==="first"){
      origin=ray.ray.origin.clone();
      direction=ray.ray.direction.clone().normalize();
    } else {
      ray.set(origin, direction);
      ray.far=120;
    }

    const meshes=[];
    for(const t of explorerEquipment.targets)if(t&&t.visible)t.traverse(o=>{if(o.isMesh)meshes.push(o);});
    if(lunaMineRoot){
      lunaMineRoot.traverse(o=>{ if(o.isMesh && o.userData.mineRock && o.userData.hp>0) meshes.push(o); });
    }
    // Also try a few nearby scene meshes for impact feedback (props)
    const hits=meshes.length?ray.intersectObjects(meshes,false):[];
    const targetHit=hits.length?hits[0]:null;
    let end=origin.clone().addScaledVector(direction,80);
    let hitColor=0x5ef6ff;
    let msg="RAY FIRED // NO HIT";

    if(targetHit && targetHit.object.userData.mineRock){
      end=targetHit.point.clone();
      const rock=targetHit.object;
      rock.userData.hp=(rock.userData.hp||1)-1;
      explorerEquipment.hits++;
      explorerEquipment.oreMined += rock.userData.ore ? 2 : 1;
      const ratio=Math.max(0.15, rock.userData.hp/Math.max(1,rock.userData.maxHp||3));
      rock.scale.setScalar(ratio);
      if(rock.material&&rock.material.emissive){
        rock.material.emissive.setHex(0xff6622);
        rock.material.emissiveIntensity=0.9;
      }
      if(rock.userData.hp<=0){ rock.visible=false; rock.userData.mineRock=false; }
      hitColor=0xffb040;
      msg="MINED // ORE "+explorerEquipment.oreMined+" // HOLD ⛏️ OR B TO SELL";
    } else if(targetHit){
      end=targetHit.point.clone();
      const target=targetHit.object.userData.practiceTarget;
      if(target){
        explorerEquipment.hits++;
        target.userData.hitUntil=performance.now()+700;
        if(target.userData.coreMat){
          target.userData.coreMat.color.setHex(0xff754f);
          target.userData.coreMat.emissive.setHex(0xd52a12);
        }
        hitColor=0xffaa66;
        msg="TARGET HIT // "+explorerEquipment.hits+" HITS";
      } else {
        hitColor=0x9affc8;
        msg="IMPACT";
      }
    } else if(voxelWorld){
      const vhit=voxelWorld.raycast(origin,direction,70);
      if(vhit&&vhit.hit){
        end=vhit.point.clone();
        const mined=voxelWorld.digAt(vhit.voxel.vx,vhit.voxel.vy,vhit.voxel.vz,2);
        if(mined>0){
          explorerEquipment.hits++;
          hitColor=0xffb040;
          msg="VOXEL DIG // +"+mined+" // ORE "+explorerEquipment.oreMined;
        } else {
          hitColor=0xffdd88;
          msg="RAY IMPACT // ROCK";
        }
      }
    }

    // Start the *visible* beam clearly in front of the explorer so third-person
    // shots read as a bolt, not a ball glued to the body.
    let muzzlePos = chest.clone().addScaledVector(direction, 1.2);
    try {
      if (explorerEquipment.muzzle) {
        const mw = explorerEquipment.muzzle.getWorldPosition(new THREE.Vector3());
        // Prefer the gun tip when it is ahead of the chest along the aim vector
        if (mw.clone().sub(chest).dot(direction) > 0.1) {
          muzzlePos = mw.addScaledVector(direction, 0.35);
        }
      }
    } catch (_) {}
    // Guarantee a long tracer toward the aim point / sky
    if (muzzlePos.distanceTo(end) < 12) {
      end.copy(muzzlePos).addScaledVector(direction, 45);
    }
    spawnLaserBeam(muzzlePos, end, hitColor, 0.7);
    explorerEquipment.shots++;
    if(explorerEquipment.gun&&explorerEquipment.gun.userData.muzzleGlow){
      explorerEquipment.gun.userData.muzzleGlow.intensity=5;
    }
    setStatus(msg);
    updateEquipmentHUD();
  }

  function updateEquipment(delta,time){
  for(let i=explorerEquipment.beams.length-1;i>=0;i--){
    const b=explorerEquipment.beams[i];
    b.life-=delta;
    const t=Math.max(0,b.life/Math.max(0.001,b.maxLife));
    const fade=(obj)=>{
      if(!obj)return;
      if(obj.material){
        const base = obj.material.opacity !== undefined ? Math.min(1, obj.material.userDataBaseOpacity || obj.material.opacity) : 1;
        if(obj.material.userDataBaseOpacity === undefined) obj.material.userDataBaseOpacity = obj.material.opacity;
        obj.material.opacity = t * obj.material.userDataBaseOpacity;
      }
      if(obj.children)obj.children.forEach(fade);
    };
    fade(b.object);
    if(b.spark&&b.spark.material)b.spark.material.opacity=t*(b.spark.material.userDataBaseOpacity||1);
    if(b.flash&&b.flash.material)b.flash.material.opacity=t*(b.flash.material.userDataBaseOpacity||1);
    if(b.line&&b.line.material)b.line.material.opacity=t*(b.line.material.userDataBaseOpacity||1);
    if(b.life<=0){
      const disposeObj=(obj)=>{
        if(!obj)return;
        if(obj.parent)obj.parent.remove(obj);
        if(obj.traverse){
          obj.traverse(o=>{
            if(o.geometry)o.geometry.dispose();
            if(o.material){
              const ms=Array.isArray(o.material)?o.material:[o.material];
              ms.forEach(m=>m.dispose&&m.dispose());
            }
          });
        } else {
          if(obj.geometry)obj.geometry.dispose();
          if(obj.material)obj.material.dispose();
        }
      };
      disposeObj(b.object);
      disposeObj(b.spark);
      disposeObj(b.flash);
      disposeObj(b.line);
      explorerEquipment.beams.splice(i,1);
    }
  }
const active=!!(onFoot&&!buggyMode&&keys.space);explorerEquipment.thrusting=active;if(explorerEquipment.gun&&explorerEquipment.gun.userData.muzzleGlow)explorerEquipment.gun.userData.muzzleGlow.intensity=explorerEquipment.beams.length?2:0;if(playerAvatar&&playerAvatar.userData.jetpackFlames)for(const flame of playerAvatar.userData.jetpackFlames){flame.visible=active;if(active)flame.scale.y=.88+Math.sin(time*.045)*.12;}for(const t of explorerEquipment.targets)if(t.userData.hitUntil&&performance.now()>t.userData.hitUntil){t.userData.hitUntil=0;t.userData.coreMat.color.setHex(t.userData.baseCore);t.userData.coreMat.emissive.setHex(0x8b4812);}updateEquipmentHUD();}
  function recenterCamera(){cameraYaw=0;cameraPitch=0.32;flightCameraYaw=0;flightCameraPitch=0.18;lookInputX=lookInputY=0;touchFlightYaw=touchFlightPitch=touchFlightThrust=touchFlightStrafe=0;}
  function toggleCameraMode(){
    if (!onFoot && (!ship || buggyMode)) return;
    cameraMode = cameraMode === "third" ? "first" : "third";
    if (playerAvatar) playerAvatar.visible = onFoot && !buggyMode && cameraMode === "third";
    if (cameraButton) {
      cameraButton.textContent = cameraMode === "first" ? "1P" : "3P";
      cameraButton.title = cameraMode === "first"
        ? "Switch to third-person view"
        : "Switch to first-person view";
      cameraButton.setAttribute("aria-label",cameraButton.title);
    }
    const label = cameraMode === "first"
      ? (onFoot ? "FIRST-PERSON EXPLORATION" : "COCKPIT VIEW")
      : (onFoot ? "THIRD-PERSON EXPLORATION" : "STABILIZED CHASE VIEW");
    setStatus(label);
    updateEquipmentHUD();
  }

  // ============================================================
  // KEYBOARD CONTROLS
  // ============================================================

  function isTyping() {
    const element = document.activeElement;

    return element && (
      element.tagName === "INPUT" ||
      element.tagName === "TEXTAREA" ||
      element.isContentEditable
    );
  }

  function keyDown(event) {
    if (isTyping()) return;

    const key = event.key.toLowerCase();

    if (key === "h") {
      returnHome(); event.preventDefault(); return;
    }
    if (key === "f") { toggleBuggy(); event.preventDefault(); return; }

    if (key === "x" && !buggyMode && !event.repeat) { if(onFoot) fireRayGun(); else fireMiningLaser(); event.preventDefault(); return; }
    if (key === "b" && onFoot && !event.repeat) { sellMinedOre(); event.preventDefault(); return; }
    if (key === "g") { openWildlifeHabitat(); event.preventDefault(); return; }
    if (key === "v" && (onFoot || (!buggyMode && ship))) { toggleCameraMode(); event.preventDefault(); return; }
    if (key === " " && onFoot && !buggyMode) { keys.space = true; event.preventDefault(); return; }

    if (
      "wasdqer".includes(key) ||
      key === "arrowup" ||
      key === "arrowdown" ||
      key === "arrowleft" ||
      key === "arrowright"
    ) {
      keys[key] = true;
      event.preventDefault();
    }
  }

  function keyUp(event) {
    if(event.key===" ")keys.space=false;
    else keys[event.key.toLowerCase()] = false;
  }

  function clearKeys() {
    Object.keys(keys).forEach(key => {
      keys[key] = false;
    });
  }

  document.addEventListener("keydown", keyDown);
  document.addEventListener("keyup", keyUp);
  window.addEventListener("blur", clearKeys);
  window.addEventListener("blur", releaseMoveStick);

  cleanup.push(() => {
    document.removeEventListener("keydown", keyDown);
    document.removeEventListener("keyup", keyUp);
    window.removeEventListener("blur", clearKeys);
    window.removeEventListener("blur", releaseMoveStick);
    document.removeEventListener("pointerup", boostEnd);
    document.removeEventListener("pointercancel", boostEnd);
    window.removeEventListener("blur", boostEnd);
  });

