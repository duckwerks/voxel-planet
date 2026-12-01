// Provisional character animation adapter.
// Procedural gait and poses remain intentionally editable; movement state is read, not owned here.
const CharacterAnimationService = (() => {
  let lastGeorgeAnimTime = 0;
  return Object.freeze({
    update(time) {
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
  });
})();
