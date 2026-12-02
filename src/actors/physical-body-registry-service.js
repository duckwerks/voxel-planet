// Owns the physical-body ledger while publishing each body into the
// authoritative One World entity registry. It does not duplicate world
// identity, transforms, gravity fields, collision geometry, or motion.
const PhysicalBodyRegistryService = (() => {
  const bodies = new Map();

  function register(object, profile={}) {
    if(!object)return null;
    const id=String(profile.id||object.name||("physical-"+object.uuid)),massKg=Math.max(0,Number(profile.massKg??1));
    const record={id,object,kind:profile.kind||"object",massKg,densityKgM3:Math.max(0,Number(profile.densityKgM3??1000)),structuralStrength:Math.max(0,Number(profile.structuralStrength??1)),material:profile.material||"unknown",instanceId:Number.isInteger(profile.instanceId)?profile.instanceId:null,localPosition:profile.localPosition||null};
    // Publish to the authoritative world registry before mutating the
    // physical-body ledger. If identity validation rejects publication, the
    // previous body record (if any) remains intact.
    WorldService.registerEntity(object,{...record,id,kind:profile.worldKind||record.kind,representation:record.instanceId===null?"three-object3d":"instanced-mesh-instance",tags:Array.isArray(profile.worldTags)?profile.worldTags:["physical"],metadata:profile.worldMetadata||{},state:profile.worldState||{},persistence:profile.worldPersistence||"session"});
    bodies.set(id,record);
    if(object.userData&&record.instanceId===null)object.userData.krPhysics={id,kind:record.kind,massKg,densityKgM3:record.densityKgM3,structuralStrength:record.structuralStrength,material:record.material};
    return record;
  }

  function hasObject(object) {
    if(!object)return false;
    for(const body of bodies.values())if(body.object===object)return true;
    return false;
  }

  function remove(id) { return bodies.delete(String(id)); }

  function list() {
    return Array.from(bodies.values()).map(b=>({id:b.id,kind:b.kind,massKg:b.massKg,densityKgM3:b.densityKgM3,structuralStrength:b.structuralStrength,material:b.material,instanceId:b.instanceId}));
  }

  return Object.freeze({register,hasObject,remove,list});
})();
