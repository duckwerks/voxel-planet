// Gives physical vehicles a common One World identity contract while
// retaining PhysicalBodyRegistryService as the sole physical-body ledger.
const VehicleWorldIdentityService = Object.freeze({
  register(object, profile={}) {
    if(!object)return null;
    const id=String(profile.id||object.name||object.uuid||"");
    if(!id)throw new Error("Vehicles require a stable world identity.");
    const vehicleType=String(profile.kind||"vehicle");
    const role=String(profile.role||vehicleType);
    const controllable=profile.controllable===true;
    return PhysicalBodyRegistryService.register(object,{
      ...profile,
      id,
      worldKind:"vehicle",
      worldTags:["physical","vehicle","actor",...(controllable?["controllable"]:[]),"vehicle:"+vehicleType],
      worldMetadata:{
        vehicleType,role,controllable,
        ...(profile.worldMetadata||{})
      },
      worldState:{
        operational:true,controllable,
        ...(profile.worldState||{})
      }
    });
  }
});
