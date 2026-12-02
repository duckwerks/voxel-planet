// Publishes planetary fauna into One World and the shared physical-body ledger.
// ambientFauna remains the sole authoritative live population roster.
const FaunaWorldPublicationService = (() => {
  function publish(creature) {
    if(!creature||!creature.group)return null;
    const id=String(creature.id||creature.group.name||creature.group.uuid||"");
    if(!id)return null;
    const physics=creature.group.userData&&creature.group.userData.krPhysicsProfile||{};
    return PhysicalBodyRegistryService.register(creature.group,{
      id,kind:"animal",worldKind:"fauna",
      massKg:physics.massKg??1,densityKgM3:physics.densityKgM3??980,
      structuralStrength:physics.structuralStrength??0.6,material:"living-organism",
      worldTags:["actor","living-actor","fauna",String(creature.kind||"unknown")],
      worldMetadata:{species:String(creature.kind||"unknown"),ecology:"planetary"},
      worldState:{alive:true},worldPersistence:"world"
    });
  }
  function remove(creatureOrId) {
    const id=typeof creatureOrId==="string"?creatureOrId:creatureOrId&&creatureOrId.id;
    if(!id)return false;
    const key=String(id);
    const worldRemoved=WorldService.removeEntity(key);
    const bodyRemoved=PhysicalBodyRegistryService.remove(key);
    return worldRemoved||bodyRemoved;
  }
  function clear(creatures) {
    let removed=0;
    for(const creature of creatures||[])if(remove(creature))removed++;
    return removed;
  }
  return Object.freeze({publish,remove,clear});
})();