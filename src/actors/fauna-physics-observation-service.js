// Fauna physics observations are read-only probes, deliberately separate
// from behavior steering and the shared movement/collision integration.
// The service owns only its 4 Hz sampling cadence and probe count; actor
// identity, transforms, movement, and collision remain with their owners.
const FaunaPhysicsObservationService = (() => {
  let lastProbeTime = 0;
  let lastProbeCount = 0;

  function update(time, creatures) {
    const seconds=time*0.001;
    if(seconds-lastProbeTime<0.25)return;
    lastProbeTime=seconds;
    let probed=0;
    for(const creature of creatures){
      if(!creature.group||!creature.group.visible)continue;
      creature.group.updateWorldMatrix(true,false);
      const orientation=creature.group.getWorldQuaternion(new THREE.Quaternion());
      const up=new THREE.Vector3(0,1,0).applyQuaternion(orientation).normalize();
      const forward=new THREE.Vector3(0,0,1).applyQuaternion(orientation).normalize();
      const groundDweller=creature.kind!=="mote";
      try{
        creature.physicsObservation=ActorPhysicsService.observe({
          actor:creature.group,up:up.toArray(),forward:forward.toArray(),
          radius:creature.kind==="grazer"?0.62:(creature.kind==="hopper"?0.38:0.22),
          height:creature.kind==="grazer"?1.9:(creature.kind==="hopper"?1.15:0.55),
          lookAhead:groundDweller?3.5:0,includeSupport:groundDweller,limit:8,
          preferredSupportObject:creature.supportObject||null
        });
        creature.physicsObservation.observedAtS=Number(seconds.toFixed(2));
      }catch(error){
        creature.physicsObservation={available:false,error:String(error&&error.message||error),observedAtS:Number(seconds.toFixed(2))};
      }
      probed++;
    }
    lastProbeCount=probed;
  }

  function snapshot() {
    return {probeRateHz:4,lastProbeCount};
  }

  return Object.freeze({update,snapshot});
})();
