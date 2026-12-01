// Read-only capability/discovery view over existing vehicle state and actions.
// This service never boards, disembarks, claims, moves, or changes a vehicle.
const VehicleInteractionService = Object.freeze({
  observe(frame) {
    if(!frame||!frame.pos||typeof frame.pos.distanceTo!=="function")return [];
    const activeMode=ControlService.mode;
    const specs=[
      {id:"space-rv",name:"Space RV",object:ship,boardAction:"board_ship",exitAction:"disembark",
       boardRange:36,boardAvailable:()=>onFoot,exitAvailable:()=>!onFoot&&landingState==="landed",
       boardHint:"Approach the ship or landing pad within 36 m; boarding launches the RV."},
      {id:"haven-rover",name:"Luna Utility Rover",object:havenBuggy,boardAction:"vehicle_toggle",exitAction:"vehicle_toggle",
       boardRange:13,boardAvailable:()=>onFoot,exitAvailable:()=>buggyMode,
       boardHint:"Approach within 13 m on foot to enter the rover."},
      {id:"haven-passenger-launch",name:"Passenger Launch",object:maritimeBoat,boardAction:"maritime_action",exitAction:"maritime_action",
       boardRange:15,boardAvailable:()=>onFoot&&!maritimeOnBoat&&!maritimeDriving,exitAvailable:()=>maritimeOnBoat||maritimeDriving,
       boardHint:"Approach within 15 m to board; walk to the helm to take control."},
      {id:"haven-personal-watercraft",name:"Personal Watercraft",object:maritimeJetski,boardAction:"maritime_action",exitAction:"maritime_action",
       boardRange:12,boardAvailable:()=>onFoot&&!maritimeDriving,exitAvailable:()=>maritimeDriving&&maritimeDrivingType==="jetski",
       boardHint:"Approach within 12 m on foot to ride."}
    ];
    return specs.filter(s=>s.object).map(s=>{
      let distanceM=null;
      try{
        distanceM=frame.pos.distanceTo(s.object.getWorldPosition(new THREE.Vector3()));
        // Space RV boarding also accepts the landing beacon, matching boardShip().
        if(s.id==="space-rv"&&landingMarker){
          const padDistance=frame.pos.distanceTo(landingMarker.getWorldPosition(new THREE.Vector3()));
          distanceM=Math.min(distanceM,padDistance);
        }
      }catch(_){}
      const occupied=WorldService.getEntity(s.id);
      const state=occupied&&occupied.state?occupied.state:{};
      const boardInRange=distanceM!==null&&distanceM<=s.boardRange;
      const canBoard=!!(boardInRange&&s.boardAvailable());
      const canExit=!!s.exitAvailable();
      const action=canExit?s.exitAction:(canBoard?s.boardAction:null);
      let reason=null;
      if(!canExit&&!canBoard){
        if(!onFoot)reason="not-on-foot";
        else if(distanceM===null)reason="position-unavailable";
        else if(!boardInRange)reason="out-of-range";
        else reason="interaction-unavailable";
      }
      return {
        id:s.id,name:s.name,distanceM:distanceM===null?null:Math.round(distanceM*10)/10,
        occupied:!!state.occupied,occupantCount:Number(state.occupantCount)||0,
        occupants:Array.isArray(state.occupants)?state.occupants.map(o=>({...o})):[],
        operator:state.operator||null,controller:state.controller||null,claimedBy:state.claimedBy||null,
        mode:state.occupancyMode||"unoccupied",
        canBoard,canExit,canInteract:!!action,action,
        role:canExit?(activeMode==="ship"?"pilot":activeMode==="buggy"?"driver":activeMode==="boat"?"crew":"operator"):null,
        reason,rangeM:s.boardRange,hint:s.boardHint
      };
    });
  },
  execute(vehicleId, frame) {
    const id=String(vehicleId||"");
    const entry=this.observe(frame).find(item=>item.id===id);
    if(!entry)return {ok:false,error:"UNKNOWN_VEHICLE",vehicleId:id};
    if(!entry.canInteract||!entry.action)return {ok:false,error:"UNAVAILABLE",reason:entry.reason||"vehicle interaction unavailable",vehicleId:id};
    // Re-run the existing action's own availability check immediately before execution.
    return ActionService.execute(entry.action,{vehicleId:id});
  }
});
