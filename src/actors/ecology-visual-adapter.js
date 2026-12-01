// Render-side adapter for ecological appearance.
// Keeps Three.js object/userData access out of the ecology simulation and public agent API.
// The world registry remains the sole owner of entity identity and lifecycle.
const EcologyVisualService = Object.freeze({
  apply(entityId, category, value, stressed=false) {
    const entity=WorldService.getEntity(String(entityId));
    const object=entity&&entity.object&&entity.object.isObject3D?entity.object:null;
    if(!object)return false;
    if(!object.userData.krEcologyVisualBaseScale)object.userData.krEcologyVisualBaseScale=object.scale.toArray();
    const base=object.userData.krEcologyVisualBaseScale;
    if(category==="flora") {
      const biomass=THREE.MathUtils.clamp(Number(value)||0,0,1);
      const fullness=0.72+biomass*0.28;
      object.scale.set(base[0]*fullness,base[1]*fullness,base[2]*fullness);
      object.userData.krEcologyVisualState={biomass,stressed:!!stressed,appearance:stressed?"wilted":"healthy"};
    } else if(category==="fauna") {
      const health=THREE.MathUtils.clamp(Number(value)||0,0,1);
      const vitality=0.94+health*0.06;
      object.scale.set(base[0],base[1]*vitality,base[2]);
      object.userData.krEcologyVisualState={health,stressed:!!stressed,appearance:stressed?"weary":"healthy"};
    }
    return true;
  },
  getState(entityId) {
    const entity=WorldService.getEntity(String(entityId));
    const value=entity&&entity.object&&entity.object.isObject3D?entity.object.userData.krEcologyVisualState:null;
    return value?{...value}:null;
  }
});
