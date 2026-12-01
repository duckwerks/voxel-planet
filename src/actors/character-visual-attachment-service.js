// Character visual visibility and equipment attachment adapter.
// Character identity, physical root, and animation remain owned elsewhere.
const CharacterVisualAttachmentService = Object.freeze({
  hideProceduralSuitMeshes(hide) {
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
  },

  attachExplorerGunToImportedModel(model){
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
  },

  restoreProceduralExplorerGun(){
    const gun=explorerEquipment.gun,parent=explorerEquipment.proceduralGunParent;
    if(!gun||!parent)return;
    if(gun.parent!==parent)parent.add(gun);
    if(explorerEquipment.proceduralGunPosition)gun.position.copy(explorerEquipment.proceduralGunPosition);
    if(explorerEquipment.proceduralGunRotation)gun.rotation.copy(explorerEquipment.proceduralGunRotation);
    if(explorerEquipment.proceduralGunScale)gun.scale.copy(explorerEquipment.proceduralGunScale);
    gun.visible=true;gun.updateMatrixWorld(true);
  }
});
