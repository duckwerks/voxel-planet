  // ============================================================
  // PROCEDURAL SPACECRAFT
  // ============================================================

  // HAVEN OCEAN & MARITIME INFRASTRUCTURE
  function createHavenMaritimeInfrastructure(world){
    const water=new THREE.Mesh(new THREE.SphereGeometry(CONFIG.planetRadius-.85,112,80),new THREE.MeshPhysicalMaterial({color:0x238fa5,metalness:.08,roughness:.19,clearcoat:.92,clearcoatRoughness:.12,transparent:true,opacity:.76,depthWrite:false}));
    water.name="KR_HAVEN_GLOBAL_OCEAN";water.userData.noCameraCollision=true;water.renderOrder=2;world.add(water);
    const lat=.02,lon=1.75,normal=new THREE.Vector3(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon)).normalize();
    const port=new THREE.Group();port.name="KR_L_ASTROLABE_OFFSHORE_SPACEPORT";port.position.copy(normal).multiplyScalar(CONFIG.planetRadius-.35);port.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
    port.userData.walkBounds={minX:-34,maxX:34,minZ:-26,maxZ:26,floorY:3.15,launchX:-999};port.userData.krPhysicsProfile={id:"l-astrolabe",kind:"offshore-spaceport",massKg:8600000,densityKgM3:780,structuralStrength:8,material:"steel-composite"};world.add(port);havenPortRoot=port;
    const steel=new THREE.MeshStandardMaterial({color:0x526a76,metalness:.72,roughness:.38}),ivory=new THREE.MeshStandardMaterial({color:0xd7d0bd,metalness:.28,roughness:.58}),blue=new THREE.MeshStandardMaterial({color:0x247f91,metalness:.5,roughness:.32}),orange=new THREE.MeshStandardMaterial({color:0xd87943,metalness:.32,roughness:.45}),dark=new THREE.MeshStandardMaterial({color:0x263943,metalness:.48,roughness:.62}),glass=new THREE.MeshStandardMaterial({color:0x83d5df,metalness:.25,roughness:.16,transparent:true,opacity:.42}),amber=new THREE.MeshBasicMaterial({color:0xffc66e});
    const deck=new THREE.Mesh(new THREE.BoxGeometry(76,1.8,56),steel);deck.position.y=2.05;deck.userData.krSolidCollider=true;port.add(deck);
    const deckTop=new THREE.Mesh(new THREE.BoxGeometry(73,.12,53),ivory);deckTop.position.y=3;deckTop.userData.krWalkableSurface="l-astrolabe-deck";port.add(deckTop);
    for(const x of [-30,-15,0,15,30]){const pontoon=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.55,52,10),blue);pontoon.rotation.x=Math.PI/2;pontoon.position.set(x,-1.4,0);port.add(pontoon);for(const z of [-23,23]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.38,.55,4.8,8),steel);leg.position.set(x,-1,z);port.add(leg);}}
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(13,13,.34,48),dark);pad.position.set(0,3.15,2);pad.userData.krSolidCollider=true;pad.userData.krWalkableSurface="l-astrolabe-landing-pad";port.add(pad);
    const padRing=new THREE.Mesh(new THREE.TorusGeometry(11.2,.22,6,64),amber);padRing.rotation.x=Math.PI/2;padRing.position.set(0,3.38,2);port.add(padRing);
    for(const x of [-15,15])for(const z of [-18,18]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,4,8),amber);b.position.set(x,4.7,z);port.add(b);}
    const tower=new THREE.Group();tower.position.set(-27,3.1,15);port.add(tower);
    const tb=new THREE.Mesh(new THREE.BoxGeometry(8,8,8),ivory);tb.position.y=4;tb.userData.krSolidCollider=true;tb.userData.krWalkableSurface="l-astrolabe-tower-roof";tower.add(tb);
    const tg=new THREE.Mesh(new THREE.BoxGeometry(8.25,2.5,8.25),glass);tg.position.y=8.7;tower.add(tg);
    const tr=new THREE.Mesh(new THREE.CylinderGeometry(5.8,5.8,.8,8),blue);tr.position.y=10.3;tr.userData.krSolidCollider=true;tr.userData.krWalkableSurface="l-astrolabe-tower-cap";tower.add(tr);
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,8,8),steel);mast.position.y=14.5;tower.add(mast);
    const shed=new THREE.Mesh(new THREE.BoxGeometry(17,5,8),ivory);shed.position.set(22,5.5,17);shed.userData.krSolidCollider=true;shed.userData.krWalkableSurface="l-astrolabe-shed-roof";port.add(shed);
    const crane=new THREE.Group();crane.position.set(28,3.2,-15);port.add(crane);
    const cp=new THREE.Mesh(new THREE.BoxGeometry(.8,12,.8),blue);cp.position.y=6;crane.add(cp);
    const ca=new THREE.Mesh(new THREE.BoxGeometry(12,.65,.65),blue);ca.position.set(5,11.5,0);crane.add(ca);
    const hook=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,5,6),steel);hook.position.set(9,8.5,0);crane.add(hook);
    const signCanvas=document.createElement("canvas");signCanvas.width=1024;signCanvas.height=256;const ctx=signCanvas.getContext("2d");
    ctx.fillStyle="#142b36";ctx.fillRect(0,0,1024,256);ctx.fillStyle="#f2dfb3";ctx.font="bold 76px Georgia";ctx.textAlign="center";ctx.fillText("L'ASTROLABE",512,112);ctx.font="32px monospace";ctx.fillStyle="#80cbd2";ctx.fillText("PORT SPATIAL OFFSHORE  •  HAVEN",512,182);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(25,6.25),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(signCanvas),side:THREE.DoubleSide}));sign.position.set(0,9,-26);port.add(sign);
    // Mainland coastal terminal, 92 m along the equatorial sea lane from L'Astrolabe.
    const portBaseRadius=CONFIG.planetRadius-.35,shoreDistanceAlong=92,shoreAngle=shoreDistanceAlong/portBaseRadius,shoreRadius=CONFIG.planetRadius+2.1;
    const shore=new THREE.Group();shore.name="KR_HAVEN_MAINLAND_SHIPPING_DOCK";
    shore.position.set(0,shoreRadius*Math.cos(shoreAngle)-portBaseRadius,-shoreRadius*Math.sin(shoreAngle));
    shore.rotation.x=-shoreAngle;shore.userData.walkBounds={minX:-18,maxX:18,minZ:-17,maxZ:53,floorY:1.12,launchX:-999};
    shore.userData.krPhysicsProfile={id:"haven-shipping-dock",kind:"coastal-port",massKg:1250000,densityKgM3:820,structuralStrength:5,material:"timber-steel"};port.add(shore);havenShoreDockRoot=shore;
    const quay=new THREE.Mesh(new THREE.BoxGeometry(32,1.1,25),ivory);quay.position.set(0,.55,0);quay.userData.krSolidCollider=true;quay.userData.krWalkableSurface="quai-main-quay";shore.add(quay);
    const pierWood=new THREE.MeshStandardMaterial({color:0x9b7951,roughness:.92});
    const dockPileMat=new THREE.MeshStandardMaterial({color:0x554b3c,roughness:1});
    for(let z=10;z<=50;z+=10){const sag=Math.sqrt(shoreRadius*shoreRadius-z*z)-shoreRadius,angle=Math.asin(z/shoreRadius),segment=new THREE.Group();segment.position.set(0,sag,z);segment.rotation.x=angle;shore.add(segment);
      const pierDeck=new THREE.Mesh(new THREE.BoxGeometry(9,1,11),pierWood);pierDeck.position.y=.5;pierDeck.userData.krSolidCollider=true;pierDeck.userData.krWalkableSurface="quai-pier-segment-"+z;segment.add(pierDeck);
      for(const x of [-4.2,4.2]){const railPost=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,1.2,6),steel);railPost.position.set(x,1.1,0);segment.add(railPost);const rail=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,10),steel);rail.position.set(x,1.65,0);segment.add(rail);}
      for(const x of [-4,4])for(const zz of [-4.5,4.5]){const pile=new THREE.Mesh(new THREE.CylinderGeometry(.25,.34,4.5,8),dockPileMat);pile.position.set(x,-1.7,zz);segment.add(pile);}
    }
    const pierEdge=new THREE.Mesh(new THREE.BoxGeometry(11,.42,3),steel);pierEdge.position.set(0,Math.sqrt(shoreRadius*shoreRadius-50.5*50.5)-shoreRadius+1.05,50.5);shore.add(pierEdge);
    const terminal=new THREE.Mesh(new THREE.BoxGeometry(14,5.4,10),ivory);terminal.position.set(-7,3.25,-5);terminal.userData.krSolidCollider=true;terminal.userData.krWalkableSurface="quai-terminal-roof";shore.add(terminal);
    const terminalGlass=new THREE.Mesh(new THREE.BoxGeometry(14.2,2.2,.12),glass);terminalGlass.position.set(-7,4.1,-10.08);shore.add(terminalGlass);
    const awning=new THREE.Mesh(new THREE.BoxGeometry(16,.45,7),blue);awning.position.set(-7,6.1,-3);shore.add(awning);
    for(let i=0;i<3;i++){const cargo=new THREE.Mesh(new THREE.BoxGeometry(4.5,2.8,6),[orange,blue,ivory][i]);cargo.position.set(9,1.95,-7+i*7);cargo.userData.krSolidCollider=true;shore.add(cargo);}
    for(const x of [-12,12]){const bollard=new THREE.Mesh(new THREE.CylinderGeometry(.28,.34,1.15,8),steel);bollard.position.set(x,1.05,49);shore.add(bollard);}
    const dockSignCanvas=document.createElement("canvas");dockSignCanvas.width=768;dockSignCanvas.height=192;const dockSignCtx=dockSignCanvas.getContext("2d");dockSignCtx.fillStyle="#24333a";dockSignCtx.fillRect(0,0,768,192);dockSignCtx.fillStyle="#f3dfb6";dockSignCtx.font="bold 54px Georgia";dockSignCtx.textAlign="center";dockSignCtx.fillText("QUAI DE HAVEN",384,83);dockSignCtx.font="23px monospace";dockSignCtx.fillStyle="#9dd5d6";dockSignCtx.fillText("PORT MARITIME  •  SHIPPING DOCK",384,139);
    const dockSign=new THREE.Mesh(new THREE.PlaneGeometry(17,4.25),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(dockSignCanvas),side:THREE.DoubleSide}));dockSign.position.set(0,7,-10.12);shore.add(dockSign);
    const dockLampMat=new THREE.MeshBasicMaterial({color:0xffc66e});for(const x of [-4,4]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.09,.12,4,8),steel);post.position.set(x,2.7,48);shore.add(post);const lamp=new THREE.Mesh(new THREE.SphereGeometry(.34,10,8),dockLampMat);lamp.position.set(x,4.8,48);shore.add(lamp);}
    const marker=new THREE.Group();marker.name="KR_L_ASTROLABE_LANDING_MARKER";marker.position.set(0,3.55,2);
    const mr=new THREE.Mesh(new THREE.TorusGeometry(12,.28,6,64),new THREE.MeshBasicMaterial({color:0xffc66e,transparent:true,opacity:.88,depthWrite:false}));mr.rotation.x=Math.PI/2;marker.add(mr);
    const mb=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,22,6),new THREE.MeshBasicMaterial({color:0x8fe4ec,transparent:true,opacity:.5,depthWrite:false}));mb.position.y=12;marker.add(mb);port.add(marker);havenPortLandingMarker=marker;
    const boat=new THREE.Group();boat.name="KR_HAVEN_EIGHT_PERSON_PASSENGER_LAUNCH";
    const hull=new THREE.Mesh(new THREE.BoxGeometry(7.8,2.3,24),blue);hull.position.y=.15;hull.userData.krSolidCollider=true;boat.add(hull);
    const bow=new THREE.Mesh(new THREE.ConeGeometry(4,5.8,4),blue);bow.rotation.x=Math.PI/2;bow.position.set(0,.15,-14);boat.add(bow);
    const bd=new THREE.Mesh(new THREE.BoxGeometry(7.1,.35,21),ivory);bd.position.y=1.45;bd.userData.krSolidCollider=true;bd.userData.krWalkableSurface="passenger-launch-deck";boat.add(bd);
    for(const side of [-1,1]){for(let z=-9;z<=9;z+=3){const rail=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,1.05,6),steel);rail.position.set(side*3.35,2.05,z);boat.add(rail);}const top=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,19),steel);top.position.set(side*3.35,2.55,0);boat.add(top);}
    const seatMat=new THREE.MeshStandardMaterial({color:0xb36e4e,roughness:.85});
    for(const z of [-5,0,5,8])for(const x of [-1.75,1.75]){const seat=new THREE.Group();seat.position.set(x,1.65,z);boat.add(seat);const c=new THREE.Mesh(new THREE.BoxGeometry(1.45,.35,1.5),seatMat);c.position.y=.28;seat.add(c);const back=new THREE.Mesh(new THREE.BoxGeometry(1.45,1.05,.28),seatMat);back.position.set(0,.82,.58);seat.add(back);}
    const consoleMesh=new THREE.Mesh(new THREE.BoxGeometry(3.5,1.5,2.2),dark);consoleMesh.position.set(0,2.15,-8.2);boat.add(consoleMesh);
    const wheel=new THREE.Mesh(new THREE.TorusGeometry(.62,.075,8,24),amber);wheel.position.set(0,3.05,-8.9);wheel.rotation.x=.45;boat.add(wheel);
    const windshield=new THREE.Mesh(new THREE.BoxGeometry(5.8,1.3,.12),glass);windshield.position.set(0,3.25,-10);boat.add(windshield);
    boat.userData.walkBounds={minX:-3,maxX:3,minZ:-10.5,maxZ:10.5,floorY:1.67,launchX:-999};boat.userData.krPhysicsProfile={id:"haven-passenger-launch",kind:"boat",massKg:14500,densityKgM3:680,structuralStrength:3.5,material:"aluminium-composite"};
    const R=CONFIG.planetRadius-.35;boat.position.set(0,Math.sqrt(R*R-22*22)-R,-22);port.add(boat);maritimeBoat=boat;
    const ski=new THREE.Group();ski.name="KR_HAVEN_PERSONAL_WATERCRAFT";
    const sk=new THREE.Mesh(new THREE.CapsuleGeometry(.72,3.2,5,10),new THREE.MeshStandardMaterial({color:0xe7a64d,metalness:.35,roughness:.35}));sk.rotation.x=Math.PI/2;sk.position.y=.45;ski.add(sk);
    const ss=new THREE.Mesh(new THREE.BoxGeometry(1.05,.48,1.8),dark);ss.position.set(0,1.05,.15);ski.add(ss);
    const bars=new THREE.Mesh(new THREE.TorusGeometry(.48,.07,7,18),steel);bars.position.set(0,1.45,-1);bars.rotation.x=.6;ski.add(bars);
    ski.position.set(16,Math.sqrt(R*R-16*16-8*8)-R,8);ski.userData.krPhysicsProfile={id:"haven-personal-watercraft",kind:"personal-watercraft",massKg:420,densityKgM3:720,structuralStrength:1.8,material:"fibreglass-composite"};port.add(ski);maritimeJetski=ski;
    return port;
  }
  function updateMaritimeVehicle(delta){
    if(!maritimeDriving||!havenPortRoot)return;const vehicle=maritimeDrivingType==="jetski"?maritimeJetski:maritimeBoat;if(!vehicle)return;
    const dt=Math.min(delta,.05),throttle=(keys.w?1:0)-(keys.s?1:0),steer=(keys.a?1:0)-(keys.d?1:0),avatarLocal=maritimeDrivingType==="boat"&&playerAvatar?vehicle.worldToLocal(playerAvatar.position.clone()):null;
    maritimeHeading+=steer*(maritimeDrivingType==="jetski"?1.65:1)*dt;const speed=throttle*(maritimeDrivingType==="jetski"?23:12),R=CONFIG.planetRadius-.35,x=vehicle.position.x,z=vehicle.position.z;
    const up=new THREE.Vector3(x,Math.sqrt(Math.max(1,R*R-x*x-z*z)),z).normalize(),yawQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),maritimeHeading);
    vehicle.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),up).multiply(yawQ);const forward=new THREE.Vector3(0,0,-1).applyQuaternion(vehicle.quaternion).projectOnPlane(up).normalize();
    const nx=x+forward.x*speed*dt,nz=z+forward.z*speed*dt;if(nx*nx+nz*nz<104*104){vehicle.position.set(nx,Math.sqrt(Math.max(1,R*R-nx*nx-nz*nz))-R,nz);const nu=new THREE.Vector3(nx,R+vehicle.position.y,nz).normalize();vehicle.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),nu).multiply(yawQ);}
    if(avatarLocal&&playerAvatar){vehicle.updateWorldMatrix(true,false);playerAvatar.position.copy(vehicle.localToWorld(avatarLocal));const q=vehicle.getWorldQuaternion(new THREE.Quaternion());playerUp.set(0,1,0).applyQuaternion(q).normalize();playerHeading.set(0,0,-1).applyQuaternion(q).normalize();orientAvatar();}
    const wp=vehicle.getWorldPosition(new THREE.Vector3()),wq=vehicle.getWorldQuaternion(new THREE.Quaternion()),wu=new THREE.Vector3(0,1,0).applyQuaternion(wq).normalize(),wf=new THREE.Vector3(0,0,-1).applyQuaternion(wq).normalize();
    camera.up.copy(wu);const eye=wp.clone().addScaledVector(wu,maritimeDrivingType==="jetski"?2.5:7).addScaledVector(wf,-(maritimeDrivingType==="jetski"?6:15));camera.position.lerp(eye,1-Math.pow(.00008,dt));camera.lookAt(wp.clone().addScaledVector(wu,2));
  }
  function updateMaritimePrompt(){
    if(!maritimeInteractButton)return;let label="",active=false;if(!onFoot||playerInSpaceFlight||!playerAvatar){maritimeInteractButton.dataset.active="0";maritimeInteractButton.style.display="none";return;}
    if(maritimeDriving){label=maritimeDrivingType==="jetski"?"EXIT PERSONAL WATERCRAFT":"RELEASE THE HELM";active=true;}
    else if(maritimeOnBoat){const l=maritimeBoat.worldToLocal(playerAvatar.position.clone());label=(l.z<-5.5&&l.z>-11.5&&Math.abs(l.x)<2.5)?"TAKE THE HELM":(Math.abs(maritimeBoat.position.z)>46?"DISEMBARK AT QUAI DE HAVEN":"RETURN TO L'ASTROLABE");active=true;}
    else if(havenPortRoot&&maritimeBoat&&maritimeJetski){const p=playerAvatar.position,bd=p.distanceTo(maritimeBoat.getWorldPosition(new THREE.Vector3())),sd=p.distanceTo(maritimeJetski.getWorldPosition(new THREE.Vector3()));if(sd<12){label="RIDE PERSONAL WATERCRAFT";active=true;}else if(bd<15){label="BOARD PASSENGER LAUNCH";active=true;}}
    maritimeInteractButton.textContent=label||"MARITIME";maritimeInteractButton.dataset.active=active?"1":"0";maritimeInteractButton.style.display=active?"block":"none";
  }
  function handleMaritimeAction(){
    if(!onFoot||!playerAvatar||playerInSpaceFlight)return;
    if(maritimeDriving){maritimeDriving=false;VehicleOccupancyPublicationService.refresh();clearKeys();if(maritimeDrivingType==="jetski"){playerAvatar.visible=true;stationInteriorMode=true;stationWalkRoot=havenPortRoot;playerAvatar.position.copy(havenPortRoot.localToWorld(new THREE.Vector3(0,3.15,17)));playerUp.set(0,1,0).applyQuaternion(havenPortRoot.getWorldQuaternion(new THREE.Quaternion())).normalize();playerHeading.set(0,0,-1).applyQuaternion(havenPortRoot.getWorldQuaternion(new THREE.Quaternion())).normalize();}setStatus("MARITIME VEHICLE // SECURED");return;}
    if(maritimeOnBoat){const l=maritimeBoat.worldToLocal(playerAvatar.position.clone());if(l.z<-5.5&&l.z>-11.5&&Math.abs(l.x)<2.5){maritimeDriving=true;maritimeDrivingType="boat";maritimeHeading=0;VehicleOccupancyPublicationService.refresh();setStatus("PASSENGER LAUNCH // AT THE HELM");}else if(Math.abs(maritimeBoat.position.z)>46&&havenShoreDockRoot){maritimeOnBoat=false;VehicleOccupancyPublicationService.refresh();stationWalkRoot=havenShoreDockRoot;const dockQ=havenShoreDockRoot.getWorldQuaternion(new THREE.Quaternion());playerAvatar.position.copy(havenShoreDockRoot.localToWorld(new THREE.Vector3(0,1.12,46)));playerUp.set(0,1,0).applyQuaternion(dockQ).normalize();playerHeading.set(0,0,-1).applyQuaternion(dockQ).normalize();playerGrounded=true;playerInSpaceFlight=false;orientAvatar();setStatus("QUAI DE HAVEN // MAINLAND SHIPPING DOCK");}else{maritimeOnBoat=false;VehicleOccupancyPublicationService.refresh();stationWalkRoot=havenPortRoot;playerAvatar.position.copy(havenPortRoot.localToWorld(new THREE.Vector3(0,3.15,17)));playerUp.set(0,1,0).applyQuaternion(havenPortRoot.getWorldQuaternion(new THREE.Quaternion())).normalize();playerHeading.set(0,0,-1).applyQuaternion(havenPortRoot.getWorldQuaternion(new THREE.Quaternion())).normalize();setStatus("L'ASTROLABE // MARINA DECK");}return;}
    if(playerAvatar.position.distanceTo(maritimeJetski.getWorldPosition(new THREE.Vector3()))<12){maritimeDriving=true;maritimeDrivingType="jetski";maritimeHeading=0;VehicleOccupancyPublicationService.refresh();playerAvatar.visible=false;setStatus("PERSONAL WATERCRAFT // W A S D TO DRIVE");return;}
    if(playerAvatar.position.distanceTo(maritimeBoat.getWorldPosition(new THREE.Vector3()))<15){maritimeOnBoat=true;VehicleOccupancyPublicationService.refresh();stationInteriorMode=true;stationWalkRoot=maritimeBoat;playerAvatar.position.copy(maritimeBoat.localToWorld(new THREE.Vector3(0,1.67,8.5)));playerUp.set(0,1,0).applyQuaternion(maritimeBoat.getWorldQuaternion(new THREE.Quaternion())).normalize();playerHeading.set(0,0,-1).applyQuaternion(maritimeBoat.getWorldQuaternion(new THREE.Quaternion())).normalize();playerGrounded=true;playerInSpaceFlight=false;playerAvatar.visible=true;orientAvatar();setStatus("PASSENGER LAUNCH // EIGHT SEATS // WALK TO THE HELM");}
  }


  function createShip() {
    setStatus("CONSTRUCTING SPACE RV");

    const group = new THREE.Group();
    group.name = "KR_SPACE_RV";
    shipVisualRoot = new THREE.Group();
    shipVisualRoot.name = "KR_PLAYER_SHIP_VISUAL_ROOT";
    group.add(shipVisualRoot);
    shipProceduralVisual = new THREE.Group();
    shipProceduralVisual.name = "KR_PROCEDURAL_SPACE_RV";
    shipVisualRoot.add(shipProceduralVisual);

    const rv = shipProceduralVisual;
    const ivory = makeMaterial(0xe8ddc4,{metalness:0.24,roughness:0.62});
    const cream = makeMaterial(0xc8b99a,{metalness:0.3,roughness:0.58});
    const teal = makeMaterial(0x367f83,{metalness:0.42,roughness:0.38});
    const orange = makeMaterial(0xd87943,{metalness:0.32,roughness:0.45});
    const darkTrim = makeMaterial(0x53646a,{metalness:0.68,roughness:0.32});
    const glass = new THREE.MeshStandardMaterial({
      color:0x78cbd5,metalness:0.58,roughness:0.16,
      transparent:true,opacity:0.48,side:THREE.DoubleSide
    });
    const glow = new THREE.MeshBasicMaterial({color:0x9cf3e8});
    const engineGlow = new THREE.MeshBasicMaterial({color:0xffa35c});

    function box(w,h,d,material,x,y,z,rz=0){
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
      mesh.position.set(x,y,z);mesh.rotation.z=rz;rv.add(mesh);return mesh;
    }
    function cylinder(radiusTop,radiusBottom,length,material,x,y,z,axis="z"){
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,length,12),material);
      mesh.position.set(x,y,z);
      if(axis==="z")mesh.rotation.x=Math.PI/2;
      if(axis==="x")mesh.rotation.z=Math.PI/2;
      rv.add(mesh);return mesh;
    }

    // Broad, friendly motorhome body: rounded corners are approximated with
    // layered low-poly volumes so the silhouette reads clearly at distance.
    box(5.35,3.55,10.2,ivory,0,0.05,0.55);
    box(5.62,0.48,10.45,cream,0,-1.78,0.55);
    box(5.58,0.38,10.35,teal,0,-1.42,0.55);
    box(5.5,0.34,10.4,orange,0,-1.16,0.55);
    box(5.62,0.42,10.55,cream,0,1.94,0.55);

    // Forward cab and panoramic windshield.
    box(5.05,3.05,4.2,ivory,0,0.32,-3.15);
    box(4.42,1.92,0.13,glass,0,1.05,-5.29);
    box(0.12,2.02,0.16,darkTrim,0,1.05,-5.35);
    box(4.55,0.12,0.16,teal,0,2.06,-5.34);
    box(4.55,0.12,0.16,orange,0,0.04,-5.34);
    for(const side of [-1,1]){
      box(0.12,1.52,2.35,glass,side*2.58,0.95,-2.72);
      box(0.16,1.7,2.52,teal,side*2.64,0.95,-2.72);
      // Rear cabin windows.
      box(0.12,1.18,1.65,glass,side*2.58,0.9,0.45);
      box(0.16,1.34,1.82,cream,side*2.64,0.9,0.45);
    }

    // Decorative retro touring stripes and roof equipment.
    box(5.68,0.13,8.9,teal,0,1.72,0.7);
    box(5.72,0.12,6.8,orange,0,1.84,1.1);
    box(2.5,0.18,3.2,darkTrim,0,2.2,1.15);
    for(const x of [-0.78,0.78]){
      box(0.16,0.08,2.4,glow,x,2.34,1.15);
    }
    const antenna=cylinder(0.045,0.065,1.35,darkTrim,1.95,2.55,3.6,"y");
    const antennaTip=new THREE.Mesh(new THREE.SphereGeometry(0.13,8,6),glow);
    antennaTip.position.set(1.95,3.25,3.6);rv.add(antennaTip);

    // Short swept wings and engine pods give the RV a recognizable flying
    // silhouette without turning it into a generic fighter.
    for(const side of [-1,1]){
      const wing=box(5.3,0.28,3.9,teal,side*5.05,-0.72,1.05,side*-0.08);
      wing.geometry.translate(side*0.25,0,0);
      box(3.15,0.13,0.24,orange,side*5.0,-0.51,1.12,side*-0.08);
      cylinder(0.82,0.98,5.1,darkTrim,side*5.65,-0.35,3.1);
      cylinder(0.66,0.74,0.22,teal,side*5.65,-0.35,0.52);
      const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.72,0.34,12),darkTrim);
      nozzle.rotation.x=Math.PI/2;nozzle.position.set(side*5.65,-0.35,5.72);rv.add(nozzle);
      const exhaust=new THREE.Mesh(new THREE.ConeGeometry(0.49,1.35,12),engineGlow);
      exhaust.rotation.x=-Math.PI/2;exhaust.position.set(side*5.65,-0.35,6.48);exhaust.visible=false;rv.add(exhaust);
      group.userData.engineEffects=group.userData.engineEffects||[];group.userData.engineEffects.push(exhaust);
      // Landing wheels and chunky shock struts.
      cylinder(0.22,0.22,0.82,darkTrim,side*2.25,-2.02,-2.9,"y");
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.52,0.52,0.32,10),darkTrim);
      wheel.rotation.z=Math.PI/2;wheel.position.set(side*2.25,-2.43,-2.9);rv.add(wheel);
      cylinder(0.18,0.18,0.72,darkTrim,side*2.25,-2.0,3.55,"y");
      const rearWheel=new THREE.Mesh(new THREE.CylinderGeometry(0.44,0.44,0.3,10),darkTrim);
      rearWheel.rotation.z=Math.PI/2;rearWheel.position.set(side*2.25,-2.37,3.55);rv.add(rearWheel);
      // Marker lamps.
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.19,8,6),glow);
      lamp.position.set(side*2.2,0.55,-5.42);rv.add(lamp);
    }

    // Vertical tail fin and rear boarding ramp. The ramp is a visual
    // placeholder for the later walkable interior/boarding implementation.
    box(0.34,2.3,2.25,orange,0,2.0,4.25);
    box(3.5,0.22,2.5,cream,0,-1.88,6.0,-0.22);
    for(let step=0;step<3;step++)box(3.35,0.1,0.42,teal,0,-2.04-step*0.13,6.55+step*0.43);

    // Visible cabin furniture and reserved crew stations. The pilot and
    // co-pilot anchors are deliberately named for future passenger binding.
    function makeSeat(name,x,z){
      const seat=new THREE.Group();seat.name=name;seat.position.set(x,-0.78,z);rv.add(seat);
      const base=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.24,1.05),darkTrim);base.position.set(0,0.12,0);seat.add(base);
      const back=new THREE.Mesh(new THREE.BoxGeometry(1.0,1.05,0.22),cream);back.position.set(0,0.68,0.36);seat.add(back);
      const head=new THREE.Mesh(new THREE.BoxGeometry(0.56,0.32,0.2),orange);head.position.set(0,1.34,0.34);seat.add(head);
      return seat;
    }
    const pilotSeat=makeSeat("KR_SEAT_PILOT",-0.88,-2.68);
    const copilotSeat=makeSeat("KR_SEAT_COPILOT",0.88,-2.68);
    const gunnerSeat=makeSeat("KR_SEAT_GUNNER",0,1.65);
    group.userData.seatAnchors={pilot:pilotSeat,copilot:copilotSeat,gunner:gunnerSeat};
    group.userData.vehicleType="space-rv";
    group.userData.interiorPlanned=true;

    // Instrument panel and steering yoke.
    box(4.25,0.38,0.62,darkTrim,0,0.2,-4.42);
    for(const x of [-1.3,-0.45,0.45,1.3]){
      const display=new THREE.Mesh(new THREE.BoxGeometry(0.58,0.25,0.045),new THREE.MeshBasicMaterial({color:x===-0.45?0x6ddbd0:0xe6a15c}));
      display.position.set(x,0.49,-4.52);rv.add(display);
    }
    for(const side of [-1,1]){
      const yoke=new THREE.Mesh(new THREE.TorusGeometry(0.22,0.055,6,12),darkTrim);
      yoke.position.set(side*0.88,0.28,-3.92);rv.add(yoke);
    }

    // Docking lights and small retro-futurist details.
    for(const side of [-1,1]){
      const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6),side<0?orange:glow);
      beacon.position.set(side*2.7,1.98,4.9);rv.add(beacon);
    }

    // Keep the same world placement and flight root used by the approved
    // spacecraft controller; only the visual vehicle is replaced.
    group.position.set(0,0,-390);
    scene.add(group);
    return group;
  }

