  // ============================================================
  // ROOT CONTAINER
  // ============================================================

  const root = document.createElement("div");

  root.id = "kepler-reach-root";

  Object.assign(root.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    background: "#11152a",
    zIndex: "9998",
    fontFamily: "monospace"
  });

  document.body.appendChild(root);

  // Shared top action strip keeps contextual buttons away from the
  // right-side camera/look pad and lower movement controls.
  const topActionBar = document.createElement("div");
  Object.assign(topActionBar.style, {
    position: "absolute", top: "10px", left: "50%",
    transform: "translateX(-50%)", width: "calc(100% - 16px)",
    maxWidth: "1100px", display: "flex", flexDirection: "row",
    flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start",
    gap: "6px", zIndex: "80", pointerEvents: "none"
  });
  root.appendChild(topActionBar);

  const navReadout = document.createElement("div");
  Object.assign(navReadout.style, {
    position: "absolute", top: "50px", left: "8px",
    width: "auto", maxWidth: "min(520px, calc(100% - 16px))",
    boxSizing: "border-box", display: "flex", flexWrap: "wrap",
    justifyContent: "flex-start", alignContent: "flex-start",
    gap: "4px 12px", padding: "6px 9px",
    border: "1px solid rgba(129,178,190,.34)",
    borderRadius: "5px", background: "rgba(5,15,25,.76)",
    color: "#c5e1df", font: "10px/1.4 monospace",
    letterSpacing: ".35px", textAlign: "left",
    textShadow: "0 1px 4px #000", pointerEvents: "none",
    zIndex: "81"
  });
  navReadout.innerHTML = '<span id="kr-nav-coords">HAVEN --</span><span id="kr-nav-heading">HDG --</span><span id="kr-nav-xyz" style="flex:1 0 100%;opacity:.86">WORLD XYZ --</span><span id="kr-nav-ship" style="flex:1 0 100%">SHIP --</span>';
  root.appendChild(navReadout);

  const actionButtons = document.createElement("div");
  Object.assign(actionButtons.style, {
    position: "absolute", top: "8px", left: "8px", right: "8px",
    width: "auto", maxWidth: "none", boxSizing: "border-box",
    display: "flex", flexDirection: "row", flexWrap: "nowrap",
    justifyContent: "flex-start", alignItems: "center",
    alignContent: "center", gap: "5px", padding: "0 2px 3px",
    overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none",
    WebkitOverflowScrolling: "touch", pointerEvents: "auto",
    zIndex: "90", isolation: "isolate"
  });
  root.appendChild(actionButtons);

  const modeHint = document.createElement("div");
  Object.assign(modeHint.style, {
    order: "2", flex: "1 0 100%", display: "none",
    boxSizing: "border-box", padding: "4px 8px", margin: "0 auto",
    maxWidth: "100%", borderRadius: "4px",
    background: "rgba(10,24,32,.82)", color: "#ffe0a6",
    border: "1px solid rgba(255,204,132,.42)",
    font: "bold 10px monospace", textAlign: "center",
    letterSpacing: ".6px", pointerEvents: "none"
  });
  topActionBar.appendChild(modeHint);
  let modeHintTimer = 0;
  function showModeHint(message) {
    modeHint.textContent = message;
    modeHint.style.display = "block";
    if (modeHintTimer) clearTimeout(modeHintTimer);
    modeHintTimer = setTimeout(() => { modeHint.style.display = "none"; }, 4200);
  }

  function placeTopAction(button) {
    Object.assign(button.style, {
      position: "relative", top: "auto", right: "auto",
      bottom: "auto", left: "auto", minWidth: "0",
      width: "auto", maxWidth: "none", padding: "7px 9px", margin: "0",
      minHeight: "34px", height: "34px", boxSizing: "border-box",
      fontSize: "9px", lineHeight: "1", whiteSpace: "nowrap",
      flex: "0 0 auto", pointerEvents: "auto", touchAction: "manipulation",
      WebkitTapHighlightColor: "transparent", userSelect: "none", WebkitUserSelect: "none", zIndex: "90"
    });
    actionButtons.appendChild(button);
  }

  const ecologyGatherButton=document.createElement("button");
  ecologyGatherButton.type="button";
  ecologyGatherButton.textContent="GATHER";
  Object.assign(ecologyGatherButton.style,{position:"absolute",top:"112px",left:"50%",transform:"translateX(-50%)",display:"none",zIndex:"120",padding:"10px 18px",borderRadius:"5px",border:"1px solid #c6b77d",background:"rgba(42,37,19,.96)",color:"#f4e8b7",font:"bold 12px monospace",letterSpacing:"1px",touchAction:"manipulation"});
  root.appendChild(ecologyGatherButton);
  let ecologyGatherTargetId=null;
  ecologyGatherButton.addEventListener("click",()=>{
    if(!ecologyGatherTargetId)return;
    const result=runAction("ecology.harvest_nearest",{});
    if(result.ok&&result.result&&result.result.ok){
      setStatus("GATHERED // "+result.result.amount+" "+String(result.result.resource||"RESOURCE").toUpperCase());
      ecologyGatherTargetId=null;
      updateEcologyHarvestInteraction();
    }else setStatus("GATHER // "+(result.reason||result.result?.reason||result.error||"UNAVAILABLE"));
  });
  let solarCommonsNearbyNPC = null;
  let solarCommonsDialogueNPC = null;
  const solarCommonsDialogueCursors = new Map();
  const solarTalkButton=document.createElement("button");
  solarTalkButton.type="button";solarTalkButton.textContent="TALK";
  Object.assign(solarTalkButton.style,{position:"absolute",top:"68px",left:"50%",transform:"translateX(-50%)",display:"none",zIndex:"120",padding:"10px 18px",borderRadius:"5px",border:"1px solid #9acdb9",background:"rgba(13,38,43,.96)",color:"#e5f4d8",font:"bold 12px monospace",letterSpacing:"1px",touchAction:"manipulation"});
  root.appendChild(solarTalkButton);
  const solarDialoguePanel=document.createElement("div");
  Object.assign(solarDialoguePanel.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",display:"none",width:"min(420px, calc(100% - 36px))",boxSizing:"border-box",padding:"18px",zIndex:"130",border:"1px solid rgba(151,211,188,.75)",borderRadius:"8px",background:"rgba(9,25,31,.97)",color:"#e8ead7",font:"13px/1.55 monospace",boxShadow:"0 12px 36px rgba(0,0,0,.55)",pointerEvents:"auto"});
  const solarDialogueTitle=document.createElement("div");
  Object.assign(solarDialogueTitle.style,{font:"bold 14px monospace",letterSpacing:"1px",color:"#ffd58b",marginBottom:"10px"});
  const solarDialogueText=document.createElement("div");
  Object.assign(solarDialogueText.style,{minHeight:"76px",whiteSpace:"normal",marginBottom:"14px"});
  const solarDialogueActions=document.createElement("div");
  Object.assign(solarDialogueActions.style,{display:"flex",gap:"8px",justifyContent:"flex-end"});
  const solarDialogueNext=document.createElement("button");solarDialogueNext.type="button";solarDialogueNext.textContent="NEXT";
  const solarDialogueClose=document.createElement("button");solarDialogueClose.type="button";solarDialogueClose.textContent="CLOSE";
  for(const b of [solarDialogueNext,solarDialogueClose])Object.assign(b.style,{padding:"9px 14px",borderRadius:"4px",border:"1px solid #8db9a7",background:"#203e40",color:"#f1e7c9",font:"bold 11px monospace",touchAction:"manipulation"});
  solarDialogueActions.append(solarDialogueNext,solarDialogueClose);solarDialoguePanel.append(solarDialogueTitle,solarDialogueText,solarDialogueActions);root.appendChild(solarDialoguePanel);
  function solarResidentDialogueKey(npc){
    return String(npc?.group?.userData?.krEcologyResident?.id||npc?.group?.name||npc?.name||"unknown-resident");
  }
  function showSolarDialogue(npc=solarCommonsNearbyNPC){
    if(!npc)return;
    solarCommonsDialogueNPC=npc;
    const lines=npc.dialogueLines||["Welcome to Solar Commons."];
    const residentId=solarResidentDialogueKey(npc);
    const index=lines.length?((solarCommonsDialogueCursors.get(residentId)||0)%lines.length):0;
    solarCommonsDialogueCursors.set(residentId,index);
    const state=npc.group.userData.krActivity||{};
    const activity=state.role||npc.activity||"on duty";
    solarDialogueTitle.textContent=npc.name+" // "+npc.group.userData.role+" // "+activity.replace(/-/g," ").toUpperCase();
    solarDialogueText.textContent=lines[index];
    solarDialoguePanel.style.display="block";
    solarDialogueNext.textContent=index===lines.length-1?"RESTART":"NEXT";
  }
  function advanceSolarDialogueCursor(npc){
    if(!npc)return 0;
    const residentId=solarResidentDialogueKey(npc),lines=npc.dialogueLines||["Welcome to Solar Commons."];
    if(!lines.length){solarCommonsDialogueCursors.set(residentId,0);return 0;}
    const current=(solarCommonsDialogueCursors.get(residentId)||0)%lines.length;
    const next=(current+1)%lines.length;
    solarCommonsDialogueCursors.set(residentId,next);
    return next;
  }
  solarTalkButton.addEventListener("click",()=>{if(!solarCommonsNearbyNPC)return;const residentId=solarCommonsNearbyNPC.group.userData.krEcologyResident?.id||solarCommonsNearbyNPC.group.name;const result=runAction("talk_resident",{residentId});if(!result.ok)setStatus("SOLAR COMMONS // "+(result.reason||result.error||"INTERACTION UNAVAILABLE"));});
  solarDialogueNext.addEventListener("click",()=>{if(!solarCommonsDialogueNPC)return;const residentId=solarResidentDialogueKey(solarCommonsDialogueNPC);const result=runAction("advance_resident_dialogue",{residentId});if(!result.ok)setStatus("SOLAR COMMONS // "+(result.reason||result.error||"DIALOGUE ADVANCE UNAVAILABLE"));});
  solarDialogueClose.addEventListener("click",()=>{if(!solarCommonsDialogueNPC)return;const residentId=solarResidentDialogueKey(solarCommonsDialogueNPC);const result=runAction("end_resident_dialogue",{residentId});if(!result.ok)setStatus("SOLAR COMMONS // "+(result.reason||result.error||"DIALOGUE CLOSE UNAVAILABLE"));});
  function updateSolarCommonsInteraction(){
    if(!onFoot||playerInSpaceFlight||!stationInteriorMode||stationWalkRoot!==solarHabitatStation||!solarHabitatStation?.userData.biosphere){
      if(solarHabitatStation?.userData.biosphere)for(const npc of solarHabitatStation.userData.biosphere.npcs)npc.visitorNearby=false;
      solarTalkButton.style.display="none";solarCommonsNearbyNPC=null;solarCommonsDialogueNPC=null;solarDialoguePanel.style.display="none";return;
    }
    const npcs=solarHabitatStation.userData.biosphere.npcs,playerWorld=playerAvatar.getWorldPosition(new THREE.Vector3());
    let nearest=null,best=8.5;
    for(const npc of npcs){
      const distance=playerWorld.distanceTo(npc.group.getWorldPosition(new THREE.Vector3()));
      npc.visitorNearby=distance<=6.5;
      if(distance<best){best=distance;nearest=npc;}
    }
    solarCommonsNearbyNPC=nearest;solarTalkButton.style.display=nearest?"block":"none";
    if(nearest)solarTalkButton.textContent="TALK TO "+nearest.name;else solarDialoguePanel.style.display="none";
  }

  function nearestEcologyResource(position,maxDistance=3.8){
    const actor=worldVector(position);
    if(!actor)return null;
    const origin=new THREE.Vector3(actor[0],actor[1],actor[2]);
    let nearest=null,best=Math.max(1,Math.min(8,Number(maxDistance)||3.8));
    for(const [id,record] of ecologyResourceNodes){
      if(record.depleted)continue;
      const entity=WorldService.getEntity(id);
      if(!entity||!entity.object||!entity.object.parent)continue;
      const worldPosition=entity.object.getWorldPosition(new THREE.Vector3());
      const distance=origin.distanceTo(worldPosition);
      if(distance<best){best=distance;nearest={id,record,distance:Number(distance.toFixed(2))};}
    }
    return nearest;
  }

  function updateEcologyHarvestInteraction(){
    if(!onFoot||playerInSpaceFlight||!playerAvatar){
      ecologyGatherTargetId=null;
      ecologyGatherButton.style.display="none";
      return;
    }
    const playerWorld=playerAvatar.getWorldPosition(new THREE.Vector3());
    const nearest=nearestEcologyResource(playerWorld,3.8);
    ecologyGatherTargetId=nearest?nearest.id:null;
    ecologyGatherButton.style.display=nearest?"block":"none";
    if(nearest)ecologyGatherButton.textContent="GATHER "+String(nearest.record.label||nearest.record.resource||"RESOURCE").toUpperCase();
  }

  // ============================================================
  // HUD
  // ============================================================

  const hud = document.createElement("div");

  Object.assign(hud.style, {
    display: "none",
    position: "absolute",
    top: "104px",
    left: "20px",
    zIndex: "10",
    color: "#f2e6c8",
    fontSize: "12px",
    lineHeight: "1.8",
    pointerEvents: "none",
    textShadow: "0 2px 5px #000"
  });

  hud.innerHTML = `
    <div style="
      color:#ffd477;
      font-size:18px;
      letter-spacing:3px;
    ">KEPLER REACH</div>

    <div>PROCEDURAL UNIVERSE // BUILD 0.4.06</div>

    <div id="kr-location">LOCATION: INITIALIZING</div>
    <div id="kr-speed">VELOCITY: 0</div>
    <div id="kr-distance">HAVEN: SCANNING</div>
    <div id="kr-target">LANDING SITE: ACQUIRING</div>
    <div id="kr-phase">FLIGHT PHASE: INITIALIZING</div>
    <div id="kr-moon">LUNA: TRACKING</div>
    <div id="kr-status">LOADING ENGINE</div>
  `;

  root.appendChild(hud);

  // HOME / HAVEN RETURN CONTROL
  const homeButton = document.createElement("button");
  homeButton.type = "button";
  homeButton.textContent = "⌂  HOME / HAVEN";
  Object.assign(homeButton.style, {
    position: "absolute", top: "18px", right: "18px", zIndex: "25",
    padding: "11px 15px", color: "#f0d6a4",
    background: "rgba(13,27,43,.88)", border: "1px solid #9b8059",
    borderRadius: "5px", font: "bold 12px monospace",
    letterSpacing: "1px", cursor: "pointer", touchAction: "manipulation",
    boxShadow: "0 2px 12px rgba(0,0,0,.35)"
  });
  homeButton.addEventListener("click", returnHome);
  placeTopAction(homeButton);

  // Three selectable on-foot explorers. The original procedural spaceman is the default.
  const explorerSelectorButton=document.createElement("button");
  explorerSelectorButton.type="button";
  explorerSelectorButton.textContent="🧑‍🚀";
  explorerSelectorButton.title="Select explorer character";
  explorerSelectorButton.setAttribute("aria-label","Select explorer character");
  Object.assign(explorerSelectorButton.style,{order:"-1000",marginRight:"auto",flex:"0 0 36px",width:"36px",minWidth:"36px",height:"36px",padding:"0",display:"inline-flex",alignItems:"center",justifyContent:"center",color:"#d9f2e8",background:"rgba(13,27,43,.92)",border:"1px solid #648f87",borderRadius:"50%",font:"22px sans-serif",lineHeight:"1",cursor:"pointer",touchAction:"manipulation",boxShadow:"0 2px 12px rgba(0,0,0,.35)"});
  placeTopAction(explorerSelectorButton);
  const explorerSelectorPanel=document.createElement("div");
  Object.assign(explorerSelectorPanel.style,{position:"absolute",top:"48px",left:"8px",zIndex:"126",display:"none",minWidth:"210px",padding:"8px",border:"1px solid rgba(116,174,158,.85)",borderRadius:"6px",background:"rgba(8,23,30,.97)",boxShadow:"0 10px 28px rgba(0,0,0,.5)",pointerEvents:"auto"});
  const explorerSelectorTitle=document.createElement("div");
  explorerSelectorTitle.textContent="SELECT EXPLORER";
  Object.assign(explorerSelectorTitle.style,{padding:"5px 7px 9px",color:"#ffd58b",font:"bold 10px monospace",letterSpacing:"1px"});
  const explorerOriginalOption=document.createElement("button"),explorerGeorgeOption=document.createElement("button"),explorerTrashOption=document.createElement("button");
  for(const option of [explorerOriginalOption,explorerGeorgeOption,explorerTrashOption]){
    option.type="button";
    Object.assign(option.style,{display:"block",width:"100%",margin:"3px 0",padding:"10px 9px",textAlign:"left",color:"#e7f2e8",background:"#18353a",border:"1px solid #547e77",borderRadius:"4px",font:"bold 11px monospace",letterSpacing:".4px",cursor:"pointer",touchAction:"manipulation"});
  }
  explorerOriginalOption.textContent="ORIGINAL SPACEMAN";
  explorerGeorgeOption.textContent="GEORGE-2077";
  explorerTrashOption.textContent="TRASH-CAN ROBOT";
  explorerSelectorPanel.append(explorerSelectorTitle,explorerOriginalOption,explorerGeorgeOption,explorerTrashOption);
  root.appendChild(explorerSelectorPanel);
  function refreshExplorerSelectorUI(){
    const label=activeExplorerCharacter==="trash-can"?"TRASH-CAN ROBOT":activeExplorerCharacter==="george"?"GEORGE-2077":"ORIGINAL SPACEMAN";
    explorerSelectorButton.textContent="🧑‍🚀";
    explorerSelectorButton.title="Explorer: "+label+" — select character";
    explorerSelectorButton.setAttribute("aria-label","Explorer: "+label+". Select character");
    explorerOriginalOption.style.borderColor=activeExplorerCharacter==="original"?"#f4cf83":"#547e77";
    explorerGeorgeOption.style.borderColor=activeExplorerCharacter==="george"?"#f4cf83":"#547e77";
    explorerTrashOption.style.borderColor=activeExplorerCharacter==="trash-can"?"#f4cf83":"#547e77";
  }
  // Use Pointer Events directly. Some mobile WebViews/CyTube touch layers
  // suppress the synthetic click event after a touch, so click-only controls
  // can appear responsive but never invoke their action.
  const selectorPointerAction=(element,action)=>{
    element.style.pointerEvents="auto";
    element.style.touchAction="manipulation";
    element.addEventListener("pointerdown",event=>{
      if(event.isPrimary===false)return;
      if(event.cancelable)event.preventDefault();
      event.stopPropagation();
      action();
    },{passive:false});
    // Keyboard and accessibility activation remains available.
    element.addEventListener("click",event=>{
      if(event.detail===0){event.preventDefault();event.stopPropagation();action();}
    });
  };
  selectorPointerAction(explorerSelectorButton,()=>{
    explorerSelectorPanel.style.display=explorerSelectorPanel.style.display==="none"?"block":"none";
  });
  selectorPointerAction(explorerOriginalOption,()=>{
    explorerSelectorPanel.style.display="none";
    selectExplorerCharacter("original");
  });
  selectorPointerAction(explorerGeorgeOption,()=>{
    explorerSelectorPanel.style.display="none";
    selectExplorerCharacter("george");
  });
  selectorPointerAction(explorerTrashOption,()=>{
    explorerSelectorPanel.style.display="none";
    explorerSelectorButton.textContent="LOADING: TRASH-CAN...";
    setStatus("LOADING TRASH-CAN ROBOT // PLEASE WAIT");
    selectExplorerCharacter("trash-can");
  });
  refreshExplorerSelectorUI();

  // LANDING CONTROL
  landingButton = document.createElement("button");
  landingButton.type = "button";
  landingButton.textContent = "LANDING ASSIST";
  Object.assign(landingButton.style, {
    position: "absolute", top: "62px", right: "18px", zIndex: "25",
    minWidth: "154px", padding: "11px 15px",
    color: "#d5e8e7", background: "rgba(13,27,43,.88)",
    border: "1px solid #527f83", borderRadius: "5px",
    font: "bold 11px monospace", letterSpacing: "1px",
    cursor: "pointer", touchAction: "manipulation",
    boxShadow: "0 2px 12px rgba(0,0,0,.35)",
    opacity: "0.48"
  });
  landingButton.disabled = true;
  landingButton.addEventListener("click", () => {
    if (landingState === "approach") {
      landingState = "idle";
      clearKeys();
      setStatus("LANDING ASSIST ABORTED // MANUAL FLIGHT");
      return;
    }
    if (landingState === "landed") return;
    const distance = ship && landingTarget
      ? ship.position.distanceTo(landingTarget)
      : Infinity;
    if (distance > 220) {
      setStatus("LANDING ASSIST LOCKED // CLOSE TO THE BEACON");
      return;
    }
    setShipParked(false);
    activeSurfaceBody = activeLandingBody;
    landingState = "approach";
    clearKeys();
    velocity.x = velocity.y = velocity.z = 0;
    setStatus("LANDING ASSIST ENGAGED // ALIGNING WITH PAD");
  });
  placeTopAction(landingButton);

  // ON-FOOT CONTROLS
  disembarkButton = document.createElement("button");
  disembarkButton.type = "button";
  disembarkButton.textContent = "↗  DISEMBARK";
  Object.assign(disembarkButton.style, {
    position: "absolute", top: "106px", right: "18px", zIndex: "25",
    minWidth: "154px", padding: "11px 15px",
    color: "#e4d5b5", background: "rgba(20,31,34,.92)",
    border: "1px solid #a18a60", borderRadius: "5px",
    font: "bold 11px monospace", letterSpacing: "1px",
    cursor: "pointer", touchAction: "manipulation",
    display: "none"
  });
  disembarkButton.addEventListener("click", disembark);
  placeTopAction(disembarkButton);

  boardShipButton = document.createElement("button");
  boardShipButton.type = "button";
  boardShipButton.textContent = "BOARD SHIP / LAUNCH";
  Object.assign(boardShipButton.style, {
    position: "absolute", top: "106px", right: "18px", zIndex: "25",
    minWidth: "154px", padding: "11px 15px",
    color: "#d5e8e7", background: "rgba(13,27,43,.92)",
    border: "1px solid #527f83", borderRadius: "5px",
    font: "bold 11px monospace", letterSpacing: "1px",
    cursor: "pointer", touchAction: "manipulation",
    display: "none"
  });
  boardShipButton.addEventListener("click", boardShip);
  placeTopAction(boardShipButton);
  buggyInteractButton = document.createElement("button");
  buggyInteractButton.type = "button";
  buggyInteractButton.textContent = "ENTER MOON BUGGY";
  Object.assign(buggyInteractButton.style, { position:"absolute", top:"150px", right:"18px", zIndex:"25", minWidth:"154px", padding:"11px 15px", color:"#f3dfad", background:"rgba(35,48,39,.94)", border:"1px solid #9ebd83", borderRadius:"5px", font:"bold 11px monospace", letterSpacing:"1px", cursor:"pointer", touchAction:"manipulation", display:"none" });
  buggyInteractButton.addEventListener("click", toggleBuggy);
  placeTopAction(buggyInteractButton);
  maritimeInteractButton=document.createElement("button");maritimeInteractButton.type="button";maritimeInteractButton.textContent="MARITIME";
  Object.assign(maritimeInteractButton.style,{position:"absolute",top:"150px",right:"18px",zIndex:"25",minWidth:"170px",padding:"11px 15px",color:"#d8f0ec",background:"rgba(13,42,52,.94)",border:"1px solid #69b8bd",borderRadius:"5px",font:"bold 11px monospace",letterSpacing:"1px",cursor:"pointer",touchAction:"manipulation",display:"none"});
  maritimeInteractButton.addEventListener("click",handleMaritimeAction);placeTopAction(maritimeInteractButton);
  habitatGateButton = document.createElement("button");
  habitatGateButton.type = "button";
  habitatGateButton.textContent = "OPEN WILDLIFE GATES";
  Object.assign(habitatGateButton.style, {position:"absolute",top:"196px",right:"18px",zIndex:"25",minWidth:"174px",padding:"11px 14px",color:"#f5e9c9",background:"rgba(38,62,48,.94)",border:"1px solid #9acb91",borderRadius:"5px",font:"bold 11px monospace",letterSpacing:"1px",cursor:"pointer",touchAction:"manipulation",display:"none"});
  habitatGateButton.addEventListener("click", openWildlifeHabitat);
  placeTopAction(habitatGateButton);
  ranchInteractButton=document.createElement("button");ranchInteractButton.type="button";ranchInteractButton.textContent="LEMMY'S RANCH";
  Object.assign(ranchInteractButton.style,{position:"absolute",top:"236px",right:"18px",zIndex:"25",padding:"11px 14px",color:"#ffe6b0",background:"rgba(73,43,29,.96)",border:"1px solid #d4a65d",borderRadius:"5px",font:"bold 11px monospace",cursor:"pointer",display:"none"});
  ranchInteractButton.addEventListener("click",()=>openRanchPanel("bar"));placeTopAction(ranchInteractButton);
  moonRxButton=document.createElement("button");moonRxButton.type="button";moonRxButton.textContent="MOON MAN'S RX";Object.assign(moonRxButton.style,{position:"absolute",top:"236px",right:"18px",zIndex:"25",padding:"11px 14px",color:"#fff0c0",background:"rgba(55,95,83,.97)",border:"1px solid #f0cf58",borderRadius:"5px",font:"bold 11px monospace",cursor:"pointer",display:"none"});moonRxButton.addEventListener("click",()=>openShopPanel("rx"));placeTopAction(moonRxButton);
  sanchosButton=document.createElement("button");sanchosButton.type="button";sanchosButton.textContent="SANCHO'S ARMORY";Object.assign(sanchosButton.style,{position:"absolute",top:"236px",right:"18px",zIndex:"25",padding:"11px 14px",color:"#fff0c0",background:"rgba(112,53,42,.97)",border:"1px solid #f0cf58",borderRadius:"5px",font:"bold 11px monospace",cursor:"pointer",display:"none"});sanchosButton.addEventListener("click",()=>openShopPanel("armory"));placeTopAction(sanchosButton);
  whizzDanceButton=document.createElement("button");whizzDanceButton.type="button";whizzDanceButton.textContent="WHIZZ'S DANCE HOUSE";Object.assign(whizzDanceButton.style,{position:"absolute",top:"236px",right:"18px",zIndex:"25",padding:"11px 14px",color:"#fff0c0",background:"rgba(102,55,116,.97)",border:"1px solid #ffd92f",borderRadius:"5px",font:"bold 11px monospace",cursor:"pointer",display:"none"});whizzDanceButton.addEventListener("click",openWhizzDancePanel);placeTopAction(whizzDanceButton);
  ranchPanel=document.createElement("div");Object.assign(ranchPanel.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",width:"min(450px,calc(100% - 28px))",maxHeight:"78vh",overflowY:"auto",padding:"15px",boxSizing:"border-box",border:"2px solid #c69a4e",borderRadius:"9px",background:"rgba(35,25,22,.97)",color:"#f5e5c8",font:"13px monospace",zIndex:"150",display:"none"});root.appendChild(ranchPanel);
  shopPanel=document.createElement("div");Object.assign(shopPanel.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",width:"min(450px,calc(100% - 28px))",maxHeight:"78vh",overflowY:"auto",padding:"15px",boxSizing:"border-box",border:"3px solid #b51f18",borderRadius:"7px",background:"rgba(38,31,21,.98)",color:"#fff0c0",font:"13px monospace",zIndex:"151",display:"none"});root.appendChild(shopPanel);
  whizzDancePanel=document.createElement("div");Object.assign(whizzDancePanel.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",width:"min(430px,calc(100% - 28px))",padding:"18px",boxSizing:"border-box",border:"3px solid #ffd92f",borderRadius:"9px",background:"rgba(43,30,55,.97)",color:"#fff0c0",font:"13px monospace",zIndex:"152",display:"none",textAlign:"center"});root.appendChild(whizzDancePanel);
  function ranchBtn(label,fn){const b=document.createElement("button");b.textContent=label;Object.assign(b.style,{display:"block",width:"100%",margin:"6px 0",padding:"10px",background:"#59402c",color:"#ffe6b0",border:"1px solid #9c7548",borderRadius:"5px",font:"bold 12px monospace"});b.addEventListener("click",fn);return b;}
  function runRanchTradeAction(action,params={}){const outcome=runAction(action,params);const result=outcome&&outcome.ok?outcome.result:null;if(!outcome||!outcome.ok||!result||result.ok!==true){const reason=outcome&&outcome.reason||result&&result.reason||outcome&&outcome.error||"TRADE_FAILED";ranchGame.dialogue="Trade unavailable: "+String(reason).replace(/_/g," ").toLowerCase()+".";setStatus("RANCH TRADE UNAVAILABLE // "+String(reason).replace(/_/g," ").toUpperCase());renderRanchPanel("bar");}return outcome;}
  // Player controls and agent commands both enter the same action registry.
  // This wrapper only presents the shared action result in the Ranch panel.
  function runRanchPanelAction(action,params={},successMessage="Ranch activity completed."){
    const outcome=runAction(action,params);
    const result=outcome&&outcome.ok?outcome.result:null;
    if(!outcome||!outcome.ok||!result||result.ok!==true){
      const reason=outcome&&outcome.reason||result&&result.reason||outcome&&outcome.error||"ACTION_FAILED";
      ranchGame.dialogue="Ranch activity unavailable: "+String(reason).replace(/_/g," ").toLowerCase()+".";
      setStatus("RANCH ACTION UNAVAILABLE // "+String(reason).replace(/_/g," ").toUpperCase());
    }else{
      ranchGame.dialogue=successMessage;
      setStatus("RANCH // "+successMessage.toUpperCase());
    }
    if(ranchPanel&&ranchPanel.style.display!=="none")renderRanchPanel("bar");
    return outcome;
  }
  function openRanchPanel(tab="bar"){if(!onFoot)return;ranchPanel.style.display="block";renderRanchPanel(tab);}
  function renderRanchPanel(tab="bar"){
    ranchPanel.replaceChildren();const title=document.createElement("h2");title.textContent="LEMMY'S RANCH";title.style.color="#ffd17f";ranchPanel.appendChild(title);
    const money=document.createElement("p");money.textContent="CREDITS: "+ranchGame.credits;ranchPanel.appendChild(money);
    for(const [label,key] of [["BAR","bar"],["INVENTORY","inventory"],["QUESTS","quests"]])ranchPanel.appendChild(ranchBtn(label,()=>renderRanchPanel(key)));
    if(tab==="bar"){
      const talk=document.createElement("p");talk.textContent=ranchGame.dialogue;ranchPanel.appendChild(talk);
      const shopTitle=document.createElement("h3");shopTitle.textContent="BAR & GENERAL GOODS";ranchPanel.appendChild(shopTitle);
      for(const item of ranchShop)ranchPanel.appendChild(ranchBtn("BUY "+item.name+" — "+item.price+" CREDITS",()=>buyRanchItem(item.name)));
      ranchPanel.appendChild(ranchBtn("SELL MINED ORE ("+explorerEquipment.oreMined+" × 3 CR)",()=>sellMinedOre()));
      const harvestedCount=ecologyResourceInventorySnapshot().reduce((sum,item)=>sum+item.amount,0);
      ranchPanel.appendChild(ranchBtn("SELL HARVESTED FLORA ("+harvestedCount+" ITEMS)",()=>runRanchTradeAction("sell_harvested_resources",{})));
      const cultivation=ranchCultivationSnapshot();
      const cultivationInfo=document.createElement("p");
      cultivationInfo.textContent="RANCH CULTIVATION // "+cultivation.plotCount+" PLOTS // "+cultivation.plantedCount+" PLANTED";
      ranchPanel.appendChild(cultivationInfo);
      for(const plot of cultivation.plots){
        const plotInfo=document.createElement("p");
        plotInfo.textContent=plot.label.toUpperCase()+" // "+plot.growthPercent+"% GROWN // "+plot.resource.replace(/-/g," ").toUpperCase();
        ranchPanel.appendChild(plotInfo);
      }
      const market=ranchFloraMarketSnapshot();
      const marketInfo=document.createElement("p");
      marketInfo.textContent="LOCAL MARKET // "+market.population+" STAFF & PERFORMERS";
      ranchPanel.appendChild(marketInfo);
      for(const item of market.items){
        const row=document.createElement("p");
        row.textContent=item.resource.replace(/-/g," ").toUpperCase()+": "+item.unitPrice+" CR EACH // STOCK "+item.stock+" // SHORTAGE "+item.unmetDemand;
        ranchPanel.appendChild(row);
        const held=Math.max(0,Math.floor(Number(ecologyResourceInventory.get(item.resource))||0));
        if(held>0)ranchPanel.appendChild(ranchBtn("DELIVER "+held+" "+item.resource.replace(/-/g," ").toUpperCase(),()=>runRanchTradeAction("deliver_ranch_supply",{resource:item.resource,quantity:held})));
      }
      ranchPanel.appendChild(ranchBtn("ADVANCE SETTLEMENT 1 HOUR",()=>runRanchPanelAction("advance_ranch_market",{elapsedHours:1},"Settlement advanced one hour.")));
      ranchPanel.appendChild(ranchBtn("ADVANCE CULTIVATION + HARVEST — 1 HOUR",()=>runRanchPanelAction("advance_ranch_production",{elapsedHours:1},"Cultivation advanced one hour.")));
      ranchPanel.appendChild(ranchBtn("COMPOST CULTIVATION BEDS",()=>runRanchPanelAction("compost_ranch_plots",{},"Compost applied to the cultivation beds.")));
      ranchPanel.appendChild(ranchBtn("ASK LEMMY FOR WORK",()=>{ranchGame.dialogue="Visit the North Pole Observatory and report back. I'll pay 75 credits.";renderRanchPanel("bar");}));
      ranchPanel.appendChild(ranchBtn("ACCEPT OBSERVATORY DELIVERY",acceptRanchQuest));
      const dancer=saloonDancers.find(d=>d.group.visible);
      if(dancer){
        ranchPanel.appendChild(ranchBtn("TALK TO "+dancer.group.userData.npcName,()=>{ranchGame.dialogue=dancer.group.userData.npcName+": "+["The band plays better when the floor is full!","Lemmy keeps the best stories behind the bar.","Maybe you can show me the sights in that buggy."][saloonDancers.indexOf(dancer)%3];renderRanchPanel("bar");}));
        ranchPanel.appendChild(ranchBtn("INVITE "+dancer.group.userData.npcName+" FOR A BUGGY RIDE",()=>inviteRanchDancer(dancer)));
      }
      if(ranchPassengerDancer)ranchPanel.appendChild(ranchBtn("RETURN "+ranchPassengerDancer.group.userData.npcName+" TO THE RANCH",returnRanchDancer));
    }else if(tab==="inventory"){
      const h=document.createElement("h3");h.textContent="YOUR PACK";ranchPanel.appendChild(h);
      if(!ranchGame.inventory.length){const p=document.createElement("p");p.textContent="Empty";ranchPanel.appendChild(p);}
      for(const item of ranchGame.inventory){const p=document.createElement("p");p.textContent=item.name+" × "+item.quantity;ranchPanel.appendChild(p);}
    }else{
      const h=document.createElement("h3");h.textContent="YOUR JOBS";ranchPanel.appendChild(h);
      for(const q of ranchGame.quests){const p=document.createElement("p");p.textContent=q.title+" — "+(q.complete?"COMPLETE":"IN PROGRESS");ranchPanel.appendChild(p);}
    }
    ranchPanel.appendChild(ranchBtn("CLOSE",()=>{ranchPanel.style.display="none";}));
  }
  function addRanchItem(name){let item=ranchGame.inventory.find(x=>x.name===name);if(!item){item={name,quantity:0};ranchGame.inventory.push(item);}item.quantity++;}
  function buyRanchItem(name){const item=ranchShop.find(x=>x.name===name);if(!item)return false;if(ranchGame.credits<item.price){ranchGame.dialogue="You're a little short on credits, partner.";renderRanchPanel("bar");return false;}ranchGame.credits-=item.price;addRanchItem(name);ranchGame.dialogue="Pleasure doing business. "+name+" is in your pack.";renderRanchPanel("bar");setStatus("PURCHASE COMPLETE // -"+item.price+" CREDITS");return true;}
  function acceptRanchQuest(){if(ranchGame.quests.some(q=>q.id==="observatory-run"&&!q.complete)){ranchGame.dialogue="You've already got that job.";renderRanchPanel("bar");return;}ranchGame.quests.push({id:"observatory-run",title:"A Message from Lemmy",complete:false,visited:false});ranchGame.dialogue="Visit the North Pole Observatory, then come back.";renderRanchPanel("quests");setStatus("NEW QUEST // A MESSAGE FROM LEMMY");}
  function updateRanchQuestProgress(){
    if(!onFoot||!playerAvatar||!northObservatoryRef||!bartenderNpcRef)return;
    const q=ranchGame.quests.find(x=>x.id==="observatory-run"&&!x.complete);if(!q)return;
    const pos=playerAvatar.position;
    if(!q.visited&&pos.distanceTo(northObservatoryRef.getWorldPosition(new THREE.Vector3()))<24){q.visited=true;ranchGame.dialogue="You reached the observatory. Bring the report back to me.";setStatus("QUEST UPDATE // RETURN TO LEMMY");}
    if(q.visited&&pos.distanceTo(bartenderNpcRef.getWorldPosition(new THREE.Vector3()))<30){q.complete=true;ranchGame.credits+=75;ranchGame.dialogue="You made it back! Here are your 75 credits.";setStatus("QUEST COMPLETE // +75 CREDITS");if(ranchPanel.style.display!=="none")renderRanchPanel("quests");}
  }
  const moonRxShop=[{name:"Personal Jetpack",price:85},{name:"Herbal Speed Tonic",price:20},{name:"Location Beacon",price:30},{name:"Pocket Star Map",price:25}];
  const sanchosShop=[{name:"Frontier Sidearm",price:60},{name:"Pulse Carbine",price:110},{name:"Shock Baton",price:35}];
  function openWhizzDancePanel(){if(!onFoot)return;whizzDancePanel.replaceChildren();const h=document.createElement("h2");h.textContent="WHIZZ'S DANCE HOUSE";h.style.color="#ffd92f";whizzDancePanel.appendChild(h);const p=document.createElement("p");p.textContent="The floor is open! The DJ is spinning interstellar favorites. Watch out for the space chickens and watermelons.";whizzDancePanel.appendChild(p);const b=document.createElement("button");b.textContent="BACK TO THE DANCE FLOOR";Object.assign(b.style,{padding:"11px 14px",marginTop:"8px",background:"#6d477d",color:"#fff0c0",border:"1px solid #ffd92f",borderRadius:"5px",font:"bold 12px monospace"});b.onclick=()=>whizzDancePanel.style.display="none";whizzDancePanel.appendChild(b);whizzDancePanel.style.display="block";}
  function openShopPanel(kind){
    if(!onFoot)return;
    const isRx=kind==="rx",items=isRx?moonRxShop:sanchosShop,title=isRx?"MOON MAN'S RX":"SANCHO'S ARMORY";
    shopPanel.replaceChildren();
    const h=document.createElement("h2");h.textContent=title;h.style.color="#ffd92f";shopPanel.appendChild(h);
    const credits=document.createElement("p");credits.textContent="CREDITS: "+ranchGame.credits;shopPanel.appendChild(credits);
    const intro=document.createElement("p");intro.textContent=isRx?"Jetpacks, field remedies and exploration gear.":"Frontier protection and practical hardware.";shopPanel.appendChild(intro);
    for(const item of items){shopPanel.appendChild(ranchBtn("BUY "+item.name+" — "+item.price+" CREDITS",()=>{
      if(ranchGame.credits<item.price){setStatus("NOT ENOUGH CREDITS",true);return;}
      ranchGame.credits-=item.price;addRanchItem(item.name);setStatus("PURCHASE COMPLETE // "+item.name+" ADDED TO INVENTORY");openShopPanel(kind);
    }));}
    shopPanel.appendChild(ranchBtn("VIEW INVENTORY",()=>{
      shopPanel.replaceChildren();const ih=document.createElement("h2");ih.textContent="YOUR PACK";shopPanel.appendChild(ih);
      const c=document.createElement("p");c.textContent="CREDITS: "+ranchGame.credits;shopPanel.appendChild(c);
      for(const item of ranchGame.inventory){const p=document.createElement("p");p.textContent=item.name+" × "+item.quantity;shopPanel.appendChild(p);}
      shopPanel.appendChild(ranchBtn("BACK TO SHOP",()=>openShopPanel(kind)));shopPanel.appendChild(ranchBtn("CLOSE",()=>shopPanel.style.display="none"));
    }));
    shopPanel.appendChild(ranchBtn("CLOSE",()=>shopPanel.style.display="none"));shopPanel.style.display="block";
  }
  function inviteRanchDancer(d){if(!havenBuggy||ranchPassengerDancer)return;const id="ranch-dancer-"+d.group.userData.npcName.toLowerCase();if(!addVehicleOccupant({id,type:"npc",label:d.group.userData.npcName,slot:"passenger"})){ranchGame.dialogue="The passenger seat is occupied.";renderRanchPanel("bar");return;}d.group.visible=false;ranchPassengerDancer=d;ranchGame.dialogue=d.group.userData.npcName+" joins you for a ride.";renderRanchPanel("bar");}
  function returnRanchDancer(){if(!ranchPassengerDancer)return;removeVehicleOccupant("ranch-dancer-"+ranchPassengerDancer.group.userData.npcName.toLowerCase());ranchPassengerDancer.group.visible=true;ranchPassengerDancer=null;renderRanchPanel("bar");}


  // ============================================================
