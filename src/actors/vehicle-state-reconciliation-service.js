// Read-only comparison of authoritative legacy vehicle occupancy and One World publication.
const VehicleStateReconciliationService = Object.freeze({
  reconcile() {
    const expected=VehicleOccupancyPublicationService.snapshot();
    const vehicles=[],mismatches=[];
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    for(const [id,want] of Object.entries(expected)){
      const entity=WorldService.getEntity(id),actual=entity&&entity.state?entity.state:{};
      const differences=[];
      for(const field of ["occupied","occupantCount","occupants","operator","controller","claimedBy","occupancyMode"]){
        const expectedValue=want[field]===undefined?null:want[field],actualValue=actual[field]===undefined?null:actual[field];
        if(!same(expectedValue,actualValue))differences.push({field,expected:expectedValue,actual:actualValue});
      }
      const record={id,exists:!!entity,consistent:!!entity&&differences.length===0,differences};
      vehicles.push(record);if(!record.consistent)mismatches.push(record);
    }
    return {schema:"kepler-vehicle-state-reconciliation/1",mode:"read-only",vehicleCount:vehicles.length,consistentCount:vehicles.filter(item=>item.consistent).length,mismatchCount:mismatches.length,consistent:mismatches.length===0,vehicles,mismatches,note:"Compares live legacy occupancy flags/maps with One World state. Does not repair, publish, board, disembark, or mutate vehicle state."};
  }
});
