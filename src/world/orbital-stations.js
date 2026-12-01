  // ============================================================
  // PROCEDURAL ORBITAL STATION
  // ============================================================

  function createStation() {
    setStatus("CONSTRUCTING ORBITAL STATION");

    const stationGroup = new THREE.Group();

    // Main station core

    const stationCore=makeBox(18,9,25,0x788c9d);stationCore.userData.krSolidCollider=true;stationGroup.add(stationCore);

    // Central tower

    const tower = makeBox(
      7, 17, 7, 0x9aabb8
    );

    tower.position.y = 11;tower.userData.krSolidCollider=true;

    stationGroup.add(tower);

    // Rotating station ring

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(
        24, 1.2, 6, 48
      ),
      makeMaterial(0x8ba4b9, {
        metalness: 0.8
      })
    );

    ring.rotation.x = Math.PI / 2;

    stationGroup.add(ring);
    stationRing = ring;

    // Docking arms

    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;

      const dock = makeBox(
        5, 4, 18, 0x536b7d
      );

      dock.userData.krSolidCollider=true;
      dock.position.set(
        Math.cos(angle) * 18,
        0,
        Math.sin(angle) * 18
      );

      dock.rotation.y = -angle;

      stationGroup.add(dock);
    }

    // Far side of Haven, opposite the moon's +X orbital position.
    // The truck-stop apron now sits clear of Haven's planetary surface.
    stationGroup.position.set(
      -310, 25, -650
    );

    scene.add(stationGroup);

    station = stationGroup;

    return stationGroup;
  }


  function createSolarHabitatStation(){
    const orbitRoot=new THREE.Group();orbitRoot.name='KR_SOLAR_HABITAT_ORBIT';orbitRoot.position.set(-500,180,-1350);scene.add(orbitRoot);solarHabitatOrbit=orbitRoot;
    const g=new THREE.Group();g.name='KR_SOLAR_HABITAT_STATION';g.position.set(260,0,0);orbitRoot.add(g);solarHabitatStation=g;
    const metal=new THREE.MeshStandardMaterial({color:0x667d8c,metalness:.78,roughness:.32}),ivory=new THREE.MeshStandardMaterial({color:0xd9d1bd,metalness:.34,roughness:.54}),blue=new THREE.MeshStandardMaterial({color:0x347f91,metalness:.55,roughness:.34}),glass=new THREE.MeshStandardMaterial({color:0x7bd5e4,metalness:.25,roughness:.16,transparent:true,opacity:.20,side:THREE.DoubleSide}),amber=new THREE.MeshBasicMaterial({color:0xffc36f}),dark=new THREE.MeshStandardMaterial({color:0x263a48,metalness:.5,roughness:.5});
    function box(w,h,d,m,x,y,z,solid=true,parent=g){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);if(solid)o.userData.krSolidCollider=true;parent.add(o);return o;}
    function cyl(rt,rb,h,m,x,y,z,n=16,parent=g){const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m);o.position.set(x,y,z);parent.add(o);return o;}
    cyl(8.5,10,16,ivory,0,0,0,20).userData.krSolidCollider=true;
    const habitat=new THREE.Group();habitat.name='KR_SOLAR_HABITAT_ROTATING_RING';g.add(habitat);solarHabitatRing=habitat;
    const deck=new THREE.Mesh(new THREE.RingGeometry(27,35,72),dark);deck.rotation.x=-Math.PI/2;deck.userData.krSolidCollider=true;habitat.add(deck);
    const shell=new THREE.Mesh(new THREE.TorusGeometry(31,3.7,8,72),metal);shell.rotation.x=Math.PI/2;shell.position.y=3.4;habitat.add(shell);
    for(const radius of [27,35]){const rail=new THREE.Mesh(new THREE.TorusGeometry(radius,.32,6,72),amber);rail.rotation.x=Math.PI/2;rail.position.y=1.1;habitat.add(rail);}
    for(let i=0;i<16;i++){const a=i*Math.PI*2/16,x=Math.cos(a)*31,z=Math.sin(a)*31;const win=new THREE.Mesh(new THREE.BoxGeometry(5,2.5,.18),glass);win.position.set(x,4.8,z);win.rotation.y=-a;habitat.add(win);}
    for(let i=0;i<4;i++){const a=i*Math.PI/2,spoke=box(2.4,2.4,25,metal,Math.cos(a)*18,0,Math.sin(a)*18,false,g);spoke.rotation.y=-a;}
    const sign=box(22,3,.5,blue,0,8,-39,false),cv=document.createElement('canvas');cv.width=512;cv.height=96;const cx=cv.getContext('2d');cx.fillStyle='#173346';cx.fillRect(0,0,512,96);cx.fillStyle='#f5d69a';cx.font='bold 40px monospace';cx.textAlign='center';cx.fillText('SOLAR COMMONS',256,62);sign.material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),side:THREE.DoubleSide});

    // The outside dock is deliberately broad and level. A connecting apron
    // leads from the landing pads to the separate enclosed biosphere.
    box(116,.9,300,dark,104,5,45);for(const z of [-104,194])box(116,.22,1.2,blue,104,5.55,z,false);for(const x of [46,162])box(1,.22,300,blue,x,5.55,45,false);
    for(const x of [76,112,148]){box(25,.16,27,metal,x,5.56,0,false);for(const z of [-12,12])box(25,.12,.24,amber,x,5.7,z,false);for(const side of [-1,1])box(.24,.12,27,amber,x+side*12.2,5.7,0,false);cyl(.28,.38,2.8,amber,x,7.2,-16,8);const lamp=new THREE.PointLight(0xffbd70,.9,22);lamp.position.set(x,9,-16);g.add(lamp);}
    const launch=new THREE.Mesh(new THREE.TorusGeometry(5,.32,8,40),amber);launch.rotation.x=Math.PI/2;launch.position.set(155,6.1,0);g.add(launch);cyl(.18,.28,10,ivory,155,10,0,8);const beacon=new THREE.PointLight(0x78d9ef,1.8,38);beacon.position.set(155,16,0);g.add(beacon);
    const plate=box(28,3,.5,blue,104,9,-46,false),pc=document.createElement('canvas');pc.width=512;pc.height=96;const pctx=pc.getContext('2d');pctx.fillStyle='#173346';pctx.fillRect(0,0,512,96);pctx.fillStyle='#f5d69a';pctx.font='bold 34px monospace';pctx.textAlign='center';pctx.fillText('SOLAR COMMONS // DOCK',256,62);plate.material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(pc),side:THREE.DoubleSide});

    // SOLAR COMMONS BIOSPHERE: a geodesic glass dome, physically distinct
    // from The Last Stop's industrial diner and truck-stop apron.
    const dome=new THREE.Group();dome.name='KR_SOLAR_COMMONS_GEODOME';dome.position.set(104,5.9,104);g.add(dome);
    dome.userData.krEcologicalHabitat = {
      id:"habitat:solar-commons-geode", legacyId:"habitat:solar-commons-geodome", name:"Solar Commons Biosphere",
      habitatType:"enclosed-geodesic-biodome", body:"orbital-station",
      interior:{shape:"hemisphere",floorRadiusM:29.4,interiorRadiusM:30,interiorHeightM:30,centerLocal:[0,0,0]},
      placement:{allowEcologyInside:true,allowOutdoorPlacementInside:false,clipToInterior:true},
      environment:{climate:"managed-temperate",air:"pressurized",water:"recycled",light:"solar-filtered"},
      flora:{trees:5,understoryPlants:26}, fauna:{grazers:2,hoppers:2,gliders:2}
    };
    WorldService.registerEntity(dome,{id:"habitat:solar-commons-geode",kind:"ecological-habitat",name:"Solar Commons Biosphere",tags:["ecology","habitat","biodome","enclosed-environment"],persistence:"world",material:"geodesic-glass",metadata:dome.userData.krEcologicalHabitat,state:{active:true,interiorEcology:true}});

    // True triangular geodesic hemisphere: subdivided icosahedron, glass panels and shared struts.
    const phi=(1+Math.sqrt(5))/2;
    const gv=[[-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],[0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],[phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1]].map(v=>new THREE.Vector3(...v).normalize());
    let gf=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    for(let level=0;level<2;level++){const cache=new Map(),mid=(a,b)=>{const k=a<b?a+":"+b:b+":"+a;if(cache.has(k))return cache.get(k);const id=gv.push(gv[a].clone().add(gv[b]).normalize())-1;cache.set(k,id);return id;};const next=[];for(const f of gf){const [a,b,c]=f,ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}gf=next;}
    const faces=gf.filter(f=>f.every(i=>gv[i].y>=-0.0001)),positions=[],edges=new Set();
    const panelMat=new THREE.MeshStandardMaterial({color:0x8bd8e4,metalness:.12,roughness:.22,transparent:true,opacity:.105,side:THREE.DoubleSide,depthWrite:false});
    const strutMat=new THREE.MeshStandardMaterial({color:0x8fd5d0,metalness:.62,roughness:.32});
    for(const f of faces){const [a,b,c]=f.map(i=>gv[i].clone().multiplyScalar(30));positions.push(...a.toArray(),...b.toArray(),...c.toArray());
      for(const [u,v] of [[f[0],f[1]],[f[1],f[2]],[f[2],f[0]]]){const key=u<v?u+":"+v:v+":"+u;if(edges.has(key))continue;edges.add(key);const p=gv[u].clone().multiplyScalar(30),q=gv[v].clone().multiplyScalar(30),axis=q.clone().sub(p),len=axis.length(),bar=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,len,6),strutMat);bar.position.copy(p).add(q).multiplyScalar(.5);bar.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());bar.userData.krGeodesicStrut=true;dome.add(bar);}
    }
    const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));pg.computeVertexNormals();
    const domeGlass=new THREE.Mesh(pg,panelMat);domeGlass.name='KR_GEODOME_TRIANGULAR_GLASS_PANELS';dome.add(domeGlass);
    const wire=new THREE.Group();wire.name='KR_GEODOME_GEODESIC_FRAME';wire.userData.triangleCount=faces.length;wire.userData.strutCount=edges.size;dome.add(wire);
    const baseRing=new THREE.Mesh(new THREE.TorusGeometry(30,.48,8,96),ivory);baseRing.rotation.x=Math.PI/2;baseRing.position.y=.15;dome.add(baseRing);
    const innerRing=new THREE.Mesh(new THREE.TorusGeometry(25,.16,6,96),new THREE.MeshStandardMaterial({color:0x7cc9bd,metalness:.4,roughness:.4}));innerRing.rotation.x=Math.PI/2;innerRing.position.y=.22;dome.add(innerRing);
    const biosphereFloor=new THREE.Mesh(new THREE.CircleGeometry(29.4,64),new THREE.MeshStandardMaterial({color:0x385d4b,roughness:.95,side:THREE.DoubleSide}));biosphereFloor.rotation.x=-Math.PI/2;biosphereFloor.position.y=.04;dome.add(biosphereFloor);
    const pathMat=new THREE.MeshStandardMaterial({color:0xc6ad7c,roughness:.9});
    const path=new THREE.Mesh(new THREE.RingGeometry(3.4,5.2,48),pathMat);path.rotation.x=-Math.PI/2;path.position.set(0,.07,0);dome.add(path);
    const centralPool=new THREE.Mesh(new THREE.CircleGeometry(3.1,32),new THREE.MeshStandardMaterial({color:0x49a9b4,metalness:.2,roughness:.18,side:THREE.DoubleSide}));centralPool.rotation.x=-Math.PI/2;centralPool.position.y=.09;dome.add(centralPool);
    const poolRim=new THREE.Mesh(new THREE.TorusGeometry(3.2,.18,8,40),ivory);poolRim.rotation.x=Math.PI/2;poolRim.position.y=.15;dome.add(poolRim);

    // Broad-leaf alien trees and colorful undergrowth. All geometry is
    // intentionally lightweight and generated locally; no external assets.
    const leafMats=[new THREE.MeshStandardMaterial({color:0x62b96e,roughness:.86}),new THREE.MeshStandardMaterial({color:0x91c75b,roughness:.86}),new THREE.MeshStandardMaterial({color:0x4caaa0,roughness:.86}),new THREE.MeshStandardMaterial({color:0xb0a3d8,roughness:.8})];
    const bark=new THREE.MeshStandardMaterial({color:0x80624c,roughness:1}),flower=new THREE.MeshStandardMaterial({color:0xe8a2bf,roughness:.75});
    const plants=[];
    function makeTree(x,z,scale,phase){
      const tree=new THREE.Group();tree.userData.krPhysicsProfile={kind:"plant",massKg:Math.max(12,scale*95),densityKgM3:650,structuralStrength:.8,material:"living-wood"};tree.position.set(x,.08,z);tree.scale.setScalar(scale);dome.add(tree);
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.28,.48,5.8,7),bark);trunk.position.y=2.9;tree.add(trunk);
      for(let j=0;j<7;j++){const a=j*Math.PI*2/7,leaf=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),leafMats[j%leafMats.length]);leaf.scale.set(1.35,.42,.58);leaf.position.set(Math.cos(a)*1.15,4.2+Math.sin(j*2)*.28,Math.sin(a)*1.15);leaf.rotation.y=-a;tree.add(leaf);}
      const crown=new THREE.Mesh(new THREE.SphereGeometry(1.25,9,7),leafMats[(phase|0)%leafMats.length]);crown.scale.set(1.1,.75,1.1);crown.position.y=5.1;tree.add(crown);plants.push({group:tree,phase,kind:'tree'});
    }
    for(const p of [[-17,-12,1.0,0],[17,-13,.9,1],[-18,14,.82,2],[18,15,1.05,3],[0,21,.72,1]])makeTree(...p);
    for(let i=0;i<26;i++){
      const a=i*2.399,r=8+(i%5)*3.5,x=Math.cos(a)*r,z=Math.sin(a)*r;
      const plant=new THREE.Group();plant.userData.krPhysicsProfile={kind:"plant",massKg:2.5,densityKgM3:650,structuralStrength:.25,material:"living-fibre"};plant.position.set(x,.08,z);dome.add(plant);
      const stem=new THREE.Mesh(new THREE.CylinderGeometry(.07,.13,1.25,6),leafMats[i%leafMats.length]);stem.position.y=.62;plant.add(stem);
      for(let j=0;j<5;j++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(.55,7,5),leafMats[(i+j)%leafMats.length]);leaf.scale.set(1.25,.22,.42);leaf.position.set(Math.cos(j*1.256)*.55,.55+j*.08,Math.sin(j*1.256)*.55);leaf.rotation.y=j*1.256;plant.add(leaf);}
      if(i%3===0){const bloom=new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),flower);bloom.position.y=1.3;plant.add(bloom);}
      plants.push({group:plant,phase:i*.71,kind:'fern'});
    }

    // Small alien wildlife: grazing six-legged grazers, hopping puffballs,
    // and a pair of slow gliding ray-creatures under the dome.
    const animals=[];
    const animalMats=[new THREE.MeshStandardMaterial({color:0xd58b56,roughness:.82}),new THREE.MeshStandardMaterial({color:0x8f9fce,roughness:.82}),new THREE.MeshStandardMaterial({color:0xb7c56d,roughness:.82})];
    function makeAnimal(kind,x,z,phase){
      const animal=new THREE.Group();animal.name='KR_SOLAR_BIOSPHERE_'+kind.toUpperCase();animal.userData.krPhysicsProfile={kind:"animal",massKg:kind==="grazer"?72:(kind==="hopper"?18:12),densityKgM3:980,structuralStrength:.55,material:"living"};animal.position.set(x,.1,z);dome.add(animal);
      const body=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),animalMats[animals.length%animalMats.length]);body.scale.set(kind==='grazer'?1.25:.85,.68,kind==='grazer'?.82:.72);body.position.y=1.05;animal.add(body);
      const head=new THREE.Mesh(new THREE.SphereGeometry(.48,9,7),animalMats[(animals.length+1)%animalMats.length]);head.position.set(0,1.28,-.78);animal.add(head);
      const eyeMat=new THREE.MeshBasicMaterial({color:0x17232a});for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.075,6,5),eyeMat);eye.position.set(side*.29,1.38,-1.12);animal.add(eye);}
      const legs=[];for(let j=0;j<(kind==='grazer'?6:4);j++){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.09,.12,.65,6),dark);const side=j%2?1:-1,along=Math.floor(j/2)-1;leg.position.set(side*.48,.38,along*.48);animal.add(leg);legs.push({mesh:leg,phase:j*Math.PI*.7});}
      if(kind==='hopper'){const ear=new THREE.Mesh(new THREE.ConeGeometry(.18,.8,6),animalMats[1]);ear.position.set(-.22,2,-.7);ear.rotation.z=-.22;animal.add(ear);const ear2=ear.clone();ear2.position.x=.22;ear2.rotation.z=.22;animal.add(ear2);}
      if(kind==='glider'){const wingMat=new THREE.MeshStandardMaterial({color:0x72c8c0,transparent:true,opacity:.8,side:THREE.DoubleSide});for(const side of [-1,1]){const wing=new THREE.Mesh(new THREE.SphereGeometry(1,9,6),wingMat);wing.scale.set(1.35,.08,.52);wing.position.set(side*1.15,1.35,0);wing.rotation.z=side*.16;animal.add(wing);}}
      animals.push({group:animal,kind,x,z,phase,legs});
    }
    makeAnimal('grazer',-10,-18,.3);makeAnimal('grazer',13,17,2.1);makeAnimal('hopper',-19,5,1.2);makeAnimal('hopper',18,-2,3.4);makeAnimal('glider',0,-13,.8);makeAnimal('glider',-5,19,2.7);

    // Three resident NPCs give the biosphere a lived-in research-outpost feel.
    const npcs=[];
    function makeNPC(name,x,z,coat,role,phase){
      const npc=new THREE.Group();npc.name='KR_SOLAR_COMMONS_NPC_'+name.toUpperCase();npc.userData.krNpc=true;npc.position.set(x,0,z);dome.add(npc);
      const skin=new THREE.MeshStandardMaterial({color:0x9aaf91,roughness:.85}),clothes=new THREE.MeshStandardMaterial({color:coat,roughness:.72}),boots=new THREE.MeshStandardMaterial({color:0x343b45,roughness:.8});
      const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.85,4,8),clothes);torso.position.y=1.25;npc.add(torso);
      const head=new THREE.Mesh(new THREE.SphereGeometry(.38,10,8),skin);head.position.y=2.05;npc.add(head);
      const visor=new THREE.Mesh(new THREE.SphereGeometry(.4,10,6,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0xd5b978,metalness:.35,roughness:.3}));visor.position.set(0,2.14,-.03);npc.add(visor);
      const armPivots=[];
      for(const side of [-1,1]){
        const leg=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.7,7),boots);leg.position.set(side*.2,.38,0);npc.add(leg);
        const pivot=new THREE.Group();pivot.position.set(side*.46,1.62,0);npc.add(pivot);
        const arm=new THREE.Mesh(new THREE.CylinderGeometry(.1,.13,.72,7),clothes);arm.position.set(side*.045,-.34,0);arm.rotation.z=side*.12;pivot.add(arm);
        armPivots.push({side,pivot});
      }
      const badge=new THREE.Mesh(new THREE.BoxGeometry(.28,.16,.035),amber);badge.position.set(.18,1.45,-.4);npc.add(badge);
      npc.userData.role=role;
      const dialogue={
        RHEA:["I'm Rhea, the station botanist. This dome is our living seed bank.","The tall silverleaf trees tolerate low light. Their roots stabilize the biosphere soil.","Please stay on the paths near the central pool. Some seedlings are delicate."],
        ORIN:["Orin. I look after the animals and keep their habitat healthy.","The grazers are calm, the hoppers are curious, and the gliders prefer the upper canopy.","Watch quietly for a moment. They behave more naturally when visitors give them room."],
        TAVI:["Welcome to Solar Commons. This is the quiet green heart of the station.","The landing apron is outside. Follow the illuminated path to reach this dome.","The station ring is still being commissioned. The biosphere is open for visitors."]
      };
      npcs.push({group:npc,name,phase,homeX:x,homeZ:z,armPivots,head,dialogueLines:dialogue[name]||["Welcome to Solar Commons."]});
    }
    makeNPC('RHEA',-8,8,0x477f83,'BOTANIST',.4);
    makeNPC('ORIN',9,-7,0xb46d45,'WILDLIFE KEEPER',2.2);
    makeNPC('TAVI',-20,-3,0x7867a8,'STATION GUIDE',4.1);

    // Entry portal and a short illuminated path from the landing apron.
    const portal=new THREE.Group();portal.name='KR_GEODOME_ENTRY';portal.position.set(0,0,-29.2);dome.add(portal);
    const archMat=ivory;for(const side of [-1,1]){const post=new THREE.Mesh(new THREE.BoxGeometry(.55,4.8,.65),archMat);post.position.set(side*3,2.4,0);portal.add(post);}
    const lintel=new THREE.Mesh(new THREE.BoxGeometry(6.5,.55,.65),blue);lintel.position.y=4.8;portal.add(lintel);
    const entryGlow=new THREE.PointLight(0x78d9ef,1.5,18);entryGlow.position.set(0,3,-2);portal.add(entryGlow);
    const walkway=box(7,.18,44,pathMat,104,5.55,61,false);walkway.userData.krBiospherePath=true;
    for(const side of [-1,1]){box(.24,.4,44,amber,104+side*3.5,5.72,61,false);}
    const domeSign=box(24,3,.5,blue,104,10.2,70,false);const dc=document.createElement('canvas');dc.width=512;dc.height=96;const dctx=dc.getContext('2d');dctx.fillStyle='#173346';dctx.fillRect(0,0,512,96);dctx.fillStyle='#d7f0ce';dctx.font='bold 36px monospace';dctx.textAlign='center';dctx.fillText('SOLAR COMMONS BIOSPHERE',256,62);domeSign.material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(dc),side:THREE.DoubleSide});

    g.userData.walkBounds={minX:42,maxX:164,minZ:-104,maxZ:194,floorY:5.9,launchX:42};
    g.userData.stationType='solar-habitat';g.userData.orbitRadius=260;
    const dockMarker=new THREE.Group();dockMarker.name='KR_SOLAR_COMMONS_LANDING_MARKER';dockMarker.position.set(112,6.15,0);g.add(dockMarker);
    const dockRing=new THREE.Mesh(new THREE.TorusGeometry(10,.34,8,48),amber);dockRing.rotation.x=Math.PI/2;dockMarker.add(dockRing);
    const dockInner=new THREE.Mesh(new THREE.TorusGeometry(6,.18,6,40),new THREE.MeshBasicMaterial({color:0x8fd9e7}));dockInner.rotation.x=Math.PI/2;dockMarker.add(dockInner);
    const dockBeacon=new THREE.Mesh(new THREE.CylinderGeometry(.18,.24,18,8),amber);dockBeacon.position.y=10;dockMarker.add(dockBeacon);
    const dockTip=new THREE.Mesh(new THREE.OctahedronGeometry(1.1,0),new THREE.MeshBasicMaterial({color:0xffe0a6}));dockTip.position.y=19;dockMarker.add(dockTip);
    solarCommonsLandingMarker=dockMarker;
    g.userData.biosphere={dome,animals,npcs,plants,geodesic:{triangles:faces.length,struts:edges.size}};

    // Publish every living biosphere resident as an independently addressable
    // One World entity. Parent-local motion is resolved to world coordinates
    // whenever a resident snapshot is requested.
    const habitatId="habitat:solar-commons-geode";
    const residentRecords=[];
    plants.forEach((plant,index)=>{
      const id=habitatId+":flora:"+plant.kind+"-"+String(index+1).padStart(3,"0");
      plant.group.name=id;
      plant.group.userData.krEcologyResident={id,category:"flora",species:plant.kind,habitatId};
      WorldService.registerEntity(plant.group,{id,kind:"ecological-resident",name:plant.kind==="tree"?"Solar Commons Tree":"Solar Commons Understory Plant",parentId:habitatId,tags:["ecology","habitat-resident","flora",plant.kind],persistence:"world",material:"living-plant",metadata:{category:"flora",species:plant.kind,habitatId,phase:plant.phase},state:{alive:true}});
      residentRecords.push({id,category:"flora",species:plant.kind,object:plant.group});
    });
    animals.forEach((animal,index)=>{
      const id=habitatId+":fauna:"+animal.kind+"-"+String(index+1).padStart(3,"0");
      animal.group.name=id;
      animal.group.userData.krEcologyResident={id,category:"fauna",species:animal.kind,habitatId};
      WorldService.registerEntity(animal.group,{id,kind:"ecological-resident",name:"Solar Commons "+animal.kind, parentId:habitatId,tags:["ecology","habitat-resident","actor","living-actor","fauna",animal.kind],persistence:"world",material:"living-organism",metadata:{category:"fauna",species:animal.kind,habitatId},state:{alive:true,behavior:"ambient"}});
      residentRecords.push({id,category:"fauna",species:animal.kind,object:animal.group});
    });
    npcs.forEach((npc,index)=>{
      const id=habitatId+":staff:"+npc.name.toLowerCase();
      npc.group.name=id;
      npc.group.userData.krEcologyResident={id,category:"staff",role:npc.dialogueLines&&npc.dialogueLines[0]||"habitat staff",habitatId};
      WorldService.registerEntity(npc.group,{id,kind:"ecological-resident",name:"Solar Commons "+npc.name,parentId:habitatId,tags:["ecology","habitat-resident","actor","living-actor","staff","npc"],persistence:"world",material:"living-person",metadata:{category:"staff",role:npc.name,habitatId},state:{alive:true,interactive:true}});
      residentRecords.push({id,category:"staff",species:npc.name,object:npc.group});
    });
    dome.userData.krEcologicalHabitat.residentIds=residentRecords.map(record=>record.id);
    dome.userData.krEcologicalHabitat.population={flora:plants.length,fauna:animals.length,staff:npcs.length,total:residentRecords.length};
    WorldService.registerEntity(dome,{id:habitatId,kind:"ecological-habitat",name:"Solar Commons Biosphere",tags:["ecology","habitat","biodome","enclosed-environment"],persistence:"world",material:"geodesic-glass",metadata:dome.userData.krEcologicalHabitat,state:{active:true,interiorEcology:true,population:dome.userData.krEcologicalHabitat.population}});
    g.userData.biosphere.residents=residentRecords;
    return g;
  }

  function createLastStopDiner(stationGroup) {
    const diner=new THREE.Group();diner.name="KR_THE_LAST_STOP_DINER";stationGroup.add(diner);
    const mat=(c,m=.25,r=.65)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r});
    const floor=mat(0x34434a,.5,.48),teal=mat(0x267f83,.45,.38),orange=mat(0xe17a45,.35,.46),cream=mat(0xe7d7b5),dark=mat(0x25333b,.55,.45);
    const glass=new THREE.MeshStandardMaterial({color:0x6ec6d4,metalness:.5,roughness:.2,transparent:true,opacity:.34,side:THREE.DoubleSide});
    const neon=new THREE.MeshBasicMaterial({color:0xff9a62});
    function box(w,h,d,m,x,y,z){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);if(h>=.68)o.userData.krSolidCollider=true;o.position.set(x,y,z);diner.add(o);return o;}
    function cyl(rt,rb,h,m,x,y,z,n=12){const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m);o.position.set(x,y,z);diner.add(o);return o;}
    box(82,.8,58,floor,0,5,0);box(82,1,1,teal,0,5.6,-29);box(82,1,1,teal,0,5.6,29);box(1,1,58,teal,-41,5.6,0);
    // Continuous glass frontage with a central, automatic two-panel sliding door.
    box(1,1,20,teal,41,5.6,-19);box(1,1,20,teal,41,5.6,19);
    box(.18,7.8,6.7,glass,41,9.55,-5.35);box(.18,7.8,6.7,glass,41,9.55,5.35);
    const doorFrame=mat(0xd5a45b,.68,.3);
    box(.28,8,.35,orange,41.35,9.55,-8.95);box(.28,8,.35,orange,41.35,9.55,8.95);
    box(.35,.5,18.2,cream,41.35,13.55,0);
    const slidingDoor=new THREE.Group();slidingDoor.name="KR_LAST_STOP_GLASS_SLIDING_DOOR";slidingDoor.position.set(41.22,5.62,0);diner.add(slidingDoor);
    const leftPanel=new THREE.Mesh(new THREE.BoxGeometry(.14,6.65,2.02),glass);leftPanel.userData.krSolidCollider=true;leftPanel.position.set(0,3.33,-1.01);slidingDoor.add(leftPanel);
    const rightPanel=new THREE.Mesh(new THREE.BoxGeometry(.14,6.65,2.02),glass);rightPanel.userData.krSolidCollider=true;rightPanel.position.set(0,3.33,1.01);slidingDoor.add(rightPanel);
    for(const z of [-1,1]){const stile=new THREE.Mesh(new THREE.BoxGeometry(.2,6.75,.13),doorFrame);stile.position.set(.04,3.35,z*1.96);slidingDoor.add(stile);}
    const doorHandle=new THREE.Mesh(new THREE.SphereGeometry(.1,8,6),doorFrame);doorHandle.position.set(.18,3.2,0);slidingDoor.add(doorHandle);
    slidingDoor.userData={leftPanel,rightPanel,openAmount:0};diner.userData.entryDoor=slidingDoor;
    box(82,.7,58,dark,0,15,0);
    for(const x of [-30,-15,0,15,30]){box(11,7,.28,glass,x,10.2,-28.35);box(.22,7,.35,orange,x+5.5,10.2,-28.3);}
    for(const x of [-35,-21,-7,7,21,35]){box(.32,.4,57,cream,x,14.45,0);box(4.5,.12,1.1,neon,x,14.15,0);}
    box(28,4,.55,dark,0,12.5,-27.2);box(25,2.5,.12,neon,0,12.55,-27.58);
    box(31,1.1,3,teal,0,7.2,-13.5);box(31.4,.22,3.25,cream,0,7.86,-13.5);
    for(let x=-13;x<=13;x+=4.3){cyl(.62,.72,.28,orange,x,6.2,-9.7,10);cyl(.12,.12,1,dark,x,5.65,-9.7,8);}
    box(23,4.2,.7,dark,0,10.1,-20.5);box(18,.28,5.5,cream,0,8.3,-22.5);box(13,.35,4,dark,0,8.65,-22.5);
    for(let x=-5;x<=5;x+=2.5)box(1.1,.12,3.2,orange,x,8.9,-22.5);for(const x of [-8,8])cyl(.34,.5,5.5,dark,x,13,-21.5,10);
    box(27,.18,20,dark,18,5.52,13);
    for(let x=7;x<30;x+=4)for(let z=5;z<22;z+=4)box(3.8,.08,3.8,((Math.round(x/4)+Math.round(z/4))%2)?teal:orange,x,5.66,z);
    box(24,.8,4,dark,18,6,25);for(let x=8;x<=28;x+=5)box(.35,2.5,.35,neon,x,7.2,25);
    for(const z of [-2,7,17])for(const x of [-29,-19]){box(7,1.4,3.2,orange,x,6.6,z);box(5.4,.3,5.4,cream,x,7.35,z-2.4);cyl(.14,.18,1.4,dark,x,6,z-2.4,8);}
    // Keep the apron-to-diner route open: remove the old boxed-in hangar corridor.
    for(let z=-8;z<=8;z+=4)box(.5,.25,1.8,neon,41.45,7,z);
    // Level outdoor orbital truck-stop apron with three marked parking pads.
    const apronMat=mat(0x46545a,.58,.62),padMat=mat(0x26383f,.68,.42),lineMat=new THREE.MeshBasicMaterial({color:0xf0d6a0});
    box(116,.8,96,apronMat,96,5,0);
    box(116,.18,1.1,teal,96,5.48,-47.5);box(116,.18,1.1,teal,96,5.48,47.5);
    box(.9,.18,96,teal,38,5.48,0);box(.9,.18,96,teal,154,5.48,0);
    function parkingPad(x,label){
      box(25,.16,25,padMat,x,5.52,0);
      for(const side of [-1,1]){box(25,.09,.22,lineMat,x,5.66,side*11.8);box(.22,.09,25,lineMat,x+side*11.8,5.66,0);}
      const beacon=cyl(.22,.3,2.2,neon,x,6.7,-14,8);
      const lamp=new THREE.PointLight(0x83e8d7,.7,18);lamp.position.set(x,8,-14);diner.add(lamp);
      const marker=box(3,.12,.5,cream,x,5.72,14);marker.userData.parkingLabel=label;
    }
    parkingPad(82,"PLAYER RV");parkingPad(116,"DOCK 02");parkingPad(145,"DOCK 03");
    // Slim exterior jambs frame the glass entrance without obstructing the walkway.
    box(.28,8,.28,orange,41.4,9.5,-9.05);box(.28,8,.28,orange,41.4,9.5,9.05);
    box(.25,.2,13,neon,41.78,13.05,0);
    for(const x of [55,105,140]){cyl(.16,.24,8,dark,x,9.5,-39,8);const lamp=new THREE.PointLight(0xffc77d,1.2,26);lamp.position.set(x,14,-39);diner.add(lamp);cyl(.34,.34,.22,neon,x,13.65,-39,8);}
    diner.userData.exterior={name:"Last Stop Orbital Parking Apron",bounds:{minX:38,maxX:154,minZ:-47,maxZ:47},parkingPads:[82,116,145]};
    diner.userData.hangarPosition=new THREE.Vector3(82,7.3,0);
    function part(g,geo,m,x,y,z){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;}
    // Beef, the grease-loving alien bear cook.
    const beef=new THREE.Group();beef.name="KR_NPC_BEEF";beef.userData.krNpc=true;beef.position.set(-5,5.92,-16);diner.add(beef);
    const fur=mat(0x79513b,.05,.95),fur2=mat(0xa97854,.05,.92),black=mat(0x24252a),apron=mat(0x303b3b),eye=mat(0xf2d8a0);
    part(beef,new THREE.CapsuleGeometry(.78,1,4,8),fur,0,1.15,0);part(beef,new THREE.SphereGeometry(.86,12,9),fur,0,2.45,-.08);
    for(const side of [-1,1]){part(beef,new THREE.SphereGeometry(.34,8,6),fur,side*.68,3,-.04);part(beef,new THREE.SphereGeometry(.18,8,6),fur2,side*.68,3,-.12);part(beef,new THREE.SphereGeometry(.11,8,6),eye,side*.32,2.55,-.78);part(beef,new THREE.SphereGeometry(.055,8,6),black,side*.32,2.55,-.88);const arm=part(beef,new THREE.CapsuleGeometry(.22,.7,3,7),fur,side*.9,1.75,-.12);arm.rotation.z=side*-.24;}
    part(beef,new THREE.SphereGeometry(.4,9,7),fur2,0,2.22,-.75);part(beef,new THREE.SphereGeometry(.18,8,6),black,0,2.35,-1.05);part(beef,new THREE.BoxGeometry(1.35,1.1,.16),apron,0,1,-.52);part(beef,new THREE.BoxGeometry(.6,.16,.12),cream,0,1.12,-.63);
    const pan=part(beef,new THREE.CylinderGeometry(.42,.42,.12,12),dark,1.25,1.55,-.3);pan.rotation.x=Math.PI/2;const handle=part(beef,new THREE.CylinderGeometry(.06,.06,.8,8),cream,1.65,1.55,-.3);handle.rotation.z=Math.PI/2;
    beef.rotation.y=Math.PI;beef.userData.characterName="Beef";beef.userData.role="Alien bear cook and bartender";beef.userData.personality="Loves grease";
    // Clovs, ebony 1960s-mod diner regular.
    const clovs=new THREE.Group();clovs.name="KR_NPC_CLOVS";clovs.userData.krNpc=true;clovs.position.set(18,5.75,11.2);diner.add(clovs);
    const skin=mat(0x633a2c,.05,.82),skinLight=mat(0x8b5842,.05,.8),hair=mat(0x171a25,.05,.52),dress=mat(0x35a7a1,.18,.48),white=mat(0xf1dfc5);
    part(clovs,new THREE.CapsuleGeometry(.42,.78,4,8),dress,0,1.05,0);part(clovs,new THREE.SphereGeometry(.37,12,9),skin,0,2.05,-.02);part(clovs,new THREE.SphereGeometry(.46,12,8),hair,0,2.35,.02);part(clovs,new THREE.SphereGeometry(.29,10,7),hair,0,2.62,.13);
    const clovsArms=[];
    for(const side of [-1,1]){part(clovs,new THREE.SphereGeometry(.105,8,6),skinLight,side*.37,2,-.03);part(clovs,new THREE.SphereGeometry(.045,8,6),white,side*.14,2.12,-.34);part(clovs,new THREE.SphereGeometry(.025,6,5),hair,side*.14,2.12,-.38);const arm=part(clovs,new THREE.CapsuleGeometry(.12,.58,3,7),skin,side*.5,1.48,-.02);arm.rotation.z=side*-.38;clovsArms.push({arm,side});part(clovs,new THREE.CapsuleGeometry(.13,.55,3,7),skin,side*.17,.28,0);part(clovs,new THREE.BoxGeometry(.36,.14,.55),white,side*.17,-.1,-.04);}
    part(clovs,new THREE.BoxGeometry(.72,.12,.08),white,0,1.58,-.32);part(clovs,new THREE.SphereGeometry(.055,8,6),orange,0,1.62,-.4);
    // Gold cross necklace.
    const gold=mat(0xd7ad43,.72,.28),chain=part(clovs,new THREE.TorusGeometry(.23,.025,5,20,Math.PI),gold,0,1.88,-.39);chain.rotation.z=Math.PI;
    part(clovs,new THREE.BoxGeometry(.11,.42,.075),gold,0,1.43,-.48);
    part(clovs,new THREE.BoxGeometry(.31,.105,.085),gold,0,1.49,-.49);
    clovs.userData.danceArms=clovsArms;
    clovs.userData.characterName="Clovs";clovs.userData.role="Diner regular and dance-floor enthusiast";clovs.userData.style="1960s mod";
    const jukebox=new THREE.Group();jukebox.name="KR_JUKEBOX";jukebox.position.set(33,5.7,20);diner.add(jukebox);const jbody=new THREE.Mesh(new THREE.BoxGeometry(2.1,3.8,1),dark);jbody.position.y=1.9;jukebox.add(jbody);const jglass=new THREE.Mesh(new THREE.BoxGeometry(1.65,1.6,.12),neon);jglass.position.set(0,2.55,-.56);jukebox.add(jglass);
    diner.userData.npcs={beef,clovs};diner.userData.name="The Last Stop";return diner;
  }
  // ============================================================
  // LAST STOP ORBITAL DOCK SCENE
  // ============================================================
  function createLastStopDockScene(stationGroup,diner) {
    const root=new THREE.Group();root.name="KR_LAST_STOP_DOCK_SCENE";stationGroup.add(root);
    const mat=(c,m=.18,r=.72)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r});
    const cream=mat(0xe8d5ae),teal=mat(0x287f83,.42,.42),orange=mat(0xe87943,.28,.48),dark=mat(0x26343b,.42,.55),steel=mat(0x87949a,.72,.36),gold=mat(0xd9b04c,.7,.3);
    const glass=new THREE.MeshStandardMaterial({color:0x8bd8e3,transparent:true,opacity:.25,metalness:.25,roughness:.2,side:THREE.DoubleSide});
    const pink=mat(0xe78bb5,.08,.76),pinkLight=mat(0xf5b7d1,.04,.72),frog=mat(0x83a95c,.05,.82),black=mat(0x20272c,.12,.8),white=mat(0xf1e7d2),hair=mat(0xd9b76a,.05,.72);
    function mesh(g,geo,m,x,y,z){const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;}
    function box(g,w,h,d,m,x,y,z){const o=mesh(g,new THREE.BoxGeometry(w,h,d),m,x,y,z);if(h>=.72)o.userData.krSolidCollider=true;return o;}
    function sphere(g,r,m,x,y,z,n=12){return mesh(g,new THREE.SphereGeometry(r,n,8),m,x,y,z);}
    function cyl(g,r1,r2,hh,m,x,y,z,n=10){return mesh(g,new THREE.CylinderGeometry(r1,r2,hh,n),m,x,y,z);}
    function alien(name,skin,clothes,x,z,scale=1){const g=new THREE.Group();g.name=name;g.position.set(x,5.58,z);g.scale.setScalar(scale);root.add(g);mesh(g,new THREE.CapsuleGeometry(.42,.72,4,8),clothes,0,1.02,0);sphere(g,.43,skin,0,2.05,-.02);sphere(g,.12,skin,-.49,2.1,-.03);sphere(g,.12,skin,.49,2.1,-.03);for(const side of [-1,1]){sphere(g,.065,white,side*.16,2.12,-.39,8);sphere(g,.032,black,side*.16,2.12,-.45,8);const arm=mesh(g,new THREE.CapsuleGeometry(.105,.56,3,7),skin,side*.48,1.45,-.02);arm.rotation.z=side*-.28;mesh(g,new THREE.CapsuleGeometry(.12,.52,3,7),skin,side*.17,.25,0);}g.userData.characterName=name;return g;}
    // Seated alien patrons inside the diner booths.
    const patrons=[],skins=[mat(0x91b5a0),mat(0x9b8ac3),mat(0xc3a16c),mat(0x7eabbc),mat(0xb2a1a0),mat(0x91a45d)],outfits=[mat(0x385f78),mat(0x8a4f48),mat(0x5d7862),mat(0x8a6b9b),mat(0xc17b42),mat(0x43515a)],spots=[[-29,-2],[-19,-2],[-29,7],[-19,7],[-29,17],[-19,17]];
    for(let i=0;i<spots.length;i++){const [x,z]=spots[i],g=new THREE.Group();g.name="KR_DINER_PATRON_"+(i+1);g.userData.krNpc=true;g.position.set(x,5.7,z);diner.add(g);mesh(g,new THREE.CapsuleGeometry(.34,.58,3,7),outfits[i],0,.92,0);sphere(g,.35,skins[i],0,1.8,-.03);for(const side of [-1,1]){sphere(g,.055,white,side*.13,1.84,-.33,8);sphere(g,.026,black,side*.13,1.84,-.375,8);const arm=mesh(g,new THREE.CapsuleGeometry(.09,.45,3,6),skins[i],side*.38,1.22,-.08);arm.rotation.z=side*-.62;mesh(g,new THREE.CapsuleGeometry(.11,.5,3,6),outfits[i],side*.14,.25,.12);}box(g,2.4,.16,1.6,cream,0,1.22,-1.35);cyl(g,.12,.12,.25,orange,.65,1.42,-1.35,8);g.userData.phase=i*.83;patrons.push(g);}
    // Barred jail for Mia.
    const jail=new THREE.Group();jail.name="KR_LAST_STOP_JAIL";jail.position.set(58,5.58,-25);root.add(jail);
    box(jail,12,.45,10,dark,0,.22,0);box(jail,12,.35,10,teal,0,6.5,0);box(jail,12,5.8,.35,teal,0,3.35,-4.85);box(jail,.35,5.8,9,teal,-5.85,3.35,0);box(jail,.35,5.8,9,teal,5.85,3.35,0);
    for(let x=-4.9;x<=5;x+=1.15)cyl(jail,.065,.065,5.7,steel,x,3.35,4.75,8);
    // Proper jail frontage, readable sign, and simple prison furnishings.
    box(jail,5,.65,.22,dark,0,7.1,0);
    const signCanvas=document.createElement("canvas");signCanvas.width=768;signCanvas.height=192;
    const signCtx=signCanvas.getContext("2d");signCtx.fillStyle="#24343b";signCtx.fillRect(0,0,768,192);signCtx.strokeStyle="#e9b45c";signCtx.lineWidth=12;signCtx.strokeRect(8,8,752,176);
    signCtx.fillStyle="#f4e4bd";signCtx.font="bold 104px sans-serif";signCtx.textAlign="center";signCtx.textBaseline="middle";signCtx.fillText("SPACE JAIL",384,98);
    const signTexture=new THREE.CanvasTexture(signCanvas);const signMaterial=new THREE.MeshBasicMaterial({map:signTexture,side:THREE.DoubleSide});
    const jailSign=new THREE.Mesh(new THREE.PlaneGeometry(5.4,1.35),signMaterial);jailSign.position.set(0,7.15,5.12);jail.add(jailSign);
    // Bunk bed along the left wall.
    box(jail,3.2,.22,1.35,steel,-3.75,1.25,-1.35);box(jail,3.05,.32,1.2,mat(0xb9c6c8),-3.75,1.5,-1.35);
    box(jail,3.2,.12,.12,gold,-3.75,.78,-2.02);box(jail,.12,.9,1.35,steel,-5.25,1.05,-1.35);
    // Compact sink and toilet against the back wall.
    box(jail,1.25,.18,.85,steel,4.25,2.05,-3.65);cyl(jail,.2,.2,.5,white,4.25,1.72,-3.65,12);
    sphere(jail,.48,white,1.9,.75,-3.55);box(jail,.9,1.15,.55,white,1.9,1.35,-4.05);cyl(jail,.17,.17,.24,steel,1.9,1.96,-3.65,10);
    const mia=alien("KR_NPC_MIA",pink,pinkLight,0,0,.92);jail.add(mia);mia.position.set(0,.35,1.35);mia.rotation.y=Math.PI;sphere(mia,.18,pinkLight,-.2,2.43,-.04);sphere(mia,.18,pinkLight,.2,2.43,-.04);
    const miaSkirt=mesh(mia,new THREE.CylinderGeometry(.55,.72,.42,10),pinkLight,0,.65,0);miaSkirt.rotation.x=Math.PI/2;mia.userData.role="Pink humanoid troll alien prisoner";mia.userData.characterName="Mia";mia.userData.walkPhase=0;
    // Benis, frog-like humanoid sheriff.
    const benis=alien("KR_NPC_BENIS",frog,mat(0x76614b),68,-17,1.03);sphere(benis,.28,frog,-.25,2.48,-.02);sphere(benis,.28,frog,.25,2.48,-.02);sphere(benis,.12,white,-.25,2.52,-.25);sphere(benis,.12,white,.25,2.52,-.25);sphere(benis,.055,black,-.25,2.52,-.35);sphere(benis,.055,black,.25,2.52,-.35);cyl(benis,.48,.52,.2,mat(0x604b37),0,2.72,0);cyl(benis,.28,.34,.48,mat(0x604b37),0,2.98,0);sphere(benis,.13,gold,.24,1.85,-.38,8);benis.userData.role="Frog-like humanoid space sheriff";benis.userData.characterName="Benis";
    // Winged semi with rocket cargo booster.
    const truck=new THREE.Group();truck.name="KR_WINGED_SPACE_SEMI";truck.position.set(119,5.62,24);truck.rotation.y=-Math.PI/2;root.add(truck);
    box(truck,23,3.4,5.2,teal,0,3.1,0);box(truck,14,2.2,4.8,cream,4,5.85,0);box(truck,6.8,3.7,4.7,orange,-7.3,3.65,0);box(truck,4.7,2.1,4.35,teal,-7.3,5.8,0);box(truck,2.4,1.5,.12,glass,-7.3,5.85,-2.22);box(truck,2.4,1.5,.12,glass,-7.3,5.85,2.22);
    for(const x of [-9.4,-5.3,1.5,7.5])for(const side of [-1,1]){cyl(truck,.92,.92,.45,black,x,1.05,side*2.65,12).rotation.x=Math.PI/2;cyl(truck,.38,.38,.48,steel,x,1.05,side*2.68,12).rotation.x=Math.PI/2;}
    const ws=new THREE.Shape();ws.moveTo(-3,-2);ws.lineTo(7,-11);ws.lineTo(12,-12);ws.lineTo(8,-2);ws.lineTo(8,2);ws.lineTo(12,12);ws.lineTo(7,11);ws.lineTo(-3,2);ws.closePath();const wg=new THREE.ExtrudeGeometry(ws,{depth:.22,bevelEnabled:false});const wings=new THREE.Mesh(wg,orange);wings.rotation.x=Math.PI/2;wings.position.set(1,3.5,0);truck.add(wings);box(truck,4,.5,9,teal,10,4.3,0);cyl(truck,1.25,1.25,13,steel,3,7.1,0,12).rotation.z=Math.PI/2;cyl(truck,.05,1.25,2,orange,-4.5,7.1,0,12).rotation.z=-Math.PI/2;
    for(const side of [-1,1]){const fin=mesh(truck,new THREE.ConeGeometry(1.2,2.2,4),orange,7,7.1,side*1.1);fin.rotation.z=Math.PI/2;}
    // Refuelling pump, rig owner, and grey alien in blonde wig and go-go outfit.
    const owner=alien("KR_NPC_RIG_OWNER",mat(0xb5a18c),mat(0x394e60),101,13,1);owner.userData.role="Owner of the winged space rig, refuelling the truck";
    const pump=new THREE.Group();pump.name="KR_SPACE_FUEL_PUMP";pump.position.set(97,5.58,13);root.add(pump);box(pump,1.6,2.8,1.25,orange,0,1.4,0);box(pump,1.1,.55,.12,dark,0,2.1,-.66);box(pump,.7,.3,.08,glass,0,2.12,-.74);const hose=mesh(pump,new THREE.TorusGeometry(.48,.07,8,18,Math.PI*1.25),black,.92,1.25,.1);hose.rotation.z=Math.PI/2;box(pump,.16,.6,.16,steel,1.15,1.1,.1);box(pump,.22,.55,.22,gold,1.28,1.4,.08);
    owner.rotation.y=Math.PI/2;
    const woman=alien("KR_NPC_BLONDE_WIG_ALIEN",mat(0x858b8d),orange,105,10,.96);woman.userData.role="Grey alien wearing blonde wig, tube top and go-go skirt";sphere(woman,.48,hair,0,2.38,-.02);for(let i=0;i<9;i++){const a=i/9*Math.PI*2;sphere(woman,.2,hair,Math.cos(a)*.35,2.48,Math.sin(a)*.3,8);}box(woman,.7,.28,1,orange,0,1.3,-.02);const skirt=mesh(woman,new THREE.CylinderGeometry(.48,.68,.5,10),white,0,.72,0);skirt.rotation.x=Math.PI/2;
    const hoseLine=mesh(root,new THREE.CylinderGeometry(.055,.055,5,8),black,99,6.6,15);hoseLine.rotation.z=Math.PI/2;
    truck.userData.description="Winged long-haul space semi with rocket cargo booster";root.userData={jail,benis,mia,truck,owner,woman,pump,patrons};return root;
  }

