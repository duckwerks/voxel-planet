// Publishes planetary fauna into One World without becoming another
// population store. ambientFauna remains the sole authoritative live roster.
const FaunaWorldPublicationService = Object.freeze({
  publish(creature) {
    if(!creature||!creature.group)return null;
    const id=String(creature.id||creature.group.name||creature.group.uuid||"");
    if(!id)return null;
    return WorldService.registerEntity(creature.group,{
      id,kind:"fauna",name:creature.kind||"Fauna",
      tags:["actor","living-actor","fauna",String(creature.kind||"unknown")],
      persistence:"world",material:"living-organism",
      metadata:{species:String(creature.kind||"unknown"),ecology:"planetary"},
      state:{alive:true,behavior:creature.state||"wandering"}
    });
  },
  remove(creatureOrId) {
    const id=typeof creatureOrId==="string"?creatureOrId:creatureOrId&&creatureOrId.id;
    return id?WorldService.removeEntity(String(id)):false;
  },
  clear(creatures) {
    let removed=0;
    for(const creature of creatures||[]) {
      const id=creature&&creature.id;
      if(id&&WorldService.removeEntity(String(id)))removed++;
    }
    return removed;
  }
});
