// Pure adapter from the shared intent vocabulary to each legacy movement channel.
// Vehicle movement implementations remain unchanged and continue consuming their existing inputs.
const VehicleIntentRoutingService = Object.freeze({
  route(mode, intent) {
    const a=intent&&typeof intent==="object"?intent:{};
    const routed={keys:[],flight:null,look:null};
    if(mode==="ship"||mode==="jetpack"){
      // Preserve the public convention (+turn = right) at the intent boundary.
      routed.flight={yaw:-Number(a.turn||0),pitch:Number(a.pitch||0),
        thrust:Number(a.forward||0),strafe:Number(a.strafe||0)};
      if(mode==="jetpack"&&a.boost)routed.keys.push("space");
      return routed;
    }
    const deadzone=.25;
    if(Number(a.forward)>deadzone)routed.keys.push("w");
    else if(Number(a.forward)<-deadzone)routed.keys.push("s");
    if(Number(a.turn)<-deadzone)routed.keys.push("a");
    else if(Number(a.turn)>deadzone)routed.keys.push("d");
    if(mode==="walk"||mode==="buggy"){
      routed.look={x:Number(a.lookX||0),y:Number(a.lookY||0)};
    }
    if(mode==="walk"&&a.boost)routed.keys.push("space");
    return routed;
  }
});
