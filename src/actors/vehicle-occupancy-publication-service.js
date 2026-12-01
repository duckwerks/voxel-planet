// Mirrors live legacy occupancy into One World; it owns no occupant ledger.
const VehicleOccupancyPublicationService = Object.freeze({
  snapshot() {
    const characterId=typeof CharacterOwnershipService!=="undefined"&&CharacterOwnershipService.activeId
      ?String(CharacterOwnershipService.activeId):"explorer";
    const claim=CharacterOwnershipService.getClaim(characterId);
    const player=role=>({id:characterId,characterId,type:"character",role,controller:claim&&claim.controller||"human",claimedBy:claim&&claim.by||null});
    const publish=(id,occupants,mode)=>{
      const list=occupants.filter(Boolean);
      const operator=list.find(o=>o.role==="driver"||o.role==="pilot")||null;
      return {occupied:list.length>0,occupantCount:list.length,occupants:list.map(o=>({...o})),operator:operator&&operator.id||null,controller:operator&&operator.controller||null,claimedBy:operator&&operator.claimedBy||null,occupancyMode:mode||"unoccupied"};
    };
    const roverEntries=havenBuggy&&havenBuggy.userData&&havenBuggy.userData.occupants instanceof Map
      ?Array.from(havenBuggy.userData.occupants.values()).map(o=>{
        const id=String(o.id),role=o.slot==="driver"?"driver":o.slot==="passenger"?"passenger":o.slot||"cargo";
        // The local rover seat marker is an implementation ID, not a character identity.
        // Publish the active character/claim just as the other vehicle paths do.
        if(id==="local-driver")return {...player(role),label:String(o.label||"You"),vehicleOccupantId:id};
        return {id,type:String(o.type||"unknown"),label:String(o.label||o.id),role};
      }):[];
    if(buggyMode&&!roverEntries.some(o=>o.role==="driver"))roverEntries.push(player("driver"));
    const shipOccupants=playerSeatedInShip?[player("pilot")]:[];
    const boatOccupants=maritimeDriving&&maritimeDrivingType==="boat"?[player("driver")]:maritimeOnBoat?[player("passenger")]:[];
    const jetskiOccupants=maritimeDriving&&maritimeDrivingType==="jetski"?[player("driver")]:[];
    // Snapshot keys are the stable One World entity IDs. Publication,
    // reconciliation, and ownership diagnostics all consume this map.
    return {
      "space-rv":publish("space-rv",shipOccupants,shipOccupants.length?"piloted":"unoccupied"),
      "haven-rover":publish("haven-rover",roverEntries,roverEntries.length?"occupied":"unoccupied"),
      "haven-passenger-launch":publish("haven-passenger-launch",boatOccupants,maritimeDriving&&maritimeDrivingType==="boat"?"underway":maritimeOnBoat?"boarded":"unoccupied"),
      "haven-personal-watercraft":publish("haven-personal-watercraft",jetskiOccupants,jetskiOccupants.length?"underway":"unoccupied")
    };
  },
  refresh() {
    const snapshot=this.snapshot();
    for(const [id,state] of Object.entries(snapshot))WorldService.setEntityState(id,state);
    return snapshot;
  }
});
