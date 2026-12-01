// Procedural explorer avatar construction. The returned visual remains parented to the stable playerAvatar root.
const CharacterAvatarFactoryService = (() => {
  return Object.freeze({
    createOnFootAvatar() {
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
    try { CharacterModelService.loadGeorgeExplorer(); } catch (err) { console.warn("[Kepler Reach] George load start failed", err); }
  }

  });
})();
