// Character flight camera and HUD presentation adapter.
// Receives snapshots; it does not own flight, movement, or camera-input state.
const CharacterFlightPresentationService = (() => {
  function updateHUD({landed,landingName,phase,thrusting,nearestAltitude,equipmentReadout}) {
    const loc=document.getElementById("kr-location"),sp=document.getElementById("kr-speed"),dist=document.getElementById("kr-distance"),ph=document.getElementById("kr-phase");
    if(loc)loc.textContent="LOCATION: "+(landed?landingName:phase);
    if(sp)sp.textContent=thrusting?"FLIGHT: POWERED":"FLIGHT: GRAVITY / STOPPED";
    if(dist)dist.textContent="NEAREST SURFACE: "+nearestAltitude.toFixed(0)+" M";
    if(ph)ph.textContent="FLIGHT MODE: "+(thrusting?"ROCKET ON":"ROCKET RELEASED");
    if(equipmentReadout)equipmentReadout.textContent=thrusting?"ROCKET FLIGHT":"GRAVITY DESCENT";
  }
  function updateCamera({delta,position,up,forward,heading,camera,target,cameraMode,yaw,pitch,avatar,resolveCameraSafe}) {
    target.copy(position).addScaledVector(up,1.25);camera.up.copy(up);
    if(cameraMode==="first"){
      const head=position.clone().addScaledVector(up,1.84);
      camera.position.copy(head);
      const view=forward.clone().applyAxisAngle(up,yaw);
      camera.lookAt(head.clone().addScaledVector(view,28));
    }else{
      const cameraBase=forward.clone(),verticalAlignment=cameraBase.dot(up);
      if(Math.abs(verticalAlignment)>.96){
        const horizontal=heading.clone().addScaledVector(up,-heading.dot(up));
        if(horizontal.lengthSq()<1e-8)horizontal.set(0,0,-1);
        cameraBase.copy(horizontal.normalize().multiplyScalar(.28)).addScaledVector(up,Math.sign(verticalAlignment)*.96).normalize();
      }
      const viewForward=cameraBase.applyAxisAngle(up,yaw);
      const viewRight=viewForward.clone().cross(up).normalize();
      viewForward.applyAxisAngle(viewRight,pitch).normalize();
      const desired=position.clone().addScaledVector(viewForward,-9.5).addScaledVector(up,2.5);
      const cameraTarget=position.clone().addScaledVector(up,1.0);
      desired.copy(resolveCameraSafe(cameraTarget,desired,[avatar]));
      camera.position.lerp(desired,1-Math.pow(.00008,delta));
      camera.lookAt(position.clone().addScaledVector(viewForward,5).addScaledVector(up,1));
    }  }
  return Object.freeze({updateHUD,updateCamera});
})();
