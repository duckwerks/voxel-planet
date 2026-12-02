  // ============================================================
  // HAVEN SETTLEMENT DISTRICT // v0.3.08
  // Seeded architectural language, surface-following props,
  // pedestrian walkways, settlement gate and outdoor cinema.
  // ============================================================


  // ============================================================
  // ECOLOGY RESOURCE REGISTRY // v0.6.37
  // Harvestable flora are first-class One World entities.
  // Inventory and depletion persist for this running session.
  // ============================================================
  const ecologyResourceNodes = new Map();
  const ecologyResourceInventory = new Map();
  function ecologyResourceInventorySnapshot() {
    return Array.from(ecologyResourceInventory, ([resource, amount]) => ({ resource, amount }));
  }
  function ecologyResourceSnapshot() {
    const active = [];
    for (const [id, record] of ecologyResourceNodes) {
      const entity = WorldService.getEntity(id);
      if (entity) active.push({ id, resource: record.resource, label: record.label, yield: record.yield, position: entity.transform && entity.transform.position, depleted:false, regrowthHours:0 });
      else if(record.depleted)active.push({id,resource:record.resource,label:record.label,yield:record.yield,depleted:true,regrowthHours:Number(record.regrowthHours.toFixed(2)),regrowthThresholdHours:record.regrowthThresholdHours,regionId:record.regionId});
    }
    return { schema: "kepler-ecology-resources/1", activeCount: active.length, inventory: ecologyResourceInventorySnapshot(), nodes: active };
  }
  function harvestEcologyResource(id, options = {}) {
    const key = String(id || "");
    const record = ecologyResourceNodes.get(key);
    if (!record) return { ok: false, reason: "NOT_AVAILABLE" };
    const entity = WorldService.getEntity(key);
    if (!entity || !entity.transform || !entity.transform.position) return { ok: false, reason: "NOT_AVAILABLE" };
    const actor = worldVector(options.position);
    if (!actor) return { ok: false, reason: "ACTOR_POSITION_REQUIRED" };
    const p = entity.transform.position;
    const distance = Math.hypot(actor[0]-p[0], actor[1]-p[1], actor[2]-p[2]);
    const maxDistance = Math.max(1, Math.min(8, Number(options.maxDistance) || 3.8));
    if (distance > maxDistance) return { ok: false, reason: "TOO_FAR", distance: Number(distance.toFixed(2)), maxDistance };
    // Harvest quantity reflects the latest explicit regional ecology state.
    // Before a region has been simulated, retain the original authored yield.
    const ecologicalState=typeof planetaryEcologyRegions!=="undefined"?planetaryEcologyRegions.get(record.regionId):null;
    const ecologicalCondition=ecologicalState?THREE.MathUtils.clamp(
      THREE.MathUtils.clamp(Number(ecologicalState.ecologicalHealth)||0,0,1)*0.7+
      THREE.MathUtils.clamp(Number(ecologicalState.soilNutrients)||0,0,1)*0.3,0,1
    ):null;
    const yieldFactor=ecologicalCondition===null?1:0.85+ecologicalCondition*0.5;
    const amount=Math.max(1,Math.round(record.yield*yieldFactor));
    const bonusAmount=Math.max(0,amount-record.yield);
    ecologyResourceInventory.set(record.resource, (ecologyResourceInventory.get(record.resource) || 0) + amount);
    if (record.object.parent) record.object.parent.remove(record.object);
    WorldService.removeEntity(key);
    record.depleted=true;
    record.regrowthHours=0;
    return { ok: true, id: key, resource: record.resource, label: record.label, amount, baseAmount:record.yield, bonusAmount, ecologicalCondition:ecologicalCondition===null?null:Number(ecologicalCondition.toFixed(3)), yieldFactor:Number(yieldFactor.toFixed(3)), yieldModel:"regional ecological health and soil nutrients can add a bounded harvest bonus; no simulated regional state preserves the original yield", inventory: ecologyResourceInventorySnapshot() };
  }
  function createHavenResourceNodes(district, up, east, north, placementZones=[]) {
    const rand = seededRandom((CONFIG.seed ^ 0x48525637) >>> 0);
    const types = [
      { resource: "medicinal-herb", label: "Silverleaf Herb", color: 0x8fc77c, accent: 0xd7e8a0, yield: 1, shape: "herb" },
      { resource: "wild-berries", label: "Haven Berries", color: 0x477e54, accent: 0xc94c70, yield: 2, shape: "berry" },
      { resource: "tree-resin", label: "Resin Pine", color: 0x47764c, accent: 0xd9ad58, yield: 1, shape: "resin" }
    ];
    const upAxis = new THREE.Vector3(0,1,0);
    let created = 0;
    for (let i=0; i<36; i++) {
      const type = types[i % types.length];
      const angle = rand() * Math.PI * 2;
      const radius = 13 + rand() * 43;
      const tangent = east.clone().multiplyScalar(Math.cos(angle)*radius).addScaledVector(north,Math.sin(angle)*radius);
      const normal = up.clone().addScaledVector(tangent,1/CONFIG.planetRadius).normalize();
      const terrain = terrainProfile(normal.x,normal.y,normal.z);
      if (!terrain.land) continue;
      const candidatePosition = normal.clone().multiplyScalar(CONFIG.planetRadius + terrain.elevation + 0.12);
      if (!ecologyPlacementIsClear(candidatePosition, placementZones, 1.2)) continue;
      const node = new THREE.Group();
      node.name = "HAVEN_RESOURCE_" + String(i+1).padStart(3,"0");
      node.position.copy(normal).multiplyScalar(CONFIG.planetRadius + terrain.elevation + 0.12);
      node.quaternion.setFromUnitVectors(upAxis,normal);
      node.userData.krEnvironmentalResource = { resource:type.resource, yield:type.yield, harvestable:true };
      const stemMat = new THREE.MeshStandardMaterial({color:0x6d8c4b,roughness:1});
      const leafMat = new THREE.MeshStandardMaterial({color:type.color,roughness:0.95,flatShading:true});
      const accentMat = new THREE.MeshStandardMaterial({color:type.accent,roughness:0.8});
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.075,0.62,5),stemMat);
      stem.position.y=0.31; node.add(stem);
      if(type.shape==="herb") {
        for(let k=0;k<5;k++){
          const leaf=new THREE.Mesh(new THREE.SphereGeometry(0.19,7,5),leafMat);
          const a=k*Math.PI*2/5;leaf.scale.set(1.5,0.45,0.72);leaf.position.set(Math.cos(a)*0.18,0.28+k*0.035,Math.sin(a)*0.18);leaf.rotation.y=a;node.add(leaf);
        }
        const flower=new THREE.Mesh(new THREE.SphereGeometry(0.12,7,5),accentMat);flower.position.y=0.68;node.add(flower);
      } else if(type.shape==="berry") {
        const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(0.38,1),leafMat);crown.position.y=0.46;crown.scale.set(1.2,0.65,1);node.add(crown);
        for(let k=0;k<5;k++){const berry=new THREE.Mesh(new THREE.SphereGeometry(0.105,7,5),accentMat);const a=k*Math.PI*2/5;berry.position.set(Math.cos(a)*0.34,0.42+(k%2)*0.18,Math.sin(a)*0.34);node.add(berry);}
      } else {
        const crown=new THREE.Mesh(new THREE.ConeGeometry(0.48,0.9,6),leafMat);crown.position.y=0.82;node.add(crown);
        const resin=new THREE.Mesh(new THREE.SphereGeometry(0.12,7,5),accentMat);resin.position.set(0.22,0.56,0.12);node.add(resin);
      }
      node.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      district.add(node);
      const id="haven-resource-"+String(i+1).padStart(3,"0");
      const record={id,resource:type.resource,label:type.label,yield:type.yield,object:node,parent:district,regionId:PlanetaryEcologyService.regionIdentity("haven",normal),depleted:false,regrowthHours:0,regrowthThresholdHours:type.resource==="wild-berries"?24:(type.resource==="medicinal-herb"?36:72),registration:{id,kind:"ecology-resource",name:type.label,tags:["ecology","resource","interactable","harvestable"],persistence:"session",material:"living-plant",metadata:{resource:type.resource,yield:type.yield,harvestRangeM:3.8,biome:"haven-coastal-highlands"}}};
      ecologyResourceNodes.set(id,record);
      placementZones.push({kind:"ecology-resource",center:candidatePosition.clone(),radius:1.8,id});
      WorldService.registerEntity(node,{...record.registration,state:{harvestable:true,depleted:false,regrowthHours:0}});
      created++;
    }
    return created;
  }

  function createHavenSettlement(world) {
    const anchorLon = 0.08;
    const anchorLat = 0.12;
    const up = new THREE.Vector3(
      Math.cos(anchorLat) * Math.cos(anchorLon),
      Math.sin(anchorLat),
      Math.cos(anchorLat) * Math.sin(anchorLon)
    ).normalize();
    const east = new THREE.Vector3(0, 1, 0).cross(up).normalize();
    const north = up.clone().cross(east).normalize();
    havenEast = east.clone();
    havenNorth = north.clone();
    havenUp = up.clone();
    const district = new THREE.Group();
    world.add(district);

    // Stable planet identity. Future flora/fauna generators can use
    // independent streams derived from this value without changing
    // the existing terrain or settlement random sequence.
    const ecologySeed = (CONFIG.seed ^ 0x48415645) >>> 0;
    function ecologyRandom(stream) {
      let state = (ecologySeed ^ stream) >>> 0;
      return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const plantRandom = ecologyRandom(0x504c414e);
    const propRandom = ecologyRandom(0x50524f50);
    const floraRandom = ecologyRandom(0x464c4f52);
    const faunaRandom = ecologyRandom(0x4641554e);
    FaunaWorldPublicationService.clear(ambientFauna);
    ambientFauna.length = 0;
    faunaReleased = false; faunaReleaseTime = 0; habitatGateOpen = false; habitatGateLeaves.length = 0;

    const mat = {
      path: makeMaterial(0xd7c7a3, { roughness: 0.94, metalness: 0.02 }),
      pathEdge: makeMaterial(0x4b8588, { roughness: 0.8, metalness: 0.16 }),
      coral: makeMaterial(0xe87965, { roughness: 0.78 }),
      turquoise: makeMaterial(0x42b9b0, { roughness: 0.62, metalness: 0.12 }),
      lilac: makeMaterial(0xa58bc7, { roughness: 0.76 }),
      cream: makeMaterial(0xf0d9a5, { roughness: 0.8 }),
      dark: makeMaterial(0x34434a, { roughness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x8ce5dc, emissive: 0x286f75, emissiveIntensity: 0.34,
        metalness: 0.35, roughness: 0.24, transparent: true, opacity: 0.86
      }),
      neonPink: new THREE.MeshBasicMaterial({ color: 0xff6b9c }),
      neonMint: new THREE.MeshBasicMaterial({ color: 0x7dffd1 }),
      leaf: [0x70c98b, 0x9bd46f, 0x55bcb0, 0xd18b9b].map(c =>
        makeMaterial(c, { roughness: 0.96 })
      )
    };

    const upAxis = new THREE.Vector3(0, 1, 0);
    function surfaceFrame(x, z, heightOffset = 0) {
      const offset = east.clone().multiplyScalar(x).addScaledVector(north, z);
      const normal = up.clone().addScaledVector(offset, 1 / CONFIG.planetRadius).normalize();
      const ground = terrainProfile(normal.x, normal.y, normal.z).elevation;
      const position = normal.clone().multiplyScalar(
        CONFIG.planetRadius + ground + heightOffset
      );
      const q = new THREE.Quaternion().setFromUnitVectors(upAxis, normal);
      return { position, normal, q };
    }
    function place(mesh, x, z, y = 0, yaw = 0) {
      const frame = surfaceFrame(x, z, y);
      mesh.position.copy(frame.position);
      mesh.quaternion.copy(frame.q);
      if (yaw) mesh.rotateY(yaw);
      district.add(mesh);
      return mesh;
    }
    function box(w, h, d, material, x, z, y = h / 2, yaw = 0) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      if(h>=0.72)mesh.userData.krSolidCollider=true;
      return place(mesh, x, z, y, yaw);
    }
    function cylinder(radiusTop, radiusBottom, height, material, x, z, y, sides = 8) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides),
        material
      );
      if(height>=1.25)mesh.userData.krSolidCollider=true;
      return place(mesh, x, z, y, 0);
    }

    // A broad pedestrian promenade leaves the landing pad and leads
    // through the settlement gate toward the outdoor cinema.
    for (let i = 0; i < 0; i++) {
      const x = 12 + i * 5.5;
      box(5.3, 0.42, 7.2, mat.path, x, 0, 0.35);
      box(5.3, 0.16, 0.34, mat.pathEdge, x, -3.75, 0.43);
      box(5.3, 0.16, 0.34, mat.pathEdge, x, 3.75, 0.43);
    }

    // Two walk-up storefronts beside the promenade.
    function createShopBillboard(name,x,z,accent){
      const frame=surfaceFrame(x,z,0),shop=new THREE.Group();
      shop.userData.krSolidRoot=true;shop.position.copy(frame.position);shop.quaternion.copy(frame.q);district.add(shop);
      const body=new THREE.Mesh(new THREE.BoxGeometry(9,3.4,6),makeMaterial(accent,{roughness:0.82}));body.position.set(0,1.7,0);shop.add(body);
      const roof=new THREE.Mesh(new THREE.BoxGeometry(10,0.42,6.8),makeMaterial(0x39434a));roof.position.set(0,3.55,0);roof.userData.krWalkableSurface="shop-roof-"+name.toLowerCase().replace(/[^a-z0-9]+/g,"-");shop.add(roof);
      const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=300;
      const ctx=canvas.getContext("2d");ctx.fillStyle="#ffd92f";ctx.fillRect(0,0,1200,300);
      ctx.strokeStyle="#a82018";ctx.lineWidth=18;ctx.strokeRect(12,12,1176,276);
      ctx.fillStyle="#b51f18";ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="900 104px Georgia";ctx.shadowColor="#fff2a0";ctx.shadowBlur=4;ctx.fillText(name,600,150,1100);
      const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
      const boardFront=new THREE.Mesh(new THREE.PlaneGeometry(10.5,2.65),new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide}));boardFront.position.set(0,5.45,3.16);shop.add(boardFront);
      const boardBack=new THREE.Mesh(new THREE.PlaneGeometry(10.5,2.65),new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide}));boardBack.position.set(0,5.45,-3.16);boardBack.rotation.y=Math.PI;shop.add(boardBack);
      const postMat=makeMaterial(0x6a4931);
      for(const px of [-4.8,4.8]){const post=new THREE.Mesh(new THREE.BoxGeometry(0.35,2.5,0.35),postMat);post.position.set(px,4.55,3.05);shop.add(post);}
      return shop;
    }
    moonRxRef=createShopBillboard("MOON MAN'S RX",78,34,0x55a99c);
    sanchosArmoryRef=createShopBillboard("SANCHO'S ARMORY",78,-34,0xb75a42);

    // Whizz's Dance House: open-front walk-in club, with DJ, dance floor, space chickens and watermelons.
    const df=surfaceFrame(22,-34,0),club=new THREE.Group();club.userData.krSolidRoot=true;club.position.copy(df.position);club.quaternion.copy(df.q);district.add(club);whizzDanceRef=club;
    const purple=makeMaterial(0x59416f,{roughness:.84}),gold=makeMaterial(0xffd45d,{metalness:.25,roughness:.5});
    const fl=new THREE.Mesh(new THREE.BoxGeometry(22,.55,17),makeMaterial(0x342b4d));fl.position.set(0,.28,0);fl.userData.krWalkableSurface="whizz-dance-floor";club.add(fl);
    for(let x=0;x<6;x++)for(let z=0;z<4;z++){const tile=new THREE.Mesh(new THREE.BoxGeometry(3.35,.08,3.35),makeMaterial([0x36bdb2,0xe66e9b,0xe8bd55,0x8d72c8][(x+z)%4]));tile.position.set(-8.35+x*3.34,.61,-5.1+z*3.35);club.add(tile);}
    const rear=new THREE.Mesh(new THREE.BoxGeometry(22,8,.7),purple);rear.position.set(0,4,-8.2);club.add(rear);
    for(const side of [-1,1]){const w=new THREE.Mesh(new THREE.BoxGeometry(.7,8,17),purple);w.position.set(side*10.65,4,0);club.add(w);const strip=new THREE.Mesh(new THREE.BoxGeometry(.18,6.8,.22),new THREE.MeshBasicMaterial({color:side<0?0x53f0dc:0xff62ad}));strip.position.set(side*10.22,4.2,0);club.add(strip);}
    const roof=new THREE.Mesh(new THREE.BoxGeometry(23,.75,18),makeMaterial(0x343044));roof.position.set(0,8.25,0);roof.userData.krWalkableSurface="whizz-dance-house-roof";club.add(roof);
    const booth=new THREE.Mesh(new THREE.BoxGeometry(8,1.6,2.3),makeMaterial(0x263b50));booth.position.set(0,1.25,-6.35);club.add(booth);const deck=new THREE.Mesh(new THREE.BoxGeometry(6.8,.16,1.7),gold);deck.position.set(0,2.12,-6.35);club.add(deck);
    for(const x of [-2.1,2.1]){const platter=new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,.12,16),new THREE.MeshBasicMaterial({color:0x23232b}));platter.position.set(x,2.28,-6.35);club.add(platter);}
    const djHead=new THREE.Mesh(new THREE.SphereGeometry(.62,10,8),makeMaterial(0x9c6848));djHead.position.set(0,3.35,-6.5);club.add(djHead);const djBody=new THREE.Mesh(new THREE.BoxGeometry(1.35,1.75,.8),makeMaterial(0x4cb8ae));djBody.position.set(0,2.05,-6.5);club.add(djBody);
    for(let i=0;i<4;i++){const lamp=new THREE.PointLight([0xff4f9a,0x4cebd8,0xffd45d,0x9c78ff][i],1.8,22);lamp.position.set((i-1.5)*5,6.8,2);club.add(lamp);}
    for(let i=0;i<3;i++){const bird=new THREE.Group();bird.position.set(-5+i*5,.8,1.5+(i%2)*2);club.add(bird);const plumage=makeMaterial([0xf3e8c5,0xb9d8d1,0xf0b7a0][i]);const body=new THREE.Mesh(new THREE.SphereGeometry(.78,9,7),plumage);body.scale.set(1.15,.82,.9);bird.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.43,9,7),plumage);head.position.set(.42,.58,.08);bird.add(head);const beak=new THREE.Mesh(new THREE.ConeGeometry(.19,.48,5),makeMaterial(0xe5a53b));beak.rotation.z=-Math.PI/2;beak.position.set(.83,.52,.08);bird.add(beak);const comb=new THREE.Mesh(new THREE.ConeGeometry(.2,.42,5),makeMaterial(0xd94d55));comb.position.set(.35,1,.08);bird.add(comb);}
    for(const [x,z,sc] of [[-8,5,1],[8,5,.9],[-7,-5,.72],[7,-5,.78]]){const melon=new THREE.Mesh(new THREE.SphereGeometry(.85,12,9),makeMaterial(0x318e55));melon.scale.set(sc,sc*.78,sc);melon.position.set(x,.95*sc,z);club.add(melon);for(let k=0;k<5;k++){const stripe=new THREE.Mesh(new THREE.TorusGeometry(.82*sc,.035*sc,4,16),new THREE.MeshBasicMaterial({color:0x174c35}));stripe.rotation.y=k*Math.PI/5;stripe.position.copy(melon.position);stripe.scale.set(1,.78,1);club.add(stripe);}}
    const signCanvas=document.createElement("canvas");signCanvas.width=1200;signCanvas.height=300;const signCtx=signCanvas.getContext("2d");signCtx.fillStyle="#ffd92f";signCtx.fillRect(0,0,1200,300);signCtx.strokeStyle="#a82018";signCtx.lineWidth=18;signCtx.strokeRect(12,12,1176,276);signCtx.fillStyle="#b51f18";signCtx.font="900 94px Georgia";signCtx.textAlign="center";signCtx.textBaseline="middle";signCtx.fillText("WHIZZ'S DANCE HOUSE",600,150,1120);const signTex=new THREE.CanvasTexture(signCanvas);signTex.colorSpace=THREE.SRGBColorSpace;
    const signA=new THREE.Mesh(new THREE.PlaneGeometry(21,3.8),new THREE.MeshBasicMaterial({map:signTex,side:THREE.FrontSide}));signA.position.set(0,10.7,8.9);club.add(signA);const signB=new THREE.Mesh(new THREE.PlaneGeometry(21,3.8),new THREE.MeshBasicMaterial({map:signTex,side:THREE.FrontSide}));signB.position.set(0,10.7,-8.9);signB.rotation.y=Math.PI;club.add(signB);

    // Smaller side paths and illuminated guide studs.
    for (let side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        box(5.2, 0.3, 4.4, mat.path, 29 + i * 4.8, side * 13, 0.25);
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = 13 + i * 5.1;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 5), mat.neonMint);
      place(stud, x, -4.25, 0.55);
      const lamp = new THREE.PointLight(0x72e9c8, 0.45, 8);
      lamp.position.copy(stud.position).addScaledVector(surfaceFrame(x, -4.25).normal, 1.1);
      district.add(lamp);
    }

    // Settlement entrance: colorful retro-futurist gate and sign.
    box(2.2, 8, 2.2, mat.turquoise, 34, -6, 4);
    box(2.2, 8, 2.2, mat.coral, 34, 6, 4);
    box(15, 1.7, 2.4, mat.cream, 34, 0, 8.3);
    box(12.8, 0.34, 0.28, mat.neonPink, 34, -1.28, 8.2);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.1, 0.22), mat.dark);
    place(sign, 34, 0, 8.4);
    const signGlow = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.16, 0.25), mat.neonMint);
    place(signGlow, 34, 0, 8.98);

    // WESTERN TOWN GRID: straight streets, rectangular blocks and sidewalks.
    const streetMat=makeMaterial(0x706d66,{roughness:.98}),curbMat=makeMaterial(0xc2b18e,{roughness:.92}),stripeMat=new THREE.MeshBasicMaterial({color:0xe6d3a8});
    // Short sections follow the planet's curvature. Long tangent slabs
    // intersected the terrain at their ends and looked like black fragments.
    for(const x of [5,40,75,110]){
      for(let z=-52;z<=52;z+=8){
        box(7.2,.20,8.35,streetMat,x,z,.18);
        box(.48,.34,8.35,curbMat,x-3.82,z,.25);
        box(.48,.34,8.35,curbMat,x+3.82,z,.25);
      }
      for(const z of [-48,-32,-16,0,16,32,48])box(.16,.035,1.1,stripeMat,x,z,.31);
    }
    for(const z of [-52,-17.5,17.5,52]){
      for(let x=0;x<=110;x+=8){
        box(8.35,.20,7.2,streetMat,x,z,.18);
        box(8.35,.34,.48,curbMat,x,z-3.82,.25);
        box(8.35,.34,.48,curbMat,x,z+3.82,.25);
      }
      for(let x=0;x<=110;x+=12)box(1.1,.035,.16,stripeMat,x,z,.31);
    }
    for(const x of [22,57,92])for(const z of [-35,0,35]){
      cylinder(.10,.15,5.4,mat.dark,x,z,2.7,7);
      cylinder(.42,.48,.18,mat.cream,x,z,5.45,8);
      const lamp=new THREE.PointLight(0xffd18b,.55,13);lamp.position.copy(surfaceFrame(x,z,5.8).position);district.add(lamp);
    }

    // Three recognizable modular buildings around a small plaza.
    const buildingSpecs = []; // Legacy generic blocks replaced by planned Western storefronts.
    for (const b of buildingSpecs) {
      box(b.w, b.h, b.d, b.body, b.x, b.z, b.h / 2 + 0.15);
      box(b.w + 1.2, 0.9, b.d + 1.2, b.roof, b.x, b.z, b.h + 0.65);
      box(b.w * 0.48, b.h * 0.42, 0.32, mat.glass, b.x, b.z - b.d / 2 - 0.18, b.h * 0.56);
      box(2.4, 3.6, 0.36, mat.dark, b.x, b.z + b.d / 2 + 0.2, 1.9);
      // Recessed entry canopy, lit threshold and side-facing signage.
      box(4.8, 0.34, 3.0, b.roof, b.x, b.z + b.d / 2 + 1.8, 4.0);
      box(3.0, 0.18, 0.24, mat.neonMint, b.x, b.z + b.d / 2 + 2.0, 2.1);
      box(0.38, 2.5, 0.22, mat.neonPink, b.x - 1.45, b.z + b.d / 2 + 0.28, 2.0);
      box(0.38, 2.5, 0.22, mat.neonPink, b.x + 1.45, b.z + b.d / 2 + 0.28, 2.0);
      cylinder(0.42, 0.42, 1.1, mat.neonPink, b.x - b.w * 0.32, b.z - b.d / 2 - 0.3, b.h + 0.7, 8);
      const entryGlow = new THREE.PointLight(0x74f0cf, 0.65, 13);
      entryGlow.position.copy(surfaceFrame(b.x, b.z + b.d / 2 + 2.4, 2.6).position);
      district.add(entryGlow);


    }

    // Central plaza: a circular gathering court with a tiered fountain.
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 0.48, 20), mat.path);
    place(plaza, 55, 0, 0.28);
    const plazaRing = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.22, 5, 32), mat.neonPink);
    place(plazaRing, 55, 0, 0.65);
    cylinder(2.4, 3.0, 1.2, mat.turquoise, 55, 0, 1.0, 10);
    cylinder(1.25, 1.7, 0.9, mat.cream, 55, 0, 2.0, 10);
    const fountainOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), mat.neonMint);
    place(fountainOrb, 55, 0, 3.05);
    const fountainLight = new THREE.PointLight(0x65f2d0, 1.2, 19);
    fountainLight.position.copy(surfaceFrame(55, 0, 3.5).position);
    district.add(fountainLight);
    const plaqueCanvas=document.createElement("canvas");plaqueCanvas.width=900;plaqueCanvas.height=240;
    const plaqueCtx=plaqueCanvas.getContext("2d");plaqueCtx.fillStyle="#302c29";plaqueCtx.fillRect(0,0,900,240);
    plaqueCtx.strokeStyle="#d8bd78";plaqueCtx.lineWidth=14;plaqueCtx.strokeRect(10,10,880,220);
    plaqueCtx.fillStyle="#f1dca7";plaqueCtx.font="bold 112px Georgia";plaqueCtx.textAlign="center";plaqueCtx.textBaseline="middle";plaqueCtx.fillText("HZ F@##!T",450,126);
    const plaqueTexture=new THREE.CanvasTexture(plaqueCanvas);plaqueTexture.colorSpace=THREE.SRGBColorSpace;
    const fountainPlaque=new THREE.Mesh(new THREE.PlaneGeometry(5.8,1.55),new THREE.MeshBasicMaterial({map:plaqueTexture}));
    fountainPlaque.position.set(55,2.25,3.05);fountainPlaque.rotation.y=Math.PI;district.add(fountainPlaque);

    // Raised planter beds and compact garden sculptures.
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI * 2 / 8;
      const x = 55 + Math.cos(angle) * 16;
      const z = Math.sin(angle) * 16;
      const bed = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, 0.75, 8), mat.coral);
      place(bed, x, z, 0.5);
      const sprout = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 0), mat.leaf[i % mat.leaf.length]);
      place(sprout, x, z, 2.0);
    }

    // Alien ornamental trees: stacked faceted crowns, with their own
    // independent seeded stream so later fauna changes stay isolated.
    for (let i = 0; i < 15; i++) {
      const x = 22 + plantRandom() * 54;
      const z = (plantRandom() < 0.5 ? -1 : 1) * (9 + plantRandom() * 22);
      const trunkHeight = 2.2 + plantRandom() * 2.2;
      cylinder(0.32, 0.48, trunkHeight, mat.cream, x, z, trunkHeight / 2, 6);
      const crownColor = mat.leaf[Math.floor(plantRandom() * mat.leaf.length)];
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1 + plantRandom() * 1.4, 0), crownColor);
      place(crown, x, z, trunkHeight + 1.8);
      const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 0), crownColor);
      place(crown2, x + (plantRandom() - 0.5) * 1.5, z, trunkHeight + 3.1);
    }

    // A clearly marked pedestrian arcade leads from plaza to cinema.
    for (let i = 0; i < 5; i++) {
      const x = 77 + i * 4.5;
      box(3.8, 0.28, 4.8, mat.cream, x, -31, 0.35);
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.0, 7), mat.coral);
      place(bollard, x, -34.1, 1.0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 7, 5), mat.neonMint);
      place(cap, x, -34.1, 2.05);
    }

    // Retro drive-in amphitheatre: screen, colored surround, low stage,
    // speaker pylons and curved rows of individual seats.
    box(2.2, 15, 28, mat.coral, 91, -29, 7.5);
    box(1.2, 11.8, 23, mat.dark, 92.3, -29, 7.3);
    box(0.5, 9.8, 20, mat.glass, 93.05, -29, 7.3);
    box(0.65, 10.8, 21, mat.neonPink, 93.4, -29, 7.3);
    box(5, 1.1, 31, mat.turquoise, 91, -29, 0.7);
    // Rear screen service block and visible side access panels.
    box(3.2, 5.5, 8.0, mat.lilac, 94.2, -29, 3.0);
    box(0.3, 3.6, 2.0, mat.neonMint, 96.0, -29, 2.0);


    for (const side of [-1, 1]) {
      cylinder(0.7, 1.0, 6.5, mat.lilac, 91, -29 + side * 18, 3.3, 8);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), mat.neonMint);
      place(beacon, 91, -29 + side * 18, 6.8);
    }
    for (let row = 0; row < 3; row++) {
      for (let seat = 0; seat < 7; seat++) {
        const x = 55 + seat * 5.5;
        const z = -49 - row * 5.2;
        const yaw = -0.12;
        box(2.5, 1.4, 2.0, seat % 2 ? mat.coral : mat.lilac, x, z, 0.95, yaw);
        box(2.5, 1.8, 0.48, mat.cream, x, z - 0.72, 1.8, yaw);
      }
    }

    // Decorative alien boulders and colored mineral spires.
    for (let i = 0; i < 22; i++) {
      const x = 15 + propRandom() * 90;
      const z = (propRandom() - 0.5) * 88;
      const size = 0.8 + propRandom() * 2.1;
      const rockMat = [mat.lilac, mat.coral, mat.turquoise][Math.floor(propRandom() * 3)];
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), rockMat);
      rock.rotation.set(propRandom(), propRandom() * 2, propRandom());
      place(rock, x, z, size * 0.45);
    }

    // Seeded crystalline mineral clusters around the outer garden.
    const crystalRandom = ecologyRandom(0x43525953);
    const crystalMaterials = [mat.turquoise, mat.lilac, mat.coral, mat.cream];
    for (let i = 0; i < 18; i++) {
      const x = 18 + crystalRandom() * 83;
      const z = (crystalRandom() - 0.5) * 102;
      const height = 1.6 + crystalRandom() * 3.8;
      const crystal = new THREE.Mesh(
        new THREE.ConeGeometry(0.65 + crystalRandom() * 0.8, height, 5),
        crystalMaterials[Math.floor(crystalRandom() * crystalMaterials.length)]
      );
      place(crystal, x, z, height / 2);
    }


    // ------------------------------------------------------------
    // PLANET-SPECIFIC FLORA // v0.3.10
    // Four reusable low-poly species, generated from an isolated
    // random stream so ecology changes do not alter the settlement.
    // Geometry and materials are shared to keep mobile rendering light.
    // ------------------------------------------------------------
    const floraMaterials = [
      makeMaterial(0x78c98d, { roughness: 0.94 }),
      makeMaterial(0x9edb79, { roughness: 0.94 }),
      makeMaterial(0x55bdb5, { roughness: 0.9 }),
      makeMaterial(0xd78da9, { roughness: 0.92 }),
      makeMaterial(0xe8bd75, { roughness: 0.9 })
    ];
    const floraStemMat = makeMaterial(0x927b62, { roughness: 0.98 });
    const floraGeometries = {
      stem: new THREE.CylinderGeometry(0.16, 0.25, 1, 6),
      leaf: new THREE.ConeGeometry(0.48, 2.8, 5),
      bulb: new THREE.IcosahedronGeometry(1, 1),
      spire: new THREE.ConeGeometry(0.72, 3.6, 6),
      cap: new THREE.SphereGeometry(1, 8, 5),
      pebble: new THREE.DodecahedronGeometry(0.55, 0)
    };
    const floraCounts = { fanreed: 0, bulbcluster: 0, spirebloom: 0, umbrella: 0 };

    function floraSpotClear(x, z) {
      // Keep the main promenade, plaza, buildings, cinema and seating clear.
      if (x > 7 && x < 83 && Math.abs(z) < 8) return false;
      if (x > 23 && x < 55 && Math.abs(z) < 25) return false;
      if (x > 59 && x < 86 && z > -28 && z < 2) return false;
      if (x > 48 && x < 92 && z < -43 && z > -57) return false;
      if (x > 85 && z > -39 && z < -18) return false;
      if (x > 8 && x < 80 && Math.abs(z) < 17) return false;
      return true;
    }

    function createFlora(species, x, z, scale, colorIndex) {
      const group = new THREE.Group();
      group.userData.krPhysicsProfile={kind:"plant",massKg:Math.max(.2,scale*3.5),densityKgM3:650,structuralStrength:.35,material:"living-fibre"};
      const leafMat = floraMaterials[colorIndex % floraMaterials.length];
      const accentMat = floraMaterials[(colorIndex + 2) % floraMaterials.length];
      const stem = new THREE.Mesh(floraGeometries.stem, floraStemMat);
      stem.position.y = 0.8 * scale;
      stem.scale.set(scale, 1.6 * scale, scale);
      group.add(stem);

      if (species === "fanreed") {
        for (let i = 0; i < 5; i++) {
          const leaf = new THREE.Mesh(floraGeometries.leaf, i % 2 ? leafMat : accentMat);
          const angle = i * Math.PI * 2 / 5;
          leaf.position.set(Math.cos(angle) * 0.65 * scale, 2.05 * scale, Math.sin(angle) * 0.65 * scale);
          leaf.rotation.z = -Math.cos(angle) * 0.72;
          leaf.rotation.x = Math.sin(angle) * 0.72;
          leaf.scale.set(0.7 * scale, (0.72 + floraRandom() * 0.35) * scale, 0.7 * scale);
          group.add(leaf);
        }
      } else if (species === "bulbcluster") {
        for (let i = 0; i < 3; i++) {
          const bulb = new THREE.Mesh(floraGeometries.bulb, i === 1 ? accentMat : leafMat);
          const angle = i * Math.PI * 2 / 3;
          bulb.position.set(Math.cos(angle) * 0.78 * scale, (1.45 + (i === 1 ? 0.6 : 0)) * scale, Math.sin(angle) * 0.78 * scale);
          bulb.scale.set(0.68 * scale, (0.85 + floraRandom() * 0.25) * scale, 0.68 * scale);
          group.add(bulb);
        }
      } else if (species === "spirebloom") {
        const spire = new THREE.Mesh(floraGeometries.spire, leafMat);
        spire.position.y = 2.0 * scale;
        spire.scale.set(scale, (0.85 + floraRandom() * 0.5) * scale, scale);
        group.add(spire);
        for (let i = 0; i < 3; i++) {
          const bud = new THREE.Mesh(floraGeometries.bulb, accentMat);
          const angle = i * Math.PI * 2 / 3;
          bud.position.set(Math.cos(angle) * 0.7 * scale, (0.9 + i * 0.45) * scale, Math.sin(angle) * 0.7 * scale);
          bud.scale.setScalar(0.32 * scale);
          group.add(bud);
        }
      } else {
        const cap = new THREE.Mesh(floraGeometries.cap, leafMat);
        cap.position.y = 2.0 * scale;
        cap.scale.set(1.35 * scale, 0.48 * scale, 1.35 * scale);
        group.add(cap);
        const capCore = new THREE.Mesh(floraGeometries.bulb, accentMat);
        capCore.position.y = 2.22 * scale;
        capCore.scale.setScalar(0.28 * scale);
        group.add(capCore);
      }

      const pebble = new THREE.Mesh(floraGeometries.pebble, accentMat);
      pebble.position.set(0.55 * scale, 0.24 * scale, 0.3 * scale);
      pebble.scale.set(0.8 * scale, 0.55 * scale, 0.7 * scale);
      group.add(pebble);

      const frame = surfaceFrame(x, z, 0.08);
      group.position.copy(frame.position);
      group.quaternion.copy(frame.q);
      group.rotateY(floraRandom() * Math.PI * 2);
      group.scale.setScalar(0.72 + scale * 0.28);
      district.add(group);
      floraCounts[species]++;
    }

    const floraSpecies = ["fanreed", "bulbcluster", "spirebloom", "umbrella"];
    for (let i = 0; i < 34; i++) {
      let x = 0, z = 0, found = false;
      for (let attempt = 0; attempt < 24; attempt++) {
        x = 12 + floraRandom() * 99;
        z = floraRandom() < 0.72
          ? 25 + floraRandom() * 37
          : -61 - floraRandom() * 16;
        if (floraSpotClear(x, z)) { found = true; break; }
      }
      if (!found) continue;
      const species = floraSpecies[Math.floor(floraRandom() * floraSpecies.length)];
      createFlora(species, x, z, 0.8 + floraRandom() * 0.9, Math.floor(floraRandom() * floraMaterials.length));
    }


    // HAVEN WILDLIFE RESERVE: fenced habitat with an opening double gate.
    const zooRailMat=makeMaterial(0x547d70,{roughness:0.88,metalness:0.12});
    const zooPostMat=makeMaterial(0xe7c982,{roughness:0.78});
    const zooGlowMat=new THREE.MeshBasicMaterial({color:0x91f1c9});
    const zooX0=24,zooX1=76,zooZ0=27,zooZ1=62;
    for(const x of [zooX0,zooX1]){
      for(let z=zooZ0;z<=zooZ1;z+=5.8){
        cylinder(0.22,0.3,2.35,zooPostMat,x,z,1.18,7);
        const cap=new THREE.Mesh(new THREE.SphereGeometry(0.25,7,5),zooGlowMat); place(cap,x,z,2.42);
      }
    }
    for(const z of [zooZ0,zooZ1]){
      const segments=z===zooZ0?[[zooX0,46.7],[53.3,zooX1]]:[[zooX0,zooX1]];
      for(const [x1,x2] of segments){
        const mid=(x1+x2)/2,len=x2-x1;
        const lowerRail=box(len,0.22,0.22,zooRailMat,mid,z,1.2);
        const upperRail=box(len,0.18,0.18,zooRailMat,mid,z,2.0);
        // Thin habitat rails are still physical barriers for small wildlife.
        lowerRail.userData.krSolidCollider=true;
        upperRail.userData.krSolidCollider=true;
        for(let x=x1+5.8;x<x2;x+=5.8)cylinder(0.14,0.18,2.3,zooPostMat,x,z,1.15,6);
      }
    }
    for(const x of [46.7,53.3]){
      box(0.55,3.4,0.55,zooPostMat,x,zooZ0,1.7);
      const cap=new THREE.Mesh(new THREE.SphereGeometry(0.42,8,6),zooGlowMat); place(cap,x,zooZ0,3.55);
    }
    box(7.4,0.48,0.55,zooPostMat,50,zooZ0,3.45);
    box(6.1,0.9,0.2,mat.dark,50,zooZ0-0.35,3.55);
    box(4.8,0.12,0.22,mat.neonMint,50,zooZ0-0.47,3.55);
    const gateAnchor=surfaceFrame(50,zooZ0,0.1);
    habitatGate=new THREE.Group(); habitatGate.position.copy(gateAnchor.position); habitatGate.quaternion.copy(gateAnchor.q); district.add(habitatGate);
    for(const side of [-1,1]){
      const hinge=new THREE.Group(); hinge.position.set(side*3,0,0);
      const panel=new THREE.Mesh(new THREE.BoxGeometry(3,2,0.22),zooRailMat); panel.userData.krSolidCollider=true;panel.position.set(-side*1.5,1,0); hinge.add(panel);
      for(let i=0;i<3;i++){const rail=new THREE.Mesh(new THREE.BoxGeometry(3,0.14,0.3),zooPostMat);rail.userData.krSolidCollider=true;rail.position.set(-side*1.5,0.35+i*0.62,0);hinge.add(rail);}
      habitatGate.add(hinge); habitatGateLeaves.push({hinge,side});
    }

    // ------------------------------------------------------------
    // AMBIENT FAUNA // v0.3.14
    // Grazers, shellback hoppers and hovering motes share simple
    // deterministic forage/rest/wander/startle behavior.
    // ------------------------------------------------------------
    const faunaMaterials = [
      makeMaterial(0xf0b36d, { roughness: 0.82 }),
      makeMaterial(0x7ed3c4, { roughness: 0.8 }),
      makeMaterial(0xb39bd8, { roughness: 0.82 })
    ];
    const faunaDark = makeMaterial(0x34434a, { roughness: 0.88 });
    const faunaBodyGeo = new THREE.SphereGeometry(1, 9, 7);
    const faunaHeadGeo = new THREE.SphereGeometry(0.55, 8, 6);
    const faunaWingGeo = new THREE.BoxGeometry(1.35, 0.12, 0.72);
    const faunaLegGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.78, 5);
    const faunaEyeGeo = new THREE.SphereGeometry(0.095, 6, 5);

    function createFauna(kind, x, z, colorIndex) {
      const group = new THREE.Group();
      group.frustumCulled=false;
      group.userData.krPhysicsProfile={kind:"animal",massKg:kind==="grazer"?72:(kind==="hopper"?18:4),densityKgM3:980,structuralStrength:.6,material:"living"};
      const bodyMat = faunaMaterials[colorIndex % faunaMaterials.length];
      const body = new THREE.Mesh(faunaBodyGeo, bodyMat);
      const head = new THREE.Mesh(faunaHeadGeo, bodyMat);
      const eyes = [];
      const wings = [];
      const legs = [];

      if (kind === "mote") {
        body.scale.set(0.72, 0.62, 1.0);
        body.position.y = 0.1;
        head.position.set(0, 0.05, 0.82);
        head.scale.set(0.72, 0.72, 0.72);
        group.add(body, head);
        for (const side of [-1, 1]) {
          const wingPivot = new THREE.Group();
          wingPivot.position.set(side * 0.48, 0.22, -0.08);
          const wing = new THREE.Mesh(faunaWingGeo, side < 0 ? faunaMaterials[1] : faunaMaterials[2]);
          wing.position.x = side * 0.58;
          wing.rotation.z = side * -0.16;
          wingPivot.add(wing);
          group.add(wingPivot);
          wings.push({ pivot: wingPivot, side });
        }
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(faunaEyeGeo, faunaDark);
          eye.position.set(side * 0.22, 0.14, 1.23);
          group.add(eye);
          eyes.push(eye);
        }
      } else if (kind === "hopper") {
        // Small six-legged shellback: a distinct ground-dwelling species.
        body.scale.set(0.78, 0.5, 0.92);
        body.position.y = 0.56;
        head.position.set(0, 0.55, 0.88);
        head.scale.set(0.48, 0.48, 0.48);
        group.add(body, head);
        const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), faunaMaterials[2]);
        shell.position.set(0, 0.88, -0.12);
        shell.scale.set(1.12, 0.72, 1.2);
        group.add(shell);
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(faunaEyeGeo, faunaDark);
          eye.position.set(side * 0.18, 0.62, 1.2);
          group.add(eye);
          eyes.push(eye);
          const feeler = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.48, 5), faunaDark);
          feeler.position.set(side * 0.2, 1.02, 0.92);
          feeler.rotation.z = side * -0.28;
          group.add(feeler);
        }
        for (const side of [-1, 1]) {
          for (const fore of [-1, 0, 1]) {
            const leg = new THREE.Mesh(faunaLegGeo, faunaDark);
            leg.scale.set(0.72, 0.72, 0.72);
            leg.position.set(side * 0.48, 0.34, fore * 0.48);
            leg.rotation.z = side * 0.3;
            group.add(leg);
            legs.push(leg);
          }
        }
      } else {
        body.scale.set(0.92, 0.62, 1.25);
        body.position.y = 0.95;
        head.position.set(0, 1.12, 1.12);
        head.scale.set(0.68, 0.68, 0.68);
        group.add(body, head);
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(faunaEyeGeo, faunaDark);
          eye.position.set(side * 0.2, 1.2, 1.62);
          group.add(eye);
          eyes.push(eye);
        }
        for (const side of [-1, 1]) {
          for (const fore of [-1, 1]) {
            const leg = new THREE.Mesh(faunaLegGeo, faunaDark);
            leg.position.set(side * 0.58, 0.48, fore * 0.7);
            leg.rotation.z = side * 0.2;
            group.add(leg);
            legs.push(leg);
          }
        }
        const tail = new THREE.Mesh(floraGeometries.spire, faunaMaterials[2]);
        tail.position.set(0, 0.82, -1.05);
        tail.rotation.x = Math.PI / 2;
        tail.scale.set(0.3, 0.72, 0.3);
        group.add(tail);
        if(kind==="stalker") {
          // A low dorsal ridge gives the predator a silhouette distinct
          // from the existing herbivore model without changing locomotion.
          for(let spine=0;spine<4;spine++) {
            const dorsal=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.62,5),faunaMaterials[1]);
            dorsal.position.set(0,1.48,-0.48+spine*0.42);
            dorsal.rotation.x=Math.PI;
            group.add(dorsal);
          }
          const jaw=new THREE.Mesh(new THREE.ConeGeometry(0.12,0.34,5),faunaDark);
          jaw.position.set(0,0.88,1.52);
          jaw.rotation.x=Math.PI/2;
          group.add(jaw);
        }
      }

      // Fauna are small, articulated groups whose child bounds can be stale or
      // overly tight while the group rotates on curved terrain. Keep every part
      // renderable; the population is small and the geometry is inexpensive.
      group.traverse(node=>{node.frustumCulled=false;});
      const frame = surfaceFrame(x, z, kind === "mote" ? 2.8 + faunaRandom() * 1.6 : 0.06);
      group.position.copy(frame.position);
      group.quaternion.copy(frame.q);
      group.rotateY(faunaRandom() * Math.PI * 2);
      district.add(group);
      const creature = {
        id:"haven-fauna-"+kind+"-"+ambientFauna.length,
        group,
        kind,
        basePosition: group.position.clone(),
        locomotion:{position:group.position.clone(),targetPosition:group.position.clone(),blocked:false,lastDistanceM:0,updatedAtS:0},
        startledUntilS:0,
        surfaceUp: frame.normal.clone(),
        baseQuaternion: group.quaternion.clone(),
        phase: faunaRandom() * Math.PI * 2,
        amplitude: kind === "mote" ? 0.38 : (kind === "hopper" ? 0.045 : 0.08),
        homeX:x, homeZ:z,
        roamX:kind==="grazer"?4.2:(kind==="hopper"?5.8:0),
        roamZ:kind==="grazer"?3.0:(kind==="hopper"?4.6:0),
        state:"wandering", stateChangedAt:0,
        wings,
        legs
      };
      ambientFauna.push(creature);
      FaunaWorldPublicationService.publish(creature);
    }

    for(let i=0;i<5;i++) createFauna("grazer",31+i*8.5+faunaRandom()*3,37+faunaRandom()*13,i);
    for(let i=0;i<5;i++) createFauna("mote",31+i*10+faunaRandom()*5,31+faunaRandom()*9,i+1);
    for(let i=0;i<4;i++) {
      const x=29+faunaRandom()*31, z=34+faunaRandom()*13;
      const before=ambientFauna.length;
      createFauna("hopper",x,z,i+2);
      ambientFauna[before].group.scale.setScalar(0.68);
    }
    // Two low-density native predators establish a small Haven food chain.
    for(let i=0;i<2;i++) {
      const x=35+i*24+faunaRandom()*4, z=42+faunaRandom()*7;
      createFauna("stalker",x,z,i+1);
      const predator=ambientFauna[ambientFauna.length-1];
      predator.group.scale.setScalar(1.12);
      predator.ecologyNeeds={hunger:0.38,energy:0.9,health:1,reproductiveReadiness:0,condition:"healthy",ageHours:720,juvenile:false,matingCooldownHours:0,pregnancy:null};
      predator.huntingCooldownHours=0;
    }


    // HAVEN UTILITY MOON BUGGY // six-wheel retro-futurist rover.
    const buggy = new THREE.Group();
    buggy.name="KR_HAVEN_UTILITY_ROVER";
    const buggyBody = makeMaterial(0xe2b96f, { roughness:0.78, metalness:0.18 });
    const buggyTrim = makeMaterial(0x40565a, { roughness:0.72, metalness:0.28 });
    const buggyGlass = new THREE.MeshStandardMaterial({ color:0x80c9cf, emissive:0x17464c, emissiveIntensity:0.22, metalness:0.45, roughness:0.2, transparent:true, opacity:0.82 });
    const buggyLamp = new THREE.MeshBasicMaterial({ color:0xffe4a0 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.65,0.55,3.9),buggyBody); chassis.position.y=1.15; buggy.add(chassis);
    const under = new THREE.Mesh(new THREE.BoxGeometry(2.15,0.42,3.1),buggyTrim); under.position.y=0.78; buggy.add(under);
    // Open two-seat cockpit: keep the crew visible from the chase camera.
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.05,0.34,0.34),buggyTrim); dash.position.set(0,1.72,-0.72); buggy.add(dash);
    const dashFace = new THREE.Mesh(new THREE.BoxGeometry(1.72,0.16,0.045),buggyGlass); dashFace.position.set(0,1.78,-0.905); buggy.add(dashFace);
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(1.72,0.62,0.09),buggyGlass); windscreen.position.set(0,2.12,-1.02); windscreen.rotation.x=-0.12; buggy.add(windscreen);
    // Rear roll hoop and short side safety rails replace the old opaque roof/cabin.
    for (const side of [-1,1]) {
      const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.09,1.42,7),buggyBody);
      hoopPost.position.set(side*0.92,2.02,1.05); buggy.add(hoopPost);
    }
    const hoopTop = new THREE.Mesh(new THREE.BoxGeometry(1.95,0.14,0.14),buggyBody); hoopTop.position.set(0,2.73,1.05); buggy.add(hoopTop);
    const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.92,0.48,0.16),buggyTrim); rearBulkhead.position.set(0,1.72,1.22); buggy.add(rearBulkhead);
    // Two individual bucket seats with visible cushions and headrests.
    for (const side of [-1,1]) {
      const seat = new THREE.Group(); seat.position.set(side*0.52,0.92,0.18); buggy.add(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.76,0.22,0.82),buggyTrim); cushion.position.set(0,0.12,0.02); seat.add(cushion);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.76,0.9,0.2),buggyTrim); backrest.position.set(0,0.58,0.31); backrest.rotation.x=-0.12; seat.add(backrest);
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.3,0.2),buggyBody); headrest.position.set(0,1.08,0.34); seat.add(headrest);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.74,0.07),buggyBody); belt.position.set(0,0.48,-0.13); belt.rotation.z=side*0.16; seat.add(belt);
    }
    // A small retro steering wheel and column in front of the left-hand driver seat.
    const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.07,0.48,8),buggyTrim);
    steeringColumn.position.set(-0.52,1.72,-0.55); steeringColumn.rotation.x=-0.62; buggy.add(steeringColumn);
    const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.29,0.045,7,18),buggyBody);
    steeringWheel.position.set(-0.52,1.91,-0.77); steeringWheel.rotation.x=0.28; buggy.add(steeringWheel);
    const steeringHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.12,8),buggyTrim);
    steeringHub.position.copy(steeringWheel.position); steeringHub.rotation.x=Math.PI/2; buggy.add(steeringHub);
    // Dynamic occupants: the cockpit starts empty. Passenger and cargo
    // visuals are instantiated only when an occupant is actually assigned.
    function makeSeatedCrew(isDriver) {
      const crew = new THREE.Group();
      const suit = makeMaterial(0xe0c99c,{roughness:0.84,metalness:0.12});
      const light = makeMaterial(0xf4e4bf,{roughness:0.78,metalness:0.12});
      const dark = makeMaterial(0x34454c,{roughness:0.88});
      const accent = makeMaterial(0xe78b67,{roughness:0.72,metalness:0.14});
      const visor = new THREE.MeshStandardMaterial({color:0x66c6d2,metalness:0.62,roughness:0.16,emissive:0x16434c,emissiveIntensity:0.32});
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68,0.82,0.42),suit); torso.position.set(0,1.48,0.16); torso.rotation.x=-0.16; crew.add(torso);
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.34,0.07),dark); chest.position.set(0,1.5,-0.07); crew.add(chest);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.25,0.12,0.035),accent); panel.position.set(0,1.53,-0.115); crew.add(panel);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34,10,8),light); helmet.position.set(0,2.12,0.02); crew.add(helmet);
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.275,10,7,0,Math.PI*2,0,Math.PI),visor); face.position.set(0,2.14,-0.105); face.scale.set(1,0.78,0.76); crew.add(face);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28,0.045,5,14),accent); rim.position.set(0,2.14,-0.19); crew.add(rim);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.64,0.25),dark); pack.position.set(0,1.5,0.42); crew.add(pack);
      for (const side of [-1,1]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.12,0.48,7),accent); tank.position.set(side*0.22,1.52,0.53); crew.add(tank);
        const arm = new THREE.Group(); arm.position.set(side*0.43,1.72,0.12);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.12,0.42,7),suit); upper.position.y=-0.2; arm.add(upper);
        const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.1,0.42,7),suit); fore.position.set(side*(isDriver?0.12:0.02),-0.47,-0.2); fore.rotation.x=-0.72; arm.add(fore);
        const glove = new THREE.Mesh(new THREE.SphereGeometry(0.12,7,5),dark);
        glove.position.set(isDriver?side*0.17:side*0.04,-0.62,isDriver?-0.43:-0.18); arm.add(glove);
        if (isDriver) { arm.rotation.z=-side*0.12; }
        else { arm.rotation.x=-0.12; }
        crew.add(arm);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.16,0.52,7),dark);
        thigh.position.set(side*0.2,1.02,-0.2); thigh.rotation.x=Math.PI/2.7; crew.add(thigh);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25,0.2,0.48),suit);
        boot.position.set(side*0.2,0.82,-0.62); crew.add(boot);
      }
      crew.position.set(isDriver?-0.52:0.52,0,0.12);
      crew.rotation.y=0;
      return crew;
    }
    buggy.userData.occupants=new Map();
    buggy.userData.capacity={seats:2,cargo:2};
    buggy.userData.createOccupant=function(spec){
      const type=spec.type||"npc";
      if(type==="player"||type==="npc")return makeSeatedCrew(spec.slot==="driver");
      const item=new THREE.Group();
      if(type==="animal"){
        const coat=makeMaterial(spec.color||0xc68c5b,{roughness:0.95});
        const body=new THREE.Mesh(new THREE.SphereGeometry(0.58,9,7),coat);body.scale.set(1.25,0.72,0.78);body.position.y=0.78;item.add(body);
        const head=new THREE.Mesh(new THREE.SphereGeometry(0.32,8,6),coat);head.position.set(0,1.08,-0.58);item.add(head);
      }else if(type==="plant"){
        const pot=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.25,0.48,7),makeMaterial(0xc77d4f));pot.position.y=0.25;item.add(pot);
        const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.08,0.78,5),makeMaterial(0x568e58));stem.position.y=0.85;item.add(stem);
        for(let i=0;i<5;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(0.22,7,5),makeMaterial(i%2?0x69aa68:0x9bc76c));leaf.scale.set(1.45,0.48,0.72);leaf.position.set(Math.cos(i*1.256)*0.25,0.95+i*0.08,Math.sin(i*1.256)*0.25);item.add(leaf);}
      }else{
        const crate=new THREE.Mesh(new THREE.BoxGeometry(0.95,0.8,0.9),makeMaterial(spec.color||0xb68a58));crate.position.y=0.52;item.add(crate);
      }
      return item;
    };
    buggy.userData.addOccupant=function(spec){
      const id=String(spec.id||("occupant-"+Date.now()));if(buggy.userData.occupants.has(id))return false;
      const slot=spec.slot||(spec.type==="plant"||spec.type==="cargo"||spec.type==="animal"?"cargo":"passenger");
      const entries=Array.from(buggy.userData.occupants.values());
      const seats=entries.filter(x=>x.slot==="driver"||x.slot==="passenger").length,cargo=entries.filter(x=>x.slot==="cargo").length;
      if(slot==="driver"||slot==="passenger"){if(seats>=buggy.userData.capacity.seats)return false;if(entries.some(x=>x.slot===slot))return false;}
      else if(slot!=="cargo"||cargo>=buggy.userData.capacity.cargo)return false;
      const visual=buggy.userData.createOccupant({...spec,slot});
      if(slot==="driver")visual.position.set(-0.52,0,0.12);
      else if(slot==="passenger")visual.position.set(0.52,0,0.12);
      else visual.position.set(cargo%2===0?-0.58:0.58,0.92,1.15+Math.floor(cargo/2)*0.72);
      if(slot==="cargo")visual.scale.setScalar(0.72);
      buggy.add(visual);buggy.userData.occupants.set(id,{id,type:spec.type||"npc",label:spec.label||id,slot,visual});return true;
    };
    buggy.userData.removeOccupant=function(id){const entry=buggy.userData.occupants.get(String(id));if(!entry)return false;buggy.remove(entry.visual);buggy.userData.occupants.delete(String(id));return true;};
    for (const z of [-2,2]) { const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.9,0.24,0.24),buggyTrim); bumper.position.set(0,0.82,z); buggy.add(bumper); }
    for (const side of [-1,1]) {
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(0.38,0.22,0.12),buggyLamp); lamp.position.set(side*0.88,1.35,-1.98); buggy.add(lamp);
      const rail=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.9,2),buggyBody); rail.position.set(side*1.12,1.85,0.35); buggy.add(rail);
      for (const z of [-1.35,0,1.35]) {
        const pivot=new THREE.Group(); pivot.position.set(side*1.35,0.68,z);
        const tire=new THREE.Mesh(new THREE.CylinderGeometry(0.57,0.57,0.38,10),makeMaterial(0x30383a,{roughness:0.96})); tire.rotation.z=Math.PI/2; pivot.add(tire);
        const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.23,0.23,0.405,8),buggyBody); hub.rotation.z=Math.PI/2; pivot.add(hub);
        buggy.add(pivot); buggyWheels.push(pivot);
      }
    }
    const antenna=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.05,1,5),buggyTrim); antenna.position.set(0.72,3.05,0.95); buggy.add(antenna);
    const tip=new THREE.Mesh(new THREE.SphereGeometry(0.13,7,5),mat.neonMint); tip.position.set(0.72,3.58,0.95); buggy.add(tip);
    const roverFrame=surfaceFrame(20,17,0.12); buggy.position.copy(roverFrame.position); buggy.quaternion.copy(roverFrame.q);
    buggy.userData.krSolidRoot=true;
    district.add(buggy);
    havenBuggy=buggy; buggy.userData.species="HAVEN UTILITY ROVER";


    // OUTER HAVEN: distant geological points of interest and rocky ground.
    const outerRandom=ecologyRandom(0x4f555452);
    const outerGeo=new THREE.DodecahedronGeometry(1,0);
    const outerMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.96,flatShading:true,vertexColors:true});
    const outerRocks=new THREE.InstancedMesh(outerGeo,outerMat,96);
    const outerDummy=new THREE.Object3D(),outerColor=new THREE.Color();let outerCount=0;
    for(let i=0;i<260&&outerCount<96;i++){
      const x=104+outerRandom()*112,z=(outerRandom()-0.5)*190;
      const offset=east.clone().multiplyScalar(x).addScaledVector(north,z);
      const normal=up.clone().addScaledVector(offset,1/CONFIG.planetRadius).normalize();
      const terrain=terrainProfile(normal.x,normal.y,normal.z);if(!terrain.land)continue;
      const size=1.1+outerRandom()*3.8;
      outerDummy.position.copy(normal).multiplyScalar(CONFIG.planetRadius+terrain.elevation+size*0.35);
      outerDummy.quaternion.setFromUnitVectors(upAxis,normal);outerDummy.rotateY(outerRandom()*Math.PI*2);
      outerDummy.scale.set(size*(0.7+outerRandom()*0.6),size*(0.45+outerRandom()*0.7),size*(0.7+outerRandom()*0.6));
      outerDummy.updateMatrix();outerRocks.setMatrixAt(outerCount,outerDummy.matrix);
      outerColor.setHSL(0.06+outerRandom()*0.12,0.18+outerRandom()*0.24,0.28+outerRandom()*0.26);
      outerRocks.setColorAt(outerCount,outerColor);outerCount++;
    }
    outerRocks.count=outerCount;outerRocks.instanceMatrix.needsUpdate=true;if(outerRocks.instanceColor)outerRocks.instanceColor.needsUpdate=true;district.add(outerRocks);

    // Old Survey Relay.
    const relayFrame=surfaceFrame(164,34,0.2),relay=new THREE.Group();
    relay.position.copy(relayFrame.position);relay.quaternion.copy(relayFrame.q);district.add(relay);
    const relayBase=new THREE.Mesh(new THREE.CylinderGeometry(2.5,3.2,1.2,8),mat.dark);relayBase.position.y=0.6;relay.add(relayBase);
    const relayTower=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.72,12,6),mat.cream);relayTower.position.y=6.8;relay.add(relayTower);
    const relayDish=new THREE.Mesh(new THREE.TorusGeometry(2.2,0.24,6,16),mat.turquoise);relayDish.position.y=11.5;relayDish.rotation.x=0.72;relay.add(relayDish);
    const relayBeacon=new THREE.Mesh(new THREE.OctahedronGeometry(1,0),mat.neonPink);relayBeacon.position.y=13.3;relay.add(relayBeacon);

    // Crystal Basin.
    for(let i=0;i<17;i++){
      const angle=i*Math.PI*2/17,radius=4+outerRandom()*8,h=3+outerRandom()*10;
      const crystal=new THREE.Mesh(new THREE.ConeGeometry(0.75+outerRandom()*0.9,h,5),i%3===0?mat.turquoise:(i%3===1?mat.lilac:mat.coral));
      const frame=surfaceFrame(139+Math.cos(angle)*radius,-74+Math.sin(angle)*radius,h*0.48);
      crystal.position.copy(frame.position);crystal.quaternion.copy(frame.q);crystal.rotateY(angle);district.add(crystal);
    }
    const basinMarker=new THREE.Mesh(new THREE.OctahedronGeometry(2.1,0),mat.neonMint);place(basinMarker,139,-74,13);

    // Ridge Arch.
    const archFrame=surfaceFrame(190,82,0.2),arch=new THREE.Group();arch.position.copy(archFrame.position);arch.quaternion.copy(archFrame.q);district.add(arch);
    const archMat=makeMaterial(0xb68d70,{roughness:0.96});
    const archL=new THREE.Mesh(new THREE.DodecahedronGeometry(3.6,0),archMat);archL.position.set(-4.2,3.4,0);arch.add(archL);
    const archR=archL.clone();archR.position.x=4.2;arch.add(archR);
    const archTop=new THREE.Mesh(new THREE.BoxGeometry(10,1.5,2.2),archMat);archTop.position.y=7.1;arch.add(archTop);

    // A subtle local identity marker for future network presence and
    // ecological catalogues; no server or network dependency added.
    const resourceNodeCount = createHavenResourceNodes(district, up, east, north, collectEcologyPlacementZones(district));
    district.userData.worldSeed = CONFIG.seed >>> 0;
    district.userData.ecologySeed = ecologySeed;
    district.userData.biome = "HAVEN // WARM COASTAL HIGHLANDS";
    district.userData.resourceNodeCount = resourceNodeCount;
    district.userData.speciesCatalog = {
      flora: { ...floraCounts },
      fauna: { mote: 5, grazer: 5, hopper: 4, wildlifeReserve: 1 },
      vehicles: { havenUtilityRover: 1 },
      landmarks: { surveyRelay: 1, crystalBasin: 1, ridgeArch: 1 },
      wildlifeReleased: faunaReleased
    };
  }


