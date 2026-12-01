// Composes the shared physics primitives into one stable world-space
// movement contract for built-in and external physical actors. Collision,
// gravity, boundaries, and support sampling remain owned by their existing
// physics implementations; this service owns no actor state or simulation loop.
const PhysicalActorMovementService = (() => {
    function resolveStep(options={}){
      if(!THREE)throw new Error("Three.js physics services are not ready.");
      const from=worldVector(options.from),to=worldVector(options.to);
      if(!from||!to||![...from,...to].every(Number.isFinite))throw new TypeError("Actor movement requires finite world-space from/to positions.");
      const fromPosition=new THREE.Vector3(...from),desired=new THREE.Vector3(...to),gravity=queryGravityField(fromPosition);
      let up=worldVector(options.up);if(!up&&gravity&&gravity.up)up=gravity.up.toArray();if(!up)up=[0,1,0];
      const upVector=new THREE.Vector3(...up);if(upVector.lengthSq()<1e-8)upVector.set(0,1,0);else upVector.normalize();
      const profile={radius:Math.max(0.05,Number(options.radius)||PLAYER_CAPSULE.radius),height:Math.max(0.1,Number(options.height)||PLAYER_CAPSULE.height),
        maxSubstepDistance:Math.max(0.05,Number(options.maxSubstepDistance)||PLAYER_CAPSULE.maxSubstepDistance*0.75),skin:options.skin,exclude:options.exclude||null,strictOverlap:options.strictOverlap===true};
      let position=resolveSolidMovement(fromPosition,desired,upVector,profile);const beforeBoundary=position.clone();if(options.boundaries!==false)position=resolveWorldBoundaries(fromPosition,position);
      let support=null;if(options.support===true){try{support=sampleFootSupport(position,upVector,{maxRise:Number.isFinite(options.maxRise)?Math.max(0,options.maxRise):0.65,maxDrop:Number.isFinite(options.maxDrop)?Math.max(0,options.maxDrop):1.5});}catch(_){support=null;}if(support)position.copy(support.position);}
      const g=queryGravityField(position);
      return {position:position.toArray(),requested:desired.toArray(),resolved:position.toArray(),blocked:position.distanceTo(desired)>0.025,boundaryAdjusted:options.boundaries!==false&&position.distanceTo(beforeBoundary)>0.025,
        gravity:g?{fieldId:g.id,magnitudeMS2:g.magnitude,up:g.up.toArray()}:null,
        support:support?{grounded:!!support.grounded,supportId:support.supportId||null,normal:(support.terrainNormal||support.up).toArray(),slopeDegrees:Number(support.slopeDegrees)||0}:null,
        profile:{radiusM:profile.radius,heightM:profile.height}};
    }
  return Object.freeze({resolveStep});
})();
