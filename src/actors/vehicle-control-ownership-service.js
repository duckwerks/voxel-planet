// Read-only derived view of who currently controls each supported vehicle.
// Legacy seat state and CharacterOwnershipService remain the only authorities.
const VehicleControlOwnershipService = Object.freeze({
  snapshot() {
    const occupancy=VehicleOccupancyPublicationService.snapshot();
    const vehicles=[];
    for(const [id,state] of Object.entries(occupancy)){
      const occupants=Array.isArray(state.occupants)?state.occupants.map(item=>({...item})):[];
      const operator=occupants.find(item=>item.role==="driver"||item.role==="pilot")||null;
      const characterId=operator&&(operator.characterId||operator.id)&&operator.type==="character"
        ?String(operator.characterId||operator.id):null;
      const claim=characterId?CharacterOwnershipService.getClaim(characterId):null;
      const controller=operator?(operator.controller||"human"):null;
      const claimedBy=operator?(operator.claimedBy||null):null;
      const claimConsistent=!characterId||(
        controller===(claim&&claim.controller||"human")&&
        claimedBy===(claim&&claim.by||null)
      );
      const ownershipStatus=!operator?(state.occupied?"occupied-without-operator":"unoccupied")
        :!characterId?"external-operator"
        :claimConsistent?"consistent":"claim-mismatch";
      vehicles.push({
        id,occupied:!!state.occupied,occupantCount:Number(state.occupantCount)||0,
        occupants,operator:operator?{...operator}:null,
        operatorId:operator?String(operator.id):null,characterId,
        controller,claimedBy,occupancyMode:state.occupancyMode||"unoccupied",
        ownershipStatus,claimConsistent
      });
    }
    return {schema:"kepler-vehicle-control-ownership/1",mode:"read-only",
      vehicleCount:vehicles.length,vehicles,
      note:"Derived from legacy occupancy and character claims; does not claim, release, assign, publish, or mutate control."};
  },
  get(vehicleId) {
    const id=String(vehicleId||"");
    return this.snapshot().vehicles.find(vehicle=>vehicle.id===id)||null;
  }
});
