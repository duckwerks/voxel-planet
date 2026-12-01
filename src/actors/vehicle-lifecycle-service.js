// Shared vehicle lifecycle boundary. It owns no vehicle instances or registries;
// identity and physical-body records remain delegated to their existing authorities.
const VehicleLifecycleService = Object.freeze({
  register(object, profile={}) {
    if(!object)return null;
    return VehicleWorldIdentityService.register(object,profile);
  },
  get(id) {
    const entity=WorldService.getEntity(String(id||""));
    return entity&&entity.kind==="vehicle"?entity:null;
  },
  list() {
    return WorldService.listEntities({kind:"vehicle",limit:500});
  },
  setOperational(id, operational) {
    const entity=this.get(id);
    if(!entity)return false;
    return WorldService.setEntityState(entity.id,{operational:!!operational});
  },
  remove(id) {
    const entity=this.get(id);
    if(!entity)return false;
    return WorldService.removeEntity(entity.id);
  }
});
