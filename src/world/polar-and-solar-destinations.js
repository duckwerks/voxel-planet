  // ============================================================
  // HAVEN POLAR LANDMARKS // v0.3.26
  // Deterministic installations at the exact geographic poles.
  // The polar generator uses an isolated seed stream and does not
  // consume or alter the existing terrain/ecology random sequence.
  // ============================================================

  function createPolarDestinations(world) {
    const northPole = new THREE.Vector3(0, 1, 0);
    const southPole = new THREE.Vector3(0, -1, 0);
    const upAxis = new THREE.Vector3(0, 1, 0);
    const polarSeed = (CONFIG.seed ^ 0x504f4c45) >>> 0;
    let polarState = polarSeed;
    function polarRandom() {
      polarState = (polarState + 0x6D2B79F5) >>> 0;
      let t = polarState;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function makePoleSite(normal, name) {
      const terrain = terrainProfile(normal.x, normal.y, normal.z);
      const site = new THREE.Group();
      site.position.copy(normal).multiplyScalar(CONFIG.planetRadius + terrain.elevation + 0.12);
      site.quaternion.setFromUnitVectors(upAxis, normal);
      site.userData.landmark = name;
      world.add(site);
      return site;
    }
    function box(parent, w, h, d, material, x, y, z) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }
    function cylinder(parent, rt, rb, h, material, x, y, z, sides = 8) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, sides), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }
    function sphere(parent, radius, material, x, y, z, w = 1, h = 1, d = 1) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), material);
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      parent.add(mesh);
      return mesh;
    }

    // NORTH POLE: a permanent scientific navigation observatory.
    const northSite = makePoleSite(northPole, "NORTH POLE OBSERVATORY");
    northObservatoryRef=northSite;
    const northDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(12, 13, 0.7, 12),
      makeMaterial(0x718b91, { metalness: 0.42, roughness: 0.72 })
    );
    northDeck.position.y = 0.35;
    northSite.add(northDeck);
    const northDeckRing = new THREE.Mesh(
      new THREE.TorusGeometry(10.2, 0.24, 5, 32),
      new THREE.MeshBasicMaterial({ color: 0x77e8d1 })
    );
    northDeckRing.rotation.x = Math.PI / 2;
    northDeckRing.position.y = 0.78;
    northSite.add(northDeckRing);
    const observatoryMat = makeMaterial(0xc5d2c8, { metalness: 0.38, roughness: 0.58 });
    const darkMat = makeMaterial(0x344650, { metalness: 0.3, roughness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8be2df, emissive: 0x174e55, emissiveIntensity: 0.4,
      metalness: 0.42, roughness: 0.18, transparent: true, opacity: 0.78
    });
    cylinder(northSite, 2.1, 2.7, 15, observatoryMat, 0, 8, 0, 8);
    cylinder(northSite, 3.1, 3.1, 1.0, darkMat, 0, 15.4, 0, 8);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8), glassMat);
    pod.position.set(0, 18.8, 0);
    pod.scale.y = 0.72;
    northSite.add(pod);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + Math.PI / 4;
      const x = Math.cos(angle) * 7.3, z = Math.sin(angle) * 7.3;
      cylinder(northSite, 0.42, 0.58, 8.2, darkMat, x, 4.7, z, 6);
      const supportLight = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffd47e }));
      supportLight.position.set(x, 8.9, z);
      northSite.add(supportLight);
    }
    cylinder(northSite, 0.24, 0.42, 10, darkMat, 0, 27, 0, 6);
    const northBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.6, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd477 })
    );
    northBeacon.position.y = 32.5;
    northSite.add(northBeacon);
    const northLight = new THREE.PointLight(0xffcf79, 2.0, 48);
    northLight.position.set(0, 32.5, 0);
    northSite.add(northLight);
    const northSign = box(northSite, 12, 1.5, 0.35, darkMat, 0, 4.3, 9.2);
    const northLetters = box(northSite, 9.2, 0.22, 0.42, new THREE.MeshBasicMaterial({ color: 0x7dffd1 }), 0, 4.65, 9.0);
    northSite.userData.latitude = 90;
    northSite.userData.longitude = null;

    // SOUTH POLE: THE LAST CHANCE SALOON.
    // Open-front, roofless interior is deliberate: it remains visible
    // from the ground-level follow camera and is fully walk-in.
    const southSite = makePoleSite(southPole, "LEMMY'S RANCH");
    southSaloonRef=southSite;
    const wood = makeMaterial(0x8a5737, { roughness: 0.92 });
    const darkWood = makeMaterial(0x493126, { roughness: 0.9 });
    const cream = makeMaterial(0xe7cda0, { roughness: 0.84 });
    const brass = makeMaterial(0xc69a4e, { metalness: 0.62, roughness: 0.34 });
    const red = makeMaterial(0x9d463d, { roughness: 0.8 });
    const amber = new THREE.MeshBasicMaterial({ color: 0xffbd63 });
    const warmGlass = new THREE.MeshStandardMaterial({ color: 0xffbd76, emissive: 0x9a4b19, emissiveIntensity: 0.65 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(32, 0.48, 25), darkWood);
    floor.position.set(0, 0.24, -0.4);
    southSite.add(floor);
    // Rear and side walls; the broad front entrance stays open.
    box(southSite, 32, 9, 0.8, wood, 0, 4.7, -12.5);
    box(southSite, 0.8, 9, 24, wood, -15.6, 4.7, -0.3);
    box(southSite, 0.8, 9, 24, wood, 15.6, 4.7, -0.3);
    // Lower interior wainscoting and upper trim.
    box(southSite, 31.5, 1.0, 0.22, darkWood, 0, 1.0, -11.95);
    box(southSite, 31.5, 0.36, 0.42, brass, 0, 8.9, -12.0);
    box(southSite, 0.3, 0.35, 23.5, brass, -15.0, 8.9, -0.2);
    box(southSite, 0.3, 0.35, 23.5, brass, 15.0, 8.9, -0.2);
    // Front porch, saloon sign and lanterns.
    box(southSite, 21, 0.55, 4.2, wood, 0, 0.35, 13.1);
    box(southSite, 20, 1.9, 0.65, darkWood, 0, 10.2, 13.2);
    box(southSite, 16.8, 0.18, 0.82, amber, 0, 10.3, 12.82);
    for (const x of [-10.8, 10.8]) {
      box(southSite, 0.9, 9.5, 0.9, darkWood, x, 4.8, 12.2);
      const lantern = new THREE.PointLight(0xffa64e, 1.0, 19);
      lantern.position.set(x, 7.0, 11.3);
      southSite.add(lantern);
      sphere(southSite, 0.42, warmGlass, x, 7.0, 11.3, 0.8, 1.25, 0.8);
    }
    // Roof edge and exposed rafters, leaving the room open to view.
    box(southSite, 33, 0.55, 2.0, darkWood, 0, 9.55, -11.2);
    for (const x of [-14, -7, 0, 7, 14]) box(southSite, 0.28, 0.28, 23, darkWood, x, 9.1, -0.1);
    // Sign lettering represented as simple raised blockwork.
    const signGlow = new THREE.MeshBasicMaterial({ color: 0xffd078 });
    const ranchCanvas=document.createElement("canvas");ranchCanvas.width=1024;ranchCanvas.height=160;
    const ranchCtx=ranchCanvas.getContext("2d");ranchCtx.fillStyle="#ffd92f";ranchCtx.fillRect(0,0,1024,160);
    ranchCtx.strokeStyle="#a82018";ranchCtx.lineWidth=12;ranchCtx.strokeRect(8,8,1016,144);
    ranchCtx.fillStyle="#b51f18";ranchCtx.font="bold 100px Georgia";ranchCtx.textAlign="center";ranchCtx.textBaseline="middle";ranchCtx.shadowColor="#fff2a0";ranchCtx.shadowBlur=3;ranchCtx.fillText("LEMMY'S RANCH",512,82);
    const ranchTexture=new THREE.CanvasTexture(ranchCanvas);ranchTexture.colorSpace=THREE.SRGBColorSpace;
    const ranchSignFront=new THREE.Mesh(new THREE.PlaneGeometry(19.5,3.05),new THREE.MeshBasicMaterial({map:ranchTexture,side:THREE.FrontSide}));ranchSignFront.position.set(0,10.25,13.58);southSite.add(ranchSignFront);
    const ranchSignBack=new THREE.Mesh(new THREE.PlaneGeometry(19.5,3.05),new THREE.MeshBasicMaterial({map:ranchTexture,side:THREE.FrontSide}));ranchSignBack.position.set(0,10.25,12.82);ranchSignBack.rotation.y=Math.PI;southSite.add(ranchSignBack);
    for (let i = 0; i < 9; i++) box(southSite, 0.65, 0.9, 0.18, signGlow, -6.1 + i * 1.52, 10.25, 12.45);

    // Bar counter, foot rail, back-bar shelves and bottle collection.
    box(southSite, 17.5, 1.25, 1.8, wood, 0, 1.25, -7.4);
    box(southSite, 17.8, 0.22, 2.0, brass, 0, 1.98, -7.4);
    box(southSite, 16.5, 0.2, 0.18, brass, 0, 0.62, -6.2);
    box(southSite, 18, 5.4, 0.55, darkWood, 0, 5.0, -11.55);
    box(southSite, 17.5, 0.24, 0.9, wood, 0, 3.7, -10.9);
    box(southSite, 17.5, 0.24, 0.9, wood, 0, 5.7, -10.9);
    for (let i = 0; i < 13; i++) {
      const bx = -7.6 + i * 1.27;
      const bottleMat = [amber, new THREE.MeshBasicMaterial({ color: 0x70c7bb }), new THREE.MeshBasicMaterial({ color: 0xb78bd2 })][i % 3];
      cylinder(southSite, 0.22, 0.3, 1.0 + (i % 3) * 0.22, bottleMat, bx, 4.3, -10.35, 6);
      sphere(southSite, 0.19, bottleMat, bx, 4.88 + (i % 3) * 0.22, -10.35, 0.8, 0.8, 0.8);
    }
    // Bartender: recognizable head, torso, apron and arms behind the bar.
    const bartender = new THREE.Group();
    bartenderNpcRef=bartender;
    bartender.position.set(0, 0.55, -9.0);
    southSite.add(bartender);
    cylinder(bartender, 0.42, 0.52, 1.15, cream, 0, 1.45, 0, 8);
    box(bartender, 0.72, 0.72, 0.12, darkWood, 0, 1.25, -0.32);
    sphere(bartender, 0.39, cream, 0, 2.35, 0);
    cylinder(bartender, 0.48, 0.48, 0.22, darkWood, 0, 2.64, 0, 8);
    box(bartender, 0.78, 0.16, 0.5, darkWood, 0, 2.73, 0);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.48, 1.95, 0);
      cylinder(arm, 0.13, 0.16, 0.78, cream, 0, -0.34, 0, 7);
      sphere(arm, 0.16, darkWood, 0, -0.76, -0.02);
      arm.rotation.z = side * -0.18;
      bartender.add(arm);
    }

    // Raised dance stage with a small piano and two animated performers.
    box(southSite, 12.5, 0.85, 5.8, darkWood, -8.4, 0.55, 3.2);
    box(southSite, 12.1, 0.18, 5.4, red, -8.4, 1.05, 3.2);
    box(southSite, 5.0, 1.4, 1.6, darkWood, -12.0, 1.95, 1.5);
    for (let i = 0; i < 7; i++) {
      const key = box(southSite, 0.48, 0.12, 0.7, cream, -14.0 + i * 0.62, 2.72, 0.62);
      key.rotation.y = 0;
    }
    const performerMats = [
      { dress: makeMaterial(0xd96c73, { roughness: 0.78 }), top: cream },
      { dress: makeMaterial(0x6c9e9c, { roughness: 0.78 }), top: makeMaterial(0xe7d5b8) }
    ];
    const dancerSpots=[-12.2,-9.2,-6.2,-3.2,-0.2];
    for (let i = 0; i < 5; i++) {
      const dancer = new THREE.Group();
      dancer.position.set(dancerSpots[i],1.16,4.1);
      southSite.add(dancer);
      dancer.userData.npcName=["Mabel","Ruby","Dottie","June","Pearl"][i];
      cylinder(dancer, 0.34, 0.72, 0.92, performerMats[i%2].dress, 0, 0.5, 0, 8);
      cylinder(dancer, 0.42, 0.38, 0.16, brass, 0, 0.12, 0, 8);
      cylinder(dancer, 0.34, 0.27, 0.82, performerMats[i%2].top, 0, 1.34, 0, 8);
      sphere(dancer, 0.31, cream, 0, 2.0, 0);
      sphere(dancer, 0.33, darkWood, 0, 2.23, 0, 1.12, 0.38, 1.0);
      const arms = [];
      for (const side of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(side * 0.34, 1.68, 0);
        cylinder(arm, 0.1, 0.13, 0.76, cream, 0, -0.34, 0, 6);
        sphere(arm, 0.12, cream, 0, -0.75, 0);
        dancer.add(arm);
        arms.push({ pivot: arm, side });
      }
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 8), darkWood);
      hat.position.y = 2.45;
      dancer.add(hat);
      saloonDancers.push({ group: dancer, arms, phase: i * Math.PI });
    }

    // Tables, stools and warm hanging lights. All props are fixed by
    // the polar landmark design and the same Haven world seed.
    const tablePositions = [[6, 3], [10, -2], [1, 6], [-1, -3]];
    for (let i = 0; i < tablePositions.length; i++) {
      const [x, z] = tablePositions[i];
      cylinder(southSite, 1.35, 1.45, 0.22, wood, x, 1.55, z, 10);
      cylinder(southSite, 0.2, 0.32, 1.35, darkWood, x, 0.78, z, 8);
      for (let j = 0; j < 3; j++) {
        const angle = j * Math.PI * 2 / 3;
        const sx = x + Math.cos(angle) * 2.0, sz = z + Math.sin(angle) * 2.0;
        cylinder(southSite, 0.72, 0.72, 0.22, red, sx, 0.85, sz, 8);
        cylinder(southSite, 0.13, 0.17, 0.75, darkWood, sx, 0.42, sz, 6);
      }
      cylinder(southSite, 0.12, 0.12, 0.9, brass, x, 2.1, z, 6);
      sphere(southSite, 0.25, amber, x, 2.62, z, 1.1, 1.25, 1.1);
    }
    // A small piano-side lantern and decorative wanted-board style sign.
    box(southSite, 4.2, 3.2, 0.28, darkWood, 11.0, 4.1, -11.85);
    box(southSite, 3.2, 1.6, 0.12, cream, 11.0, 4.1, -11.62);
    for (let i = 0; i < 5; i++) {
      box(southSite, 0.16, 1.0, 0.18, red, 9.8 + i * 0.6, 4.1, -11.5);
    }
    const saloonLamp = new THREE.PointLight(0xffa65f, 1.8, 34);
    saloonLamp.position.set(0, 7.5, 0);
    southSite.add(saloonLamp);
    southSite.userData.latitude = -90;
    southSite.userData.longitude = null;
    southSite.userData.seed = polarSeed;
    northSite.userData.seed = polarSeed;
  }

  function updateLastStopPerformers(time){
    if(!lastStopDinerRef||!lastStopDinerRef.userData.npcs)return;
    const clovs=lastStopDinerRef.userData.npcs.clovs,phase=time*.0028;
    if(clovs){clovs.rotation.y=Math.sin(phase*.48)*.34;clovs.position.y=5.75+Math.abs(Math.sin(phase))*.13;for(const item of clovs.userData.danceArms||[]){item.arm.rotation.z=item.side*(.28+Math.sin(phase*1.65+item.side)*.52);item.arm.rotation.x=Math.sin(phase+item.side)*.24;}}
    const door=lastStopDinerRef.userData.entryDoor;
    if(door&&door.userData.leftPanel&&playerAvatar){
      const local=lastStopDinerRef.worldToLocal(playerAvatar.position.clone());
      const shouldOpen=local.x>32&&Math.abs(local.z)<7.5;
      door.userData.openAmount=THREE.MathUtils.lerp(door.userData.openAmount,shouldOpen?1:0,.18);
      const slide=2.15*door.userData.openAmount;
      door.userData.leftPanel.position.z=-1.01-slide;
      door.userData.rightPanel.position.z=1.01+slide;
    }
    const dock=lastStopDinerRef.userData.dockScene;
    if(dock&&dock.userData){
      dock.userData.patrons.forEach(p=>{p.rotation.y=Math.sin(phase*.35+p.userData.phase)*.09;});
      // Mia walks a compact loop inside her cell, clear of the bed and plumbing.
      const mia=dock.userData.mia,walk=phase*.42;
      if(!characterAIHeld("mia")){mia.position.set(Math.sin(walk)*1.35,.35,1.25+Math.cos(walk)*1.45);
      mia.rotation.y=Math.atan2(Math.cos(walk)*1.35,-Math.sin(walk)*1.45);}
      // Benis patrols a rounded rectangular circuit around the outside of the jail.
      const patrol=phase*.24;
      if(!characterAIHeld("benis")){dock.userData.benis.position.set(58+9.4*Math.cos(patrol),5.58,-25+8.2*Math.sin(patrol));
      dock.userData.benis.rotation.y=Math.atan2(8.2*Math.cos(patrol),-9.4*Math.sin(patrol));}
      dock.userData.owner.rotation.y=Math.PI/2+Math.sin(phase*.3)*.1;
      dock.userData.woman.rotation.y=-Math.PI/2+Math.sin(phase*.27)*.12;
    }
  }

  function updateSolarCommonsLife(time){
    if(!solarHabitatStation||!solarHabitatStation.userData.biosphere)return;
    const life=solarHabitatStation.userData.biosphere,seconds=time*.001;
    for(const plant of life.plants){
      if(plant.kind==='tree')plant.group.rotation.z=Math.sin(seconds*.42+plant.phase)*.025;
      else plant.group.rotation.z=Math.sin(seconds*1.25+plant.phase)*.09;
    }
    for(const animal of life.animals){
      const p=seconds*(animal.kind==='glider'?.22:.12)+animal.phase;
      const radius=animal.kind==='glider'?5:2.3;
      animal.group.position.x=animal.x+Math.sin(p)*radius;
      animal.group.position.z=animal.z+Math.cos(p*.83)*radius;
      animal.group.rotation.y=Math.atan2(Math.cos(p)*radius,-Math.sin(p*.83)*radius);
      animal.group.position.y=.1+(animal.kind==='glider'?1.8+Math.sin(seconds*1.6+animal.phase)*.45:Math.abs(Math.sin(seconds*2.1+animal.phase))*(animal.kind==='hopper'?.48:.08));
      for(const leg of animal.legs)leg.mesh.rotation.x=Math.sin(seconds*3.2+leg.phase+animal.phase)*.24;
    }
    const visitorWorld=playerAvatar.getWorldPosition(new THREE.Vector3());
    for(const npc of life.npcs){
      const p=seconds*.16+npc.phase,interacting=!!npc.visitorNearby;
      if(!interacting){
        npc.group.position.x=npc.homeX+Math.sin(p)*1.25;
        npc.group.position.z=npc.homeZ+Math.cos(p*.8)*.9;
        npc.group.rotation.y=Math.atan2(Math.cos(p)*1.25,-Math.sin(p*.8)*.9);
      }else{
        const localVisitor=npc.group.parent.worldToLocal(visitorWorld.clone());
        npc.group.rotation.y=Math.atan2(localVisitor.x-npc.group.position.x,localVisitor.z-npc.group.position.z);
      }
      npc.group.position.y=Math.abs(Math.sin(seconds*1.8+npc.phase))*.035;
      const work=seconds*.72+npc.phase,reach=Math.sin(work),idle=Math.sin(work*.53);
      // Nearby visitors briefly interrupt wandering. Staff turn toward the
      // visitor and switch to a role-appropriate response; this is shared by
      // the player's proximity and the same resident selected by talk_nearest.
      if(npc.name==="RHEA"){
        npc.activity=interacting?"assisting-visitor":"tending-plants";
        npc.armPivots[0].pivot.rotation.set(-.38+reach*.16,0,-.42+Math.max(0,reach)*.2);
        npc.armPivots[1].pivot.rotation.set(interacting?-.3:-.62+Math.max(0,reach)*.18,0,interacting?.18:.34+idle*.08);
        npc.head.rotation.x=interacting?-.04:-.12+Math.max(0,reach)*.12;
      }else if(npc.name==="ORIN"){
        npc.activity=interacting?"assisting-visitor":"observing-wildlife";
        npc.armPivots[0].pivot.rotation.set(-.24+idle*.08,0,interacting?-.34:-.22);
        npc.armPivots[1].pivot.rotation.set(-.24-idle*.08,0,interacting?.34:.22);
        npc.head.rotation.x=interacting?-.02:-.08+Math.sin(work*.65)*.07;
      }else{
        npc.activity=interacting?"greeting-visitor":"welcoming-visitors";
        const wave=Math.max(0,Math.sin(work*.8));
        npc.armPivots[0].pivot.rotation.set(-.16,0,-.18);
        npc.armPivots[1].pivot.rotation.set(-.48+wave*.12,0,interacting?.18-wave*.9:.18-wave*.72);
        npc.head.rotation.x=-.04+Math.sin(work*.8)*.035;
      }
      npc.group.userData.krActivity={role:npc.activity,task:npc.name==="RHEA"?"botany":npc.name==="ORIN"?"wildlife-care":"visitor-services",visitorNearby:interacting,updatedAtSeconds:Number(seconds.toFixed(2))};
    }
  }

  function constrainSolarDomeFlight(fromWorld,toWorld){
    return resolveWorldBoundaries(fromWorld,toWorld);
  }

  function updateSaloonPerformers(time) {
    const seconds = time * 0.001;
    for (const dancer of saloonDancers) {
      const phase = seconds * 2.4 + dancer.phase;
      dancer.group.rotation.y = Math.sin(phase * 0.55) * 0.28;
      dancer.group.position.y = 1.16 + Math.abs(Math.sin(phase)) * 0.16;
      for (const arm of dancer.arms) {
        arm.pivot.rotation.z = arm.side * (0.48 + Math.sin(phase * 1.7 + arm.side) * 0.32);
        arm.pivot.rotation.x = Math.sin(phase + arm.side) * 0.2;
      }
    }
  }



