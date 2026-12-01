  // ============================================================
  // MOBILE CONTROLS — ANALOG MOVEMENT + CAMERA D-PAD
  // ============================================================

  let compassRose = null; // optional; D-pad UI does not use a rose
  const mobile = document.createElement("div");
  Object.assign(mobile.style, {
    position: "absolute", left: "18px", bottom: "22px", zIndex: "60",
    width: "148px", height: "148px",
    display: "grid",
    gridTemplateColumns: "repeat(3, 44px)",
    gridTemplateRows: "repeat(3, 44px)",
    gap: "6px",
    justifyContent: "center",
    alignContent: "center",
    touchAction: "none",
    userSelect: "none",
    pointerEvents: "auto"
  });
  const moveLabel = document.createElement("div");
  moveLabel.textContent = "MOVE";
  Object.assign(moveLabel.style, {
    position: "absolute", left: "0", right: "0", top: "-16px",
    textAlign: "center", color: "#e7f4e8", font: "bold 10px monospace",
    letterSpacing: "2px", pointerEvents: "none", textShadow: "0 1px 4px #000"
  });
  mobile.appendChild(moveLabel);

  // 8-way D-pad cells (center is idle)
  const dpadDirs = [
    { label: "↖", dx: -1, dy: -1, r: 1, c: 1 },
    { label: "▲", dx:  0, dy: -1, r: 1, c: 2 },
    { label: "↗", dx:  1, dy: -1, r: 1, c: 3 },
    { label: "◀", dx: -1, dy:  0, r: 2, c: 1 },
    { label: "●", dx:  0, dy:  0, r: 2, c: 2, center: true },
    { label: "▶", dx:  1, dy:  0, r: 2, c: 3 },
    { label: "↙", dx: -1, dy:  1, r: 3, c: 1 },
    { label: "▼", dx:  0, dy:  1, r: 3, c: 2 },
    { label: "↘", dx:  1, dy:  1, r: 3, c: 3 }
  ];
  const dpadButtons = [];
  let movePointerId = null;
  let activeDpad = null;

  function clearMoveKeys() {
    keys.w = keys.a = keys.s = keys.d = keys.arrowup = keys.arrowdown = false;
    touchFlightYaw = touchFlightPitch = 0;
  }

  function applyDpadVector(dx, dy) {
    clearMoveKeys();
    if (dx === 0 && dy === 0) return;
    if (onFoot && playerInSpaceFlight) {
      // Kinetic Field: D-pad steers pitch/yaw intent
      touchFlightYaw = -dx;
      touchFlightPitch = -dy;
    } else if (!onFoot && !buggyMode) {
      touchFlightYaw = dx < 0 ? 1 : (dx > 0 ? -1 : 0);
      touchFlightPitch = dy < 0 ? 1 : (dy > 0 ? -1 : 0);
    } else {
      // On foot / buggy-style walk: 8-way WASD
      if (dy < 0) keys.w = true;
      if (dy > 0) keys.s = true;
      if (dx < 0) keys.a = true;
      if (dx > 0) keys.d = true;
    }
  }

  function setDpadVisual(activeBtn) {
    for (const b of dpadButtons) {
      const on = b === activeBtn && !b._center;
      b.style.background = on
        ? "linear-gradient(180deg,rgba(120,190,196,.95),rgba(40,90,100,.96))"
        : (b._center
            ? "rgba(20,40,48,.55)"
            : "linear-gradient(180deg,rgba(58,105,112,.88),rgba(9,22,34,.92))");
      b.style.borderColor = on ? "#dff7f2" : "rgba(173,224,224,.75)";
      b.style.filter = on ? "brightness(1.15)" : "none";
    }
  }

  function releaseMoveStick() {
    movePointerId = null;
    activeDpad = null;
    clearMoveKeys();
    setDpadVisual(null);
  }

  // Keep name updateMoveStick for any external blur handlers
  function updateMoveStick(event) {
    if (movePointerId !== null && event.pointerId !== movePointerId) return;
    // Hit-test which cell is under the pointer
    const el = document.elementFromPoint(event.clientX, event.clientY);
    let btn = null;
    if (el) {
      for (const b of dpadButtons) {
        if (b === el || b.contains(el)) { btn = b; break; }
      }
    }
    if (!btn) return;
    activeDpad = btn;
    setDpadVisual(btn);
    applyDpadVector(btn._dx, btn._dy);
  }

  for (const item of dpadDirs) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = item.label;
    b._dx = item.dx;
    b._dy = item.dy;
    b._center = !!item.center;
    Object.assign(b.style, {
      gridRow: String(item.r),
      gridColumn: String(item.c),
      width: "44px",
      height: "44px",
      borderRadius: item.center ? "50%" : "10px",
      border: "1.5px solid rgba(173,224,224,.75)",
      background: item.center
        ? "rgba(20,40,48,.55)"
        : "linear-gradient(180deg,rgba(58,105,112,.88),rgba(9,22,34,.92))",
      color: item.center ? "#7a9aa0" : "#edf8f1",
      font: item.center ? "bold 12px monospace" : "bold 16px monospace",
      padding: "0",
      margin: "0",
      touchAction: "none",
      userSelect: "none",
      WebkitUserSelect: "none",
      WebkitTapHighlightColor: "transparent",
      boxShadow: "0 2px 8px rgba(0,0,0,.35)",
      pointerEvents: "auto"
    });
    function press(e) {
      e.preventDefault();
      e.stopPropagation();
      if (movePointerId !== null && e.pointerId !== movePointerId) return;
      movePointerId = e.pointerId;
      try { if (b.setPointerCapture) b.setPointerCapture(e.pointerId); } catch (_) {}
      activeDpad = b;
      setDpadVisual(b);
      applyDpadVector(b._dx, b._dy);
    }
    function release(e) {
      if (e && movePointerId !== null && e.pointerId !== movePointerId) return;
      releaseMoveStick();
    }
    b.addEventListener("pointerdown", press, { passive: false });
    b.addEventListener("pointerup", release, { passive: false });
    b.addEventListener("pointercancel", release, { passive: false });
    b.addEventListener("lostpointercapture", release);
    // Allow sliding across the pad
    b.addEventListener("pointerenter", (e) => {
      if (movePointerId === null) return;
      if (e.buttons === 0 && e.pressure === 0) return;
      activeDpad = b;
      setDpadVisual(b);
      applyDpadVector(b._dx, b._dy);
    });
    mobile.appendChild(b);
    dpadButtons.push(b);
  }

  // Whole-pad pointermove so sliding between cells works even if enter is flaky
  mobile.addEventListener("pointermove", (e) => {
    if (movePointerId !== e.pointerId) return;
    updateMoveStick(e);
  }, { passive: false });
  mobile.addEventListener("pointerup", (e) => {
    if (e.pointerId === movePointerId) releaseMoveStick();
  });
  mobile.addEventListener("pointercancel", releaseMoveStick);

  root.appendChild(mobile);

  lookPad=document.createElement("div");
  Object.assign(lookPad.style,{
    position:"absolute",right:"18px",bottom:"22px",zIndex:"60",
    width:"142px",height:"142px",display:"grid",
    gridTemplateColumns:"repeat(3,40px)",gridTemplateRows:"repeat(3,40px)",
    gap:"4px",justifyContent:"center",alignContent:"center",
    touchAction:"none",userSelect:"none",pointerEvents:"auto"
  });
  const lookButtons=[{label:"▲",x:0,y:-1,r:1,c:2},{label:"◀",x:-1,y:0,r:2,c:1},{label:"▼",x:0,y:1,r:3,c:2},{label:"▶",x:1,y:0,r:2,c:3}];
  const lookPadLabel=document.createElement("div");lookPadLabel.textContent="LOOK";Object.assign(lookPadLabel.style,{position:"absolute",top:"-16px",left:"0",right:"0",textAlign:"center",color:"#e7f4e8",font:"bold 10px monospace",letterSpacing:"2px",pointerEvents:"none",textShadow:"0 1px 4px #000"});lookPad.appendChild(lookPadLabel);
  for(const item of lookButtons){
    const b=document.createElement("button");b.type="button";b.textContent=item.label;
    Object.assign(b.style,{gridRow:item.r,gridColumn:item.c,width:"40px",height:"40px",color:"#d9edf1",background:"rgba(15,35,55,.84)",border:"1px solid #6c9aa7",borderRadius:"8px",font:"bold 18px monospace",touchAction:"none",padding:"0"});
    const press=e=>{e.preventDefault();if(b.setPointerCapture)b.setPointerCapture(e.pointerId);if(!onFoot&&!buggyMode){touchFlightThrust=item.y<0?1:(item.y>0?-1:0);touchFlightStrafe=item.x<0?-1:(item.x>0?1:0);}else if(playerInSpaceFlight){touchFlightThrust=item.y<0?1:(item.y>0?-1:0);touchFlightStrafe=item.x<0?-1:(item.x>0?1:0);}else{lookInputX=item.x;lookInputY=item.y;}};
    const release=e=>{if(e.cancelable)e.preventDefault();if(!onFoot&&!buggyMode){touchFlightThrust=touchFlightStrafe=0;}else if(playerInSpaceFlight){touchFlightThrust=touchFlightStrafe=0;}else if(lookInputX===item.x&&lookInputY===item.y){lookInputX=lookInputY=0;}};
    b.addEventListener("pointerdown",press);b.addEventListener("pointerup",release);b.addEventListener("pointercancel",release);b.addEventListener("lostpointercapture",release);
    lookPad.appendChild(b);
  }
  const recenterButton=document.createElement("button");recenterButton.type="button";recenterButton.textContent="◎";
  Object.assign(recenterButton.style,{gridRow:"2",gridColumn:"2",width:"40px",height:"40px",color:"#ffe4ad",background:"rgba(74,75,52,.94)",border:"1px solid #c5ae72",borderRadius:"50%",font:"bold 20px monospace",padding:"0",touchAction:"none"});
  recenterButton.addEventListener("click",recenterCamera);lookPad.appendChild(recenterButton);root.appendChild(lookPad);

  cameraButton=document.createElement("button");cameraButton.type="button";cameraButton.textContent="3P";cameraButton.title="Switch to first-person view";cameraButton.setAttribute("aria-label",cameraButton.title);
  Object.assign(cameraButton.style,{order:"1000",marginLeft:"auto",position:"relative",top:"auto",right:"auto",bottom:"auto",left:"auto",zIndex:"80",width:"36px",minWidth:"36px",height:"34px",padding:"0 5px",display:"none",alignItems:"center",justifyContent:"center",color:"#d8eee9",background:"rgba(20,35,39,.94)",border:"1px solid #75a69a",borderRadius:"5px",font:"bold 10px monospace",letterSpacing:"0",touchAction:"manipulation",pointerEvents:"auto",flex:"0 0 auto"});
  cameraButton.addEventListener("click",toggleCameraMode);placeTopAction(cameraButton);

  brakeButton=document.createElement("button");
  brakeButton.type="button";
  brakeButton.textContent="BRAKE";
  brakeButton.title="Cancel all ship movement and turning immediately";
  Object.assign(brakeButton.style,{position:"relative",top:"auto",right:"auto",bottom:"auto",left:"auto",zIndex:"80",minWidth:"0",padding:"8px 10px",display:"none",color:"#e8f3e8",background:"rgba(29,48,43,.96)",border:"1px solid #83b79b",borderRadius:"5px",font:"bold 10px monospace",letterSpacing:".8px",touchAction:"manipulation",pointerEvents:"auto",flex:"0 1 auto"});
  brakeButton.addEventListener("click",brakeShip);
  placeTopAction(brakeButton);

  parkButton=document.createElement("button");
  parkButton.type="button";
  parkButton.textContent="PARK";
  parkButton.title="Hold the spacecraft at its current position and heading";
  Object.assign(parkButton.style,{position:"relative",top:"auto",right:"auto",bottom:"auto",left:"auto",zIndex:"80",minWidth:"0",padding:"8px 10px",display:"none",color:"#f5e4bd",background:"rgba(49,43,29,.96)",border:"1px solid #c5a96c",borderRadius:"5px",font:"bold 10px monospace",letterSpacing:".8px",touchAction:"manipulation",pointerEvents:"auto",flex:"0 1 auto"});
  parkButton.setAttribute("aria-pressed","false");
  parkButton.addEventListener("click",toggleShipPark);
  placeTopAction(parkButton);
  function styleEquipmentButton(button,borderColor){Object.assign(button.style,{position:"relative",top:"auto",right:"auto",bottom:"auto",left:"auto",minWidth:"0",maxWidth:"100%",padding:"8px 10px",margin:"0",color:"#eaf6ee",background:"rgba(20,35,39,.94)",border:"1px solid "+borderColor,borderRadius:"5px",font:"bold 10px monospace",letterSpacing:".5px",lineHeight:"1.15",flex:"0 1 auto",touchAction:"manipulation",pointerEvents:"auto"});}
  // Jetpack is always available; BOOST itself initiates takeoff and flight.
  boostButton=document.createElement("button");boostButton.type="button";boostButton.textContent="🚀";boostButton.setAttribute("aria-label","Hold to fly");boostButton.title="Hold to fly";styleEquipmentButton(boostButton,"#67c9d4");
  Object.assign(boostButton.style,{position:"absolute",right:"18px",bottom:"176px",zIndex:"63",width:"48px",height:"48px",minWidth:"48px",maxWidth:"48px",boxSizing:"border-box",display:"none",justifyContent:"center",alignItems:"center",padding:"0",fontSize:"25px",fontWeight:"normal",letterSpacing:"0",lineHeight:"1",borderWidth:"1.5px",borderRadius:"50%",background:"linear-gradient(180deg,rgba(26,83,91,.98),rgba(8,35,48,.98))",boxShadow:"0 2px 10px rgba(0,0,0,.38),inset 0 1px rgba(255,255,255,.12)",touchAction:"none",userSelect:"none",WebkitUserSelect:"none"});
  let boostHeld=false,boostPointerId=null;
  const boostStart=e=>{
    if(!onFoot||buggyMode||boostHeld)return;
    if(e&&e.cancelable)e.preventDefault();
    boostHeld=true;boostPointerId=e&&e.pointerId!==undefined?e.pointerId:null;
    if(e&&e.pointerId!==undefined&&boostButton.setPointerCapture)boostButton.setPointerCapture(e.pointerId);
    keys.space=true;explorerEquipment.thrusting=true;
    boostButton.style.filter="brightness(1.5)";
    boostButton.style.background="linear-gradient(180deg,rgba(53,143,151,.99),rgba(12,66,82,.99))";
    boostButton.textContent="🚀";
  };
  const boostEnd=e=>{
    // Only an active BOOST press may cancel its own release event.
    if(!boostHeld)return;
    if(e&&e.pointerId!==undefined&&boostPointerId!==null&&e.pointerId!==boostPointerId)return;
    if(e&&e.cancelable)e.preventDefault();
    boostHeld=false;boostPointerId=null;keys.space=false;
    boostButton.style.filter="none";
    boostButton.style.background="linear-gradient(180deg,rgba(26,83,91,.98),rgba(8,35,48,.98))";
    boostButton.textContent="🚀";
  };
  // Pointer Events cover touch, pen and mouse without double-firing
  // separate touchstart/mousedown handlers on modern mobile browsers.
  boostButton.addEventListener("pointerdown",boostStart,{passive:false});
  document.addEventListener("pointerup",boostEnd,{passive:false});
  document.addEventListener("pointercancel",boostEnd,{passive:false});
  window.addEventListener("blur",boostEnd);
  boostButton.addEventListener("lostpointercapture",boostEnd);
  root.appendChild(boostButton);
  function styleMobileActionCircle(button, borderColor, bgA, bgB) {
    Object.assign(button.style, {
      position: "absolute",
      zIndex: "86",
      width: "58px",
      height: "58px",
      minWidth: "58px",
      maxWidth: "58px",
      boxSizing: "border-box",
      display: "none",
      justifyContent: "center",
      alignItems: "center",
      padding: "0",
      margin: "0",
      borderRadius: "50%",
      border: "2px solid " + borderColor,
      background: "linear-gradient(180deg," + bgA + "," + bgB + ")",
      color: "#fff8e8",
      font: "28px/1 sans-serif",
      letterSpacing: "0",
      boxShadow: "0 2px 12px rgba(0,0,0,.45), inset 0 1px rgba(255,255,255,.14)",
      touchAction: "none",
      userSelect: "none",
      WebkitUserSelect: "none",
      WebkitTapHighlightColor: "transparent",
      pointerEvents: "auto"
    });
  }

  fireButton = document.createElement("button");
  fireButton.type = "button";
  fireButton.textContent = "🔫";
  fireButton.setAttribute("aria-label", "Fire ray gun");
  fireButton.title = "Ray gun (fire / dig)";
  styleMobileActionCircle(fireButton, "#e58b63", "rgba(120,48,28,.98)", "rgba(48,16,10,.98)");
  function fireTouchStart(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (e && e.pointerId !== undefined && fireButton.setPointerCapture) {
      try { fireButton.setPointerCapture(e.pointerId); } catch (_) {}
    }
    fireButton.style.filter = "brightness(1.45)";
    if(onFoot) fireRayGun(); else fireMiningLaser();
  }
  function fireTouchEnd(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    fireButton.style.filter = "none";
  }
  fireButton.addEventListener("pointerdown", fireTouchStart, { passive: false });
  fireButton.addEventListener("pointerup", fireTouchEnd, { passive: false });
  fireButton.addEventListener("pointercancel", fireTouchEnd, { passive: false });
  fireButton.addEventListener("lostpointercapture", fireTouchEnd);
  root.appendChild(fireButton);

  digButton = document.createElement("button");
  digButton.type = "button";
  digButton.textContent = "⛏️";
  digButton.setAttribute("aria-label", "Mine / dig");
  digButton.title = "Mine rock (same as ray dig) · long-press sells ore";
  styleMobileActionCircle(digButton, "#d4b24a", "rgba(90,70,18,.98)", "rgba(36,28,8,.98)");
  let digHoldTimer = null;
  function digTouchStart(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (e && e.pointerId !== undefined && digButton.setPointerCapture) {
      try { digButton.setPointerCapture(e.pointerId); } catch (_) {}
    }
    digButton.style.filter = "brightness(1.45)";
    if(onFoot) fireRayGun(); else fireMiningLaser();
    if (digHoldTimer) clearTimeout(digHoldTimer);
    digHoldTimer = setTimeout(() => {
      digHoldTimer = null;
      sellMinedOre();
    }, 650);
  }
  function digTouchEnd(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    digButton.style.filter = "none";
    if (digHoldTimer) { clearTimeout(digHoldTimer); digHoldTimer = null; }
  }
  digButton.addEventListener("pointerdown", digTouchStart, { passive: false });
  digButton.addEventListener("pointerup", digTouchEnd, { passive: false });
  digButton.addEventListener("pointercancel", digTouchEnd, { passive: false });
  digButton.addEventListener("lostpointercapture", digTouchEnd);
  root.appendChild(digButton);

  function isLandscapeMobile() {
    const w = window.innerWidth || 0;
    const h = window.innerHeight || 0;
    const touch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    // Landscape if wider than tall, or short height typical of phones sideways
    return touch && (w > h || h < 520);
  }

  function applyMobileControlLayout() {
    const landscape = isLandscapeMobile();
    const thin = (window.innerHeight || 800) < 480;
    // Move stick — left side
    if (mobile) {
      mobile.style.left = landscape ? "12px" : "18px";
      mobile.style.bottom = landscape ? "12px" : "22px";
      const size = landscape ? (thin ? 120 : 136) : 148;
      mobile.style.width = size + "px";
      mobile.style.height = size + "px";
    }
    // Look pad — right side
    if (lookPad && !(onFoot && playerInSpaceFlight)) {
      lookPad.style.right = landscape ? "12px" : "18px";
      lookPad.style.bottom = landscape ? "12px" : "22px";
      if (landscape) {
        const ls = thin ? 112 : 128;
        lookPad.style.width = ls + "px";
        lookPad.style.height = ls + "px";
      }
    }
    // 🔫 and ⛏️ — bottom-center / above thumbs in landscape
    if (fireButton && digButton) {
      if (landscape) {
        // Sit above the right thumb area but left of look pad
        fireButton.style.right = thin ? "150px" : "170px";
        fireButton.style.bottom = "18px";
        digButton.style.right = thin ? "150px" : "170px";
        digButton.style.bottom = "84px";
        boostButton && (boostButton.style.right = thin ? "150px" : "170px");
        boostButton && (boostButton.style.bottom = "150px");
      } else {
        // Portrait: stacked left of look pad
        fireButton.style.right = "175px";
        fireButton.style.bottom = "22px";
        digButton.style.right = "175px";
        digButton.style.bottom = "90px";
        if (boostButton) {
          boostButton.style.right = "18px";
          boostButton.style.bottom = "175px";
        }
      }
    }
  }

  window.addEventListener("orientationchange", () => setTimeout(applyMobileControlLayout, 120));
  window.addEventListener("resize", () => applyMobileControlLayout());
  applyMobileControlLayout();

  equipmentReadout=document.createElement("div");Object.assign(equipmentReadout.style,{position:"absolute",left:"50%",bottom:"238px",transform:"translateX(-50%)",zIndex:"82",width:"min(520px,calc(100% - 24px))",boxSizing:"border-box",padding:"6px 9px",border:"1px solid rgba(104,205,215,.55)",borderRadius:"5px",background:"rgba(4,15,24,.82)",color:"#bcebf0",font:"9px/1.35 monospace",letterSpacing:".35px",whiteSpace:"normal",textAlign:"center",pointerEvents:"none",display:"none"});root.appendChild(equipmentReadout);
  aimReticle=document.createElement("div");aimReticle.textContent="＋";Object.assign(aimReticle.style,{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",zIndex:"84",color:"#b7f8e8",font:"bold 26px/1 monospace",textShadow:"0 0 5px #163e4b,0 0 12px #54d9cf",pointerEvents:"none",display:"none"});root.appendChild(aimReticle);

  // Spacecraft assistance is deliberately arcade-like: BRAKE cancels all
  // active translation/rotation input immediately; PARK additionally holds
  // the current world position and attitude until the player releases it.
  function clearShipControlInput() {
    for (const key of ["w","s","a","d","arrowup","arrowdown","arrowleft","arrowright"]) keys[key] = false;
    touchFlightYaw = touchFlightPitch = touchFlightThrust = touchFlightStrafe = 0;
    velocity.x = velocity.y = velocity.z = 0;
  }

  function brakeShip() {
    if (!ship || onFoot || buggyMode) return false;
    clearShipControlInput();
    if (shipParked) {
      parkedShipPosition = ship.position.clone();
      parkedShipQuaternion = ship.quaternion.clone();
    }
    setStatus(shipParked ? "PARK HOLD // CONTROLS BRAKED" : "BRAKES ENGAGED // SHIP STOPPED");
    return true;
  }

  function setShipParked(value) {
    if (!ship || buggyMode || (onFoot && value)) return false;
    shipParked = !!value;
    clearShipControlInput();
    if (shipParked) {
      parkedShipPosition = ship.position.clone();
      parkedShipQuaternion = ship.quaternion.clone();
      setStatus("PARK ENGAGED // POSITION AND HEADING HELD");
    } else {
      parkedShipPosition = null;
      parkedShipQuaternion = null;
      setStatus("PARK RELEASED // ARCADE FLIGHT CONTROLS");
    }
    if (parkButton) {
      parkButton.textContent = shipParked ? "UNPARK" : "PARK";
      parkButton.setAttribute("aria-pressed", shipParked ? "true" : "false");
    }
    return true;
  }

  function toggleShipPark() {
    setShipParked(!shipParked);
  }


