  // ============================================================
  // PROCEDURAL STARFIELD
  // ============================================================

  function createStarfield() {
    setStatus("GENERATING STARFIELD");

    const positions = [];
    const colors = [];

    for (let i = 0; i < CONFIG.starCount; i++) {
      const radius = 1200 + random() * 2500;

      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);

      positions.push(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
      );

      const brightness = 0.5 + random() * 0.5;

      colors.push(
        brightness,
        brightness * (0.9 + random() * 0.1),
        brightness
      );
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        positions, 3
      )
    );

    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        colors, 3
      )
    );

    const stars = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 2.2,
        vertexColors: true,
        sizeAttenuation: false
      })
    );

    scene.add(stars);
  }

  // ============================================================
  // PROCEDURAL ASTEROID FIELD
  // A sparse, instanced orbital belt around Haven.
  // ============================================================

  function createAsteroidBelt() {
    const geometry = new THREE.DodecahedronGeometry(1, 0);
    const asteroidMasses = [];
    const material = new THREE.MeshStandardMaterial({
      color: 0x8a8175,
      roughness: 1,
      metalness: 0.08,
      flatShading: true,
      vertexColors: true
    });

    asteroidBelt = new THREE.InstancedMesh(
      geometry,
      material,
      CONFIG.asteroidCount
    );
    // Raycasting instanced belt rocks for mining laser
    asteroidBelt.userData.mineableBelt = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const richIds = [];

    for (let i = 0; i < CONFIG.asteroidCount; i++) {
      const angle = random() * Math.PI * 2;
      // Slightly denser inner ring + main belt so players can find rocks near Haven orbit
      const ringPick = random();
      const radius = ringPick < 0.22
        ? (165 + random() * 28)
        : (205 + (random() - 0.5) * 48);
      const vertical = (random() - 0.5) * 34;
      const size = 1.2 + random() * 5.5;
      const isRich = random() < 0.18; // ~18% gold-bearing

      dummy.position.set(
        Math.cos(angle) * radius,
        vertical,
        Math.sin(angle) * radius
      );
      dummy.rotation.set(
        random() * Math.PI,
        random() * Math.PI,
        random() * Math.PI
      );
      const sx=size*(0.7+random()*0.7),sy=size*(0.55+random()*0.8),sz=size*(0.7+random()*0.7);
      dummy.scale.set(sx,sy,sz);
      const densityKgM3=isRich ? 3200 : 2600;
      const hp = Math.max(2, Math.round(size * 1.1));
      asteroidMasses.push({
        instanceId:i,
        massKg:(4/3)*Math.PI*sx*sy*sz*densityKgM3,
        densityKgM3,
        localPosition:dummy.position.clone(),
        scale:[sx,sy,sz],
        hp: hp,
        maxHp: hp,
        ore: isRich,
        alive: true
      });
      dummy.updateMatrix();
      asteroidBelt.setMatrixAt(i, dummy.matrix);

      if (isRich) {
        // Gold-tinted rich rocks
        color.setHSL(0.12, 0.55, 0.42 + random() * 0.1);
        richIds.push(i);
      } else {
        color.setHSL(
          0.08 + random() * 0.07,
          0.12 + random() * 0.12,
          0.31 + random() * 0.22
        );
      }
      asteroidBelt.setColorAt(i, color);
    }

    asteroidBelt.instanceMatrix.needsUpdate = true;
    if (asteroidBelt.instanceColor) asteroidBelt.instanceColor.needsUpdate = true;
    asteroidBelt.userData.krAsteroidMasses=asteroidMasses;
    asteroidBelt.userData.richIds = richIds;
    asteroidBelt.userData.dummy = dummy;

    asteroidBelt.position.copy(planetCenter);
    scene.add(asteroidBelt);
  }

  function getAsteroidWorldMatrix(instanceId, outMatrix) {
    if (!asteroidBelt) return null;
    const m = outMatrix || new THREE.Matrix4();
    asteroidBelt.getMatrixAt(instanceId, m);
    // InstancedMesh local → world
    const parent = asteroidBelt.matrixWorld;
    m.premultiply(parent);
    return m;
  }

  function damageBeltAsteroid(instanceId, amount) {
    if (!asteroidBelt || !asteroidBelt.userData.krAsteroidMasses) return null;
    const rec = asteroidBelt.userData.krAsteroidMasses[instanceId];
    if (!rec || !rec.alive) return null;
    rec.hp -= amount || 1;
    const dummy = asteroidBelt.userData.dummy || new THREE.Object3D();
    const ratio = Math.max(0.12, rec.hp / Math.max(1, rec.maxHp));
    dummy.position.copy(rec.localPosition);
    // keep prior rotation approximate by reading matrix
    const tmp = new THREE.Matrix4();
    asteroidBelt.getMatrixAt(instanceId, tmp);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    tmp.decompose(pos, quat, scl);
    dummy.position.copy(pos);
    dummy.quaternion.copy(quat);
    if (rec.hp <= 0) {
      rec.alive = false;
      dummy.scale.set(0.001, 0.001, 0.001);
      dummy.updateMatrix();
      asteroidBelt.setMatrixAt(instanceId, dummy.matrix);
      asteroidBelt.instanceMatrix.needsUpdate = true;
      const yieldOre = rec.ore ? (3 + Math.floor(rec.maxHp / 2)) : (1 + Math.floor(rec.maxHp / 3));
      explorerEquipment.oreMined += yieldOre;
      explorerEquipment.hits++;
      return { destroyed: true, ore: yieldOre, rich: !!rec.ore };
    }
    dummy.scale.set(rec.scale[0] * ratio, rec.scale[1] * ratio, rec.scale[2] * ratio);
    dummy.updateMatrix();
    asteroidBelt.setMatrixAt(instanceId, dummy.matrix);
    asteroidBelt.instanceMatrix.needsUpdate = true;
    // flash richer color when hit
    if (asteroidBelt.instanceColor) {
      const c = new THREE.Color(rec.ore ? 0xffcc55 : 0xff7744);
      asteroidBelt.setColorAt(instanceId, c);
      asteroidBelt.instanceColor.needsUpdate = true;
    }
    const chipOre = rec.ore ? 2 : 1;
    explorerEquipment.oreMined += chipOre;
    explorerEquipment.hits++;
    return { destroyed: false, ore: chipOre, rich: !!rec.ore, hp: rec.hp };
  }

  function fireMiningLaser() {
    // Works on foot (EVA) OR from the ship cockpit/chase cam
    if (buggyMode || !camera || !THREE) return;
    if (onFoot && !playerAvatar) return;
    if (!onFoot && !ship) return;

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), camera);
    ray.far = 220;

    const origin = ray.ray.origin.clone();
    const direction = ray.ray.direction.clone().normalize();
    let end = origin.clone().addScaledVector(direction, 180);
    let hitColor = 0x66fff5;
    let mined = 0;
    let statusMsg = null;

    // 1) Belt asteroids (instanced)
    if (asteroidBelt) {
      asteroidBelt.updateMatrixWorld(true);
      const beltHits = ray.intersectObject(asteroidBelt, false);
      if (beltHits.length) {
        const h = beltHits[0];
        end = h.point.clone();
        const id = h.instanceId;
        if (id !== undefined && id !== null) {
          const result = damageBeltAsteroid(id, 1);
          if (result) {
            mined = result.ore;
            hitColor = result.rich ? 0xffd24a : 0xff8a40;
            statusMsg = result.destroyed
              ? ("ASTEROID DESTROYED // +" + result.ore + " ORE // TOTAL " + explorerEquipment.oreMined)
              : ("BELT MINE // +" + result.ore + " ORE // HP " + result.hp + " // TOTAL " + explorerEquipment.oreMined);
          }
        }
      }
    }

    // 2) Fall back to on-foot gun logic targets if EVA
    if (!statusMsg && onFoot) {
      // reuse existing foot mining by calling internal path
      fireRayGun();
      return;
    }

    // Draw beam (ship or EVA)
    const muzzle = (!onFoot && ship)
      ? ship.localToWorld(new THREE.Vector3(0, 0.4, -4.5))
      : (explorerEquipment.muzzle
          ? explorerEquipment.muzzle.getWorldPosition(new THREE.Vector3())
          : origin.clone());
    spawnLaserBeam(muzzle, end, hitColor, 0.55);
    explorerEquipment.shots++;
    if (statusMsg) setStatus(statusMsg);
    else setStatus("MINING LASER // NO ASTEROID IN SIGHT // FLY THE BELT");
    updateEquipmentHUD();
  }


  // ============================================================
  // HAVEN MOON
  // ============================================================

  function createMoon() {
    const orbit = new THREE.Group();
    orbit.position.copy(planetCenter);
    moonWorld = new THREE.Group();
    moonWorld.position.set(345,12,0);
    orbit.add(moonWorld);

    const radius = CONFIG.moonRadius;
    const geometry = new THREE.SphereGeometry(radius,96,64);
    const positions = geometry.attributes.position;
    const colors = [];
    const base = new THREE.Color("#aaa69a"), dark = new THREE.Color("#686c70"), pale = new THREE.Color("#c7c0ad"), color = new THREE.Color();
    for(let i=0;i<positions.count;i++){
      const n=new THREE.Vector3(positions.getX(i),positions.getY(i),positions.getZ(i)).normalize();
      const t=moonTerrainProfile(n.x,n.y,n.z), r=radius+t.elevation;
      positions.setXYZ(i,n.x*r,n.y*r,n.z*r);
      const shade=THREE.MathUtils.clamp(0.88+t.broad*0.10+t.rolling*0.055+t.fine*0.025,0.68,1.08);
      color.copy(t.crater>0.35?dark:(t.broad>0.22?pale:base)).multiplyScalar(shade);
      colors.push(color.r,color.g,color.b);
    }
    geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    {const moonTerrainMesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true}));moonTerrainMesh.userData.krTerrainMesh=true;moonWorld.add(moonTerrainMesh);}

    // Clear landing beacon; no buildings, rocks or vegetation on Luna.
    moonLandingMarker=new THREE.Group();
    const n=new THREE.Vector3(0.94,0.20,0.28).normalize(), t=moonTerrainProfile(n.x,n.y,n.z);
    moonLandingMarker.position.copy(n).multiplyScalar(radius+t.elevation+0.55);
    moonLandingMarker.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),n);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(7.5,0.32,6,48),new THREE.MeshBasicMaterial({color:0x8fe0e5,transparent:true,opacity:0.9,depthWrite:false}));
    ring.rotation.x=Math.PI/2; moonLandingMarker.add(ring);
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.16,15,6),new THREE.MeshBasicMaterial({color:0x9de8ec,transparent:true,opacity:0.58,depthWrite:false}));
    beacon.position.y=8; moonLandingMarker.add(beacon); moonWorld.add(moonLandingMarker);

    // Rehome the existing open-cockpit rover from Haven to Luna.
    if(havenBuggy){
      const oldWorld=havenBuggy.getWorldPosition(new THREE.Vector3());
      if(havenBuggy.parent)havenBuggy.parent.remove(havenBuggy);
      const rn=new THREE.Vector3(0.91,0.20,0.36).normalize(), rt=moonTerrainProfile(rn.x,rn.y,rn.z);
      havenBuggy.position.copy(rn).multiplyScalar(radius+rt.elevation+0.95);
      havenBuggy.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),rn);
      moonWorld.add(havenBuggy);
      havenBuggy.userData.species="LUNA UTILITY ROVER";
    }

    const orbitLine=new THREE.Mesh(new THREE.TorusGeometry(345,0.22,4,160),new THREE.MeshBasicMaterial({color:0x526b7b,transparent:true,opacity:0.22}));
    orbitLine.rotation.x=Math.PI/2; orbit.add(orbitLine);
    scene.add(orbit); moonOrbit=orbit;
    try { installLunaMineField(); } catch (err) { console.warn("[Kepler Reach] Luna mine install failed", err); }
  }

  // ============================================================
  // CENTRAL STAR
  // ============================================================

  // v0.4.06: home-dock landing beacon so landing assist, disembark and re-board work at the Last Stop.
  function createStationLandingMarker(parent, position, name) {
    const g = new THREE.Group();
    g.name = name; g.position.copy(position);
    const amber = new THREE.MeshBasicMaterial({ color: 0xe8b25a }), cyan = new THREE.MeshBasicMaterial({ color: 0x8fd9e7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(10, 0.34, 8, 48), amber); ring.rotation.x = Math.PI / 2; g.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(6, 0.18, 6, 40), cyan); inner.rotation.x = Math.PI / 2; g.add(inner);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 18, 8), amber); beacon.position.y = 10; g.add(beacon);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: 0xffe0a6 })); tip.position.y = 19; g.add(tip);
    g.traverse(o => { o.userData.noCameraCollision = true; });
    parent.add(g);
    return g;
  }

  function createSun() {
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(32, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffd99a
      })
    );

    sun.position.set(-500, 180, -1350);
    centralStar=sun;

    scene.add(sun);

    const light = new THREE.PointLight(
      0xffd6a0,
      1800,
      1800
    );

    light.position.copy(sun.position);

    scene.add(light);
    havenSunLight=new THREE.DirectionalLight(0xffe4bd,2.15);
    havenSunLight.position.copy(sun.position);
    havenSunLight.target.position.copy(planetCenter);
    scene.add(havenSunLight);
    scene.add(havenSunLight.target);

    // Sun glow

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(43, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffbb70,
        transparent: true,
        opacity: 0.13,
        side: THREE.BackSide,
        depthWrite: false
      })
    );

    glow.position.copy(sun.position);

    scene.add(glow);
  }

