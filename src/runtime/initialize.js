  // ============================================================
  // MAIN INITIALIZATION
  // ============================================================

  async function initialize() {
    try {
      THREE = await loadThree();

      if (destroyed) return;
      cameraRaycaster = new THREE.Raycaster();
      walkSurfaceRaycaster = new THREE.Raycaster();
      walkSurfaceNormalMatrix = new THREE.Matrix3();

      // Allocate Three.js objects after THREE is available.
      forward = new THREE.Vector3();
      playerFlightVelocity = new THREE.Vector3();
      cameraOffset = new THREE.Vector3();
      desiredCamera = new THREE.Vector3();
      lookTarget = new THREE.Vector3();
      planetCenter = new THREE.Vector3(...CONFIG.planetPosition);

      setStatus("CHECKING WEBGL SUPPORT");
      const probe = document.createElement("canvas");
      const webgl2 = probe.getContext("webgl2", { antialias: false, alpha: false });
      if (!webgl2) throw new Error("WEBGL 2 IS UNAVAILABLE OR DISABLED IN THIS BROWSER.");
      setStatus("INITIALIZING WEBGL RENDERER");

      // Scene

      scene = new THREE.Scene();

      scene.background = new THREE.Color(
        CONFIG.background
      );

      scene.fog = new THREE.FogExp2(
        CONFIG.background,
        0.000022
      );

      // Camera

      camera = new THREE.PerspectiveCamera(
        65,
        window.innerWidth / window.innerHeight,
        0.1,
        10000
      );

      // Renderer

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance"
      });

      renderer.setPixelRatio(
        Math.min(
          window.devicePixelRatio || 1,
          1.5
        )
      );

      renderer.setSize(
        window.innerWidth,
        window.innerHeight
      );

      renderer.outputColorSpace =
        THREE.SRGBColorSpace;

      renderer.toneMapping =
        THREE.ACESFilmicToneMapping;

      renderer.toneMappingExposure = 1.32;

      renderer.domElement.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:1";

      root.insertBefore(renderer.domElement,hud);
      renderer.domElement.style.touchAction="none";
      // Keep the compact explorer and camera controls inside their shared
      // horizontal action strip. Reparenting an individual flex child to root
      // breaks its layout and can leave it underneath other UI layers.
      // Move the complete strip above the renderer after canvas creation.
      if(actionButtons.parentNode===root)root.appendChild(actionButtons);
      actionButtons.style.zIndex="150";
      actionButtons.style.pointerEvents="auto";
      explorerSelectorButton.style.pointerEvents="auto";
      explorerSelectorButton.style.zIndex="151";
      explorerSelectorPanel.style.pointerEvents="auto";
      explorerSelectorPanel.style.zIndex="160";
      // Place touch controls after the canvas too, but below the action strip.
      for(const control of [mobile,lookPad]) if(control&&control.parentNode===root)root.appendChild(control);
      topActionBar.style.zIndex="80";
      mobile.style.zIndex="60";lookPad.style.zIndex="60";cameraButton.style.zIndex="151";
      hud.style.zIndex="70";statusPanel.style.zIndex="70";
      let lookPointerId=null,lastLookX=0,lastLookY=0,flightLookPointer=false;
      const lookDown=e=>{
        if(!onFoot||buggyMode||e.button>0)return;
        // In jetpack flight, drag the open right half of the screen to orbit
        // the chase camera. The left joystick remains dedicated to steering.
        if(playerInSpaceFlight&&e.clientX<window.innerWidth*0.48)return;
        lookPointerId=e.pointerId;
        flightLookPointer=!!playerInSpaceFlight;
        lastLookX=e.clientX;lastLookY=e.clientY;
        if(renderer.domElement.setPointerCapture)renderer.domElement.setPointerCapture(e.pointerId);
      };
      const lookMove=e=>{
        if(e.pointerId!==lookPointerId)return;
        const dx=e.clientX-lastLookX,dy=e.clientY-lastLookY;
        lastLookX=e.clientX;lastLookY=e.clientY;
        if(flightLookPointer){
          flightCameraYaw-=dx*0.006;
          if(flightCameraYaw>Math.PI*2)flightCameraYaw-=Math.PI*2;if(flightCameraYaw<-Math.PI*2)flightCameraYaw+=Math.PI*2;
          flightCameraPitch=THREE.MathUtils.clamp(flightCameraPitch-dy*0.0045,-1.35,1.35);
        }else{
          cameraYaw-=dx*0.006;
          cameraPitch=THREE.MathUtils.clamp(cameraPitch-dy*0.0045,-0.12,0.88);
        }
      };
      const lookEnd=e=>{if(e.pointerId===lookPointerId){lookPointerId=null;flightLookPointer=false;}};
      renderer.domElement.addEventListener("pointerdown",lookDown);
      renderer.domElement.addEventListener("pointermove",lookMove);
      renderer.domElement.addEventListener("pointerup",lookEnd);
      renderer.domElement.addEventListener("pointercancel",lookEnd);
      cleanup.push(()=>{renderer.domElement.removeEventListener("pointerdown",lookDown);renderer.domElement.removeEventListener("pointermove",lookMove);renderer.domElement.removeEventListener("pointerup",lookEnd);renderer.domElement.removeEventListener("pointercancel",lookEnd);});

      // Lighting

      scene.add(
        new THREE.AmbientLight(
          0xc2b8d8,
          0.62
        )
      );

      // Generate universe

      createStarfield();
      createSun();
      planetWorld = createPlanet();
      createHavenMaritimeInfrastructure(planetWorld);
      createHavenSurfaceWaterRendering(planetWorld);
      createNavigationSystem();
      createMoon();
      const stationGroup=createStation();
      const lastStopDiner=createLastStopDiner(stationGroup);
      lastStopDinerRef=lastStopDiner;
      createSolarHabitatStation();
      lastStopDiner.userData.dockScene=createLastStopDockScene(stationGroup,lastStopDiner);
      createAsteroidBelt();
      createHavenOrbitalSystem();
      registerSphericalBoundary({id:"solar-commons-geodome-shell",root:solarHabitatStation,center:new THREE.Vector3(104,5.9,104),radius:29.15,portal:p=>Math.abs(p.x-104)<3.75&&p.z>69&&p.z<81&&p.y<11.2});

      // Generate player ship

      ship = createShip();
      ship.userData.krSolidRoot=true;
      createOnFootAvatar();
      // Begin at Beef's bar inside The Last Stop. The RV is visible outside on
      // the orbital parking apron, through the new east-side exit.
      playerAvatar.position.copy(lastStopDiner.localToWorld(new THREE.Vector3(-5.2,5.9,-5.4)));
      stationWalkRoot=lastStopDiner;
      playerAvatar.visible=true;playerSeatedInShip=false;
      playerUp.set(0,1,0);playerHeading.set(0,0,-1);playerFlightForward.copy(playerHeading);
      playerGrounded=true;playerVerticalSpeed=0;playerAirHeight=0;onFoot=true;stationInteriorMode=true;landingState="idle";
      orientAvatar();
      ship.position.copy(stationGroup.localToWorld(new THREE.Vector3(82,7.3,0)));
      ship.rotation.y=Math.PI/2;
      lastStopLandingMarker=createStationLandingMarker(stationGroup,new THREE.Vector3(82,5.95,0),'KR_LAST_STOP_LANDING_MARKER');
      createModelWorkshop();
      registerCorePhysics();
      VehicleOccupancyPublicationService.refresh();
      rebuildSolidColliderCache();
      cameraMode="third";
      camera.position.copy(playerAvatar.position).add(new THREE.Vector3(0,7,12));
      camera.lookAt(playerAvatar.position.clone().add(new THREE.Vector3(0,1.4,-2)));
      setStatus("THE LAST STOP // BEEF'S BAR // ORBITAL TRUCK STOP");

      // Resize handling

      function resize() {
        if (!renderer || !camera) return;

        camera.aspect =
          window.innerWidth /
          window.innerHeight;

        camera.updateProjectionMatrix();

        renderer.setSize(
          window.innerWidth,
          window.innerHeight
        );
      }

      window.addEventListener(
        "resize",
        resize
      );

      cleanup.push(() => {
        window.removeEventListener(
          "resize",
          resize
        );
      });

      setStatus(
        "UNIVERSE GENERATED // FLIGHT SYSTEM ONLINE"
      );
      try { autoClaimCharacter(); } catch (error) { console.warn("[Kepler Reach] Character auto-claim failed:", error); }

      const statusElement =
        document.getElementById("kr-status");

      if (statusElement) {
        statusElement.textContent =
          "SYSTEM ONLINE";
      }

      // ========================================================
      // RENDER LOOP
      // ========================================================

      function animate(time) {
        if (destroyed) return;
        animationFrame = requestAnimationFrame(animate);
        try {
          const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
          lastTime = time;
          if (onFoot && !buggyMode) {
            navReadout.style.width = "auto";
            navReadout.style.maxWidth = "min(360px, calc(100% - 16px))";
            navReadout.style.padding = "5px 8px";
            if (navReadout.children[2]) navReadout.children[2].style.display = "none";
            if (navReadout.children[3]) navReadout.children[3].style.display = "none";
          } else {
            navReadout.style.width = "auto";
            navReadout.style.maxWidth = "min(520px, calc(100% - 16px))";
            navReadout.style.padding = "6px 9px";
            if (navReadout.children[2]) navReadout.children[2].style.display = "";
            if (navReadout.children[3]) navReadout.children[3].style.display = "";
          }
          solidFrame++;
          resetSolidCollisionStats();
          resetSupportSampleStats();
          advanceAstronomy(delta);
          applyAgentControls(time);
          if (buggyMode) updateBuggy(delta);
          else if (onFoot) updateOnFoot(delta);
          else if (shipParked) {
            // PARK is a true position/attitude hold, not a velocity damper.
            if (parkedShipPosition) ship.position.copy(parkedShipPosition);
            if (parkedShipQuaternion) ship.quaternion.copy(parkedShipQuaternion);
            velocity.x = velocity.y = velocity.z = 0;
            updateFlightCamera(delta);
          } else updateFlight(delta);
          updateEcologyHarvestInteraction();
          updateAmbientFauna(time);
          updateSaloonPerformers(time);
          updateLastStopPerformers(time);
          updateSolarCommonsLife(time);
          CharacterAnimationService.update(time);
          updateEquipment(delta,time);
          restoreAgentControls();
          runControllables(delta);
          updateNavigation();
          updateHUD();
          renderer.render(scene, camera);
        } catch (error) {
          // v0.4.06: one transient fault no longer ends the session; a burst of faults does.
          const faultNow = performance.now();
          while (frameFaults.length && faultNow - frameFaults[0] > 3000) frameFaults.shift();
          frameFaults.push(faultNow);
          const faultMessage = error && error.message ? error.message : String(error);
          console.error("[Kepler Reach] Frame fault:", error);
          if (frameFaults.length >= 5) {
            cancelAnimationFrame(animationFrame);
            setStatus("RENDER LOOP ERROR: " + faultMessage, true);
            console.error("[Kepler Reach] Render loop stopped after repeated faults.");
          } else {
            setStatus("FRAME FAULT // RECOVERING: " + faultMessage);
          }
        }
      }

      animationFrame =
        requestAnimationFrame(animate);

    } catch (error) {
      console.error(
        "[Kepler Reach] Initialization failed:",
        error
      );

      setStatus(
        "ENGINE ERROR: " + error.message,
        true
      );

      const statusElement =
        document.getElementById("kr-status");

      if (statusElement) {
        statusElement.textContent =
          "RENDERER INITIALIZATION FAILED";
      }
    }
  }

