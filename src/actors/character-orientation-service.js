// Character orientation adapter. Movement/flight systems provide the authoritative frame vectors.
const CharacterOrientationService = (() => {
  return Object.freeze({
    orientAvatar() {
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
  });
})();
