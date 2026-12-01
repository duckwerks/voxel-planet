  // ACTIONS
  // ------------------------------------------------------------
  const actionRegistry = new Map();
  function defineAction(name, spec) {
    if (typeof name !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(name)) throw new Error("Invalid action name.");
    if (!spec || typeof spec.run !== "function") throw new Error("Action needs run().");
    actionRegistry.set(name, {
      name, description: String(spec.description || ""), params: spec.params || {},
      available: typeof spec.available === "function" ? spec.available : () => true,
      run: spec.run, source: spec.source || "core"
    });
    return name;
  }
  function actionAvailability(a, params={}) {
    let why = true;
    try { why = a.available(params); } catch (error) { why = "availability check failed"; }
    return (why === true || why === null || why === undefined) ? true : String(why || "unavailable");
  }
  function listActions(includeUnavailable) {
    const out = [];
    for (const a of actionRegistry.values()) {
      const why = actionAvailability(a);
      if (why === true) out.push({ name: a.name, description: a.description, params: a.params, available: true, source: a.source });
      else if (includeUnavailable) out.push({ name: a.name, description: a.description, params: a.params, available: false, reason: why, source: a.source });
    }
    return out;
  }
  function runAction(name, params) {
    const a = actionRegistry.get(String(name));
    if (!a) return { ok: false, error: "UNKNOWN_ACTION", name: String(name) };
    const actionParams = params && typeof params === "object" ? params : {};
    const why = actionAvailability(a, actionParams);
    if (why !== true) return { ok: false, error: "UNAVAILABLE", reason: why };
    try {
      const result = a.run(actionParams);
      return { ok: true, result: result === undefined ? null : result };
    } catch (error) {
      return { ok: false, error: "ACTION_FAILED", message: String(error && error.message ? error.message : error) };
    }
  }

  // Stable action boundary. This facade delegates to the existing registry;
  // it owns no parallel action state and preserves validation/execution semantics.
  const ActionService = Object.freeze({
    register: defineAction,
    list: listActions,
    execute: runAction,
    has(name) { return actionRegistry.has(String(name)); },
    unregister(name) { return actionRegistry.delete(String(name)); }
  });

  function buyAnywhere(name) {
    const lists = [ranchShop, moonRxShop, sanchosShop];
    for (const list of lists) {
      const item = list.find(x => x.name.toLowerCase() === String(name).toLowerCase());
      if (!item) continue;
      if (ranchGame.credits < item.price) return { bought: false, reason: "NOT_ENOUGH_CREDITS", price: item.price, credits: ranchGame.credits };
      ranchGame.credits -= item.price;
      addRanchItem(item.name);
      setStatus("PURCHASE COMPLETE // " + item.name + " ADDED TO INVENTORY");
      return { bought: true, item: item.name, credits: ranchGame.credits };
    }
    return { bought: false, reason: "UNKNOWN_ITEM" };
  }
  function nearWorld(obj, range) {
    if (!obj || !playerAvatar) return false;
    return playerAvatar.position.distanceTo(obj.getWorldPosition(new THREE.Vector3())) <= range;
  }
  const needFoot = () => (onFoot && !buggyMode && !playerInSpaceFlight) ? true : "you must be on foot";

  defineAction("board_ship", {
    description: "Board the Space RV and launch (must be within 36 m of your ship or its landing pad).",
    available: () => {
      if (!onFoot || buggyMode || !ship || !landingMarker) return "you must be on foot";
      const d = Math.min(playerAvatar.position.distanceTo(landingMarker.getWorldPosition(new THREE.Vector3())), playerAvatar.position.distanceTo(ship.position));
      return d <= 36 ? true : "walk closer to your ship or its landing pad";
    },
    run: () => { boardShip(); return true; }
  });
  defineAction("disembark", {
    description: "Leave the landed Space RV and step outside.",
    available: () => (!onFoot && landingState === "landed") ? true : "the ship must be landed",
    run: () => { disembark(); return true; }
  });
  defineAction("landing_assist", {
    description: "Toggle automatic landing on the nearest landing beacon (must be within ~220 m).",
    available: () => (!onFoot && !buggyMode && ship && landingButton && !landingButton.disabled) ? true : "fly the ship near a landing beacon",
    run: () => { landingButton.click(); return { landingState }; }
  });
  defineAction("vehicle_toggle", {
    description: "Enter or exit the Luna utility rover (within 13 m).",
    available: () => (buggyMode || (onFoot && havenBuggy && !playerInSpaceFlight && nearWorld(havenBuggy, 13))) ? true : "no rover within reach",
    run: () => { toggleBuggy(); return { driving: buggyMode }; }
  });
  defineAction("maritime_action", {
    description: "Board, drive, or leave the passenger launch / personal watercraft when prompted.",
    available: () => (maritimeInteractButton && maritimeInteractButton.dataset.active === "1") ? true : "no boat or watercraft prompt here",
    run: () => { handleMaritimeAction(); return { driving: maritimeDriving }; }
  });
  defineAction("go_home", { description: "Return to the home position at Haven.", run: () => { returnHome(); return true; } });
  defineAction("toggle_view", {
    description: "Switch between first-person/cockpit and third-person/chase camera.",
    available: () => (onFoot || ship) ? true : "not ready",
    run: () => { toggleCameraMode(); return { view: cameraMode }; }
  });
  defineAction("set_view", {
    description: "Set the camera view.", params: { mode: "first | third" },
    available: () => (onFoot || ship) ? true : "not ready",
    run: p => { const want = p.mode === "first" ? "first" : "third"; if (cameraMode !== want) toggleCameraMode(); return { view: cameraMode }; }
  });
  defineAction("recenter_camera", { description: "Reset the camera behind your character or ship.", run: () => { recenterCamera(); return true; } });
  defineAction("brake", {
    description: "Stop all ship movement immediately.",
    available: () => (!onFoot && !buggyMode && ship) ? true : "you must be flying the ship",
    run: () => { brakeShip(); return true; }
  });
  defineAction("park", {
    description: "Hold the ship at its position and heading, or release the hold.", params: { value: "boolean, default true" },
    available: () => (!onFoot && !buggyMode && ship) ? true : "you must be flying the ship",
    run: p => { setShipParked(p.value === undefined ? true : !!p.value); return { parked: shipParked }; }
  });
  defineAction("fire_ray_gun", {
    description: "Fire the ray gun / mining laser: Luna rocks, practice targets, or asteroid belt.",
    available: () => (!buggyMode && (onFoot || ship)) ? true : "you must be on foot or in the ship",
    run: () => { if(onFoot) fireRayGun(); else fireMiningLaser(); return { shots: explorerEquipment.shots, hits: explorerEquipment.hits, ore: explorerEquipment.oreMined }; }
  });
  defineAction("mine_belt", {
    description: "Fire the ship mining laser at asteroid-belt rocks in view.",
    available: () => (!onFoot && !buggyMode && ship) ? true : "board the ship and fly the belt",
    run: () => { fireMiningLaser(); return { shots: explorerEquipment.shots, ore: explorerEquipment.oreMined }; }
  });
  defineAction("sell_ore", {
    description: "Sell mined voxel ore for credits (3 CR each).",
    available: () => (onFoot && explorerEquipment.oreMined > 0) ? true : "mine ore first",
    run: () => sellMinedOre()
  });
  defineAction("sell_harvested_resources", {
    description: "Sell harvested Haven flora at Lemmy's Ranch for settlement credits.",
    available: () => (!onFoot ? "you must be on foot" : (!nearWorld(bartenderNpcRef,30) ? "you must be at Lemmy's Ranch" : ecologyResourceInventorySnapshot().some(item=>item.amount>0) ? true : "no harvested flora to sell")),
    run: () => sellHarvestedEcologyResources()
  });
  defineAction("deliver_ranch_supply", {
    description: "Deliver a selected resource and quantity from harvested inventory to Lemmy's Ranch; pays the current market quote.",
    params: {resource:"medicinal-herb, wild-berries or tree-resin",quantity:"positive whole-number quantity"},
    available: () => (!onFoot ? "you must be on foot" : (!nearWorld(bartenderNpcRef,30) ? "you must be at Lemmy's Ranch" : true)),
    run: p => deliverRanchSupply(p)
  });
  defineAction("advance_ranch_production", {
    description: "Advance six spatial Ranch cultivation plots by an explicit number of simulated hours (maximum 24 per step); local soil drives crop growth and regional biomass/organic matter limit harvest.",
    params: {elapsedHours:"positive simulated hours, maximum 24 per step"},
    available: () => onFoot && nearWorld(bartenderNpcRef,30) ? true : "must be at Lemmy's Ranch on foot",
    run: p => advanceRanchProduction(p)
  });
  defineAction("compost_ranch_plots", {
    description: "Apply available regional organic matter as compost to depleted Lemmy Ranch cultivation plots. Must be on foot at the Ranch.",
    available: () => onFoot && nearWorld(bartenderNpcRef,30) ? true : "must be at Lemmy Ranch on foot",
    run: () => compostRanchPlots()
  });
  defineAction("observe_ranch_cultivation", {
    description: "Observe Lemmy's Ranch spatial cultivation plots, crop growth, soil conditions and harvest history.",
    available: () => true,
    run: () => ranchCultivationSnapshot()
  });
  defineAction("observe_ranch_market", {
    description: "Observe Lemmy's Ranch flora-market prices, local population proxy and stock levels.",
    available: () => true,
    run: () => ranchFloraMarketSnapshot()
  });
  defineAction("advance_ranch_market", {
    description: "Advance Lemmy's Ranch resource consumption by an explicit number of simulated hours (maximum 24 per step).",
    params: {elapsedHours:"positive simulated hours, maximum 24 per step"},
    available: () => onFoot && nearWorld(bartenderNpcRef,30) ? true : "must be at Lemmy's Ranch on foot",
    run: p => advanceRanchMarket(p)
  });
  defineAction("open_wildlife_gates", {
    description: "Open the wildlife habitat gates when standing at the gate.",
    available: () => (habitatGateButton && habitatGateButton.style.display === "block") ? true : "not at the habitat gate",
    run: () => { openWildlifeHabitat(); return true; }
  });
  defineAction("buy", {
    description: "Buy an item from the nearby shop (Lemmy's Ranch, Moon Man's Rx, Sancho's Armory).", params: { item: "item name, e.g. Trail Rations" },
    available: needFoot,
    run: p => buyAnywhere(p.item)
  });
  defineAction("accept_quest", { description: "Ask Lemmy for work: accept the observatory delivery quest.", available: needFoot, run: () => { acceptRanchQuest(); return { quests: ranchGame.quests.map(q => ({ ...q })) }; } });
  defineAction("talk_nearest", {
    description: "Talk to the nearest Solar Commons resident; uses the same target validation and conversation-start implementation as talk_resident.",
    available: () => {
      if(!solarCommonsNearbyNPC)return "nobody to talk to nearby";
      return resolveSolarResidentTarget({residentId:solarResidentDialogueKey(solarCommonsNearbyNPC)}) ? true : "nearest resident is no longer within interaction range";
    },
    run: () => {
      if(!solarCommonsNearbyNPC)return {ok:false,reason:"NO_NEARBY_RESIDENT"};
      const target=resolveSolarResidentTarget({residentId:solarResidentDialogueKey(solarCommonsNearbyNPC)});
      return target ? beginSolarResidentDialogue(target) : {ok:false,reason:"RESIDENT_NOT_NEARBY"};
    }
  });

  function resolveSolarResidentTarget(params={}) {
    const requested=String(params.residentId||params.resident||params.name||"").trim();
    if(!requested||!stationInteriorMode||stationWalkRoot!==solarHabitatStation||!solarHabitatStation?.userData.biosphere||!playerAvatar)return null;
    const npcs=solarHabitatStation.userData.biosphere.npcs||[];
    const npc=npcs.find(item=>{
      const id=item.group.userData.krEcologyResident?.id||item.group.name;
      return id===requested||item.name.toLowerCase()===requested.toLowerCase();
    });
    if(!npc)return null;
    const distance=playerAvatar.getWorldPosition(new THREE.Vector3()).distanceTo(npc.group.getWorldPosition(new THREE.Vector3()));
    return distance<=8.5?{npc,distance}:null;
  }

  function beginSolarResidentDialogue(target){
    if(!target||!target.npc)return {ok:false,reason:"RESIDENT_NOT_NEARBY"};
    const npc=target.npc;
    solarCommonsNearbyNPC=npc;
    npc.visitorNearby=target.distance<=6.5;
    showSolarDialogue(npc);
    const activity=npc.group.userData.krActivity||{};
    const residentId=solarResidentDialogueKey(npc);
    const lines=Array.isArray(npc.dialogueLines)&&npc.dialogueLines.length?npc.dialogueLines:["Welcome to Solar Commons."];
    const dialogueIndex=solarCommonsDialogueCursors.get(residentId)||0;
    const result={ok:true,speaker:npc.name,line:solarDialogueText.textContent,residentId,role:npc.group.userData.role,activity:activity.role||npc.activity||"on duty",task:activity.task||null,visitorNearby:!!npc.visitorNearby,distanceM:Number(target.distance.toFixed(2)),dialogueIndex,dialogueLength:lines.length};
    advanceSolarDialogueCursor(npc);
    return result;
  }

  defineAction("talk_resident", {
    description: "Talk to a specific nearby Solar Commons resident by stable residentId or resident name; shares the same validated conversation-start implementation as talk_nearest and the player TALK control.",
    params: { residentId: "stable Solar Commons staff resident ID, or resident: RHEA, ORIN or TAVI" },
    available: p => resolveSolarResidentTarget(p)?true:"target resident is not nearby in Solar Commons",
    run: p => beginSolarResidentDialogue(resolveSolarResidentTarget(p))
  });

  defineAction("advance_resident_dialogue", {
    description: "Advance the conversation with a specific nearby Solar Commons resident by stable residentId or resident name; uses the same proximity-checked action path for players and agents.",
    params: { residentId: "stable Solar Commons staff resident ID, or resident: RHEA, ORIN or TAVI" },
    available: p => resolveSolarResidentTarget(p)?true:"target resident is not nearby in Solar Commons",
    run: p => {
      const target=resolveSolarResidentTarget(p);
      if(!target)return {ok:false,reason:"RESIDENT_NOT_NEARBY"};
      solarCommonsNearbyNPC=target.npc;
      target.npc.visitorNearby=target.distance<=6.5;
      const lines=target.npc.dialogueLines||["Welcome to Solar Commons."];
      showSolarDialogue();
      const npc=target.npc,activity=npc.group.userData.krActivity||{};
      const dialogueIndex=solarCommonsDialogueCursors.get(solarResidentDialogueKey(npc))||0;
      const result={
        ok:true,
        speaker:npc.name,
        line:solarDialogueText.textContent,
        residentId:npc.group.userData.krEcologyResident?.id||npc.group.name,
        role:npc.group.userData.role,
        activity:activity.role||npc.activity||"on duty",
        task:activity.task||null,
        visitorNearby:!!target.npc.visitorNearby,
        distanceM:Number(target.distance.toFixed(2)),
        dialogueIndex,
        dialogueLength:lines.length
      };
      advanceSolarDialogueCursor(npc);
      return result;
    }
  });

  defineAction("end_resident_dialogue", {
    description: "End the currently open Solar Commons resident conversation. The player CLOSE control and agents use this same action; optionally specify residentId to prevent closing a different resident's conversation.",
    params: { residentId: "optional stable ID or name of the resident whose open conversation should be closed" },
    available: p => {
      if(!solarCommonsDialogueNPC)return "no resident conversation is open";
      const activeId=solarResidentDialogueKey(solarCommonsDialogueNPC);
      const requested=String(p.residentId||p.resident||p.name||"").trim();
      return !requested||requested===activeId||solarCommonsDialogueNPC.name.toLowerCase()===requested.toLowerCase()
        ? true : "a different resident conversation is open";
    },
    run: p => {
      if(!solarCommonsDialogueNPC)return {ok:false,reason:"NO_OPEN_RESIDENT_CONVERSATION"};
      const npc=solarCommonsDialogueNPC,residentId=solarResidentDialogueKey(npc);
      const requested=String(p.residentId||p.resident||p.name||"").trim();
      if(requested&&requested!==residentId&&npc.name.toLowerCase()!==requested.toLowerCase())
        return {ok:false,reason:"DIFFERENT_RESIDENT_CONVERSATION_OPEN",residentId};
      solarDialoguePanel.style.display="none";
      solarCommonsDialogueNPC=null;
      return {ok:true,closed:true,residentId,speaker:npc.name};
    }
  });

  defineAction("observe_solar_commons", {
    description: "Observe the Solar Commons settlement: inspect every staff resident's stable identity, role, current activity, task, world position and distance from the player. Read-only; available while inside the station.",
    available: () => stationInteriorMode&&stationWalkRoot===solarHabitatStation&&solarHabitatStation?.userData.biosphere ? true : "not inside Solar Commons",
    run: () => {
      if(!stationInteriorMode||stationWalkRoot!==solarHabitatStation||!solarHabitatStation?.userData.biosphere||!playerAvatar)return {ok:false,reason:"SOLAR_COMMONS_NOT_ACTIVE"};
      const playerWorld=playerAvatar.getWorldPosition(new THREE.Vector3());
      const residents=(solarHabitatStation.userData.biosphere.npcs||[]).map(npc=>{
        const worldPosition=npc.group.getWorldPosition(new THREE.Vector3());
        const distance=playerWorld.distanceTo(worldPosition);
        const activity=npc.group.userData.krActivity||{};
        return {
          residentId:npc.group.userData.krEcologyResident?.id||npc.group.name,
          name:npc.name,
          role:npc.group.userData.role||null,
          activity:activity.role||npc.activity||"on duty",
          task:activity.task||null,
          visitorNearby:!!(npc.visitorNearby||distance<=6.5),
          distanceM:Number(distance.toFixed(2)),
          positionM:[Number(worldPosition.x.toFixed(2)),Number(worldPosition.y.toFixed(2)),Number(worldPosition.z.toFixed(2))]
        };
      });
      return {ok:true,settlement:"Solar Commons",habitatId:"habitat:solar-commons-geode",residentCount:residents.length,residents,observation:"Live read-only snapshot; resident activity is observational state, not a promise of autonomous task execution."};
    }
  });

