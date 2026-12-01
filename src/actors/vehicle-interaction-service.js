// Read-only interaction facade over the shared vehicle capability contract.
// Execution still delegates to ActionService, which rechecks availability.
const VehicleInteractionService = Object.freeze({
  observe(frame) { return VehicleCapabilityService.observe(frame); },
  execute(vehicleId, frame) {
    const id=String(vehicleId||"");
    const entry=this.observe(frame).find(item=>item.id===id);
    if(!entry)return {ok:false,error:"UNKNOWN_VEHICLE",vehicleId:id};
    if(!entry.canInteract||!entry.action)return {ok:false,error:"UNAVAILABLE",reason:entry.reason||"vehicle interaction unavailable",vehicleId:id};
    return ActionService.execute(entry.action,{vehicleId:id});
  }
});
