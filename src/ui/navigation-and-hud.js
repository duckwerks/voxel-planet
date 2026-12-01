  // ============================================================
  // HAVEN APPROACH NAVIGATION
  // The marker is attached to Haven, so it follows the planet's
  // slow rotation. The guidance line is updated in world space.
  // ============================================================

  function createNavigationSystem() {
    const latitude = 0.12;
    const longitude = 0.08 - 100 / (CONFIG.planetRadius * Math.cos(latitude));
    const normal = new THREE.Vector3(
      Math.cos(latitude) * Math.cos(longitude),
      Math.sin(latitude),
      Math.cos(latitude) * Math.sin(longitude)
    ).normalize();

    const ground = terrainProfile(
      normal.x, normal.y, normal.z
    ).elevation;

    landingMarker = new THREE.Group();
    landingMarker.position.copy(normal).multiplyScalar(
      CONFIG.planetRadius + ground + 0.9
    );
    landingMarker.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      normal
    );

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(12, 0.42, 6, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffc77d,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      })
    );
    ring.rotation.x = Math.PI / 2;
    landingMarker.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(7.2, 0.18, 5, 40),
      new THREE.MeshBasicMaterial({
        color: 0x8fd9e7,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      })
    );
    innerRing.rotation.x = Math.PI / 2;
    landingMarker.add(innerRing);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 26, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffc77d,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      })
    );
    beacon.position.y = 14;
    landingMarker.add(beacon);

    const beaconTip = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe0a6 })
    );
    beaconTip.position.y = 28;
    landingMarker.add(beaconTip);

    planetWorld.add(landingMarker);
    havenLandingMarker = landingMarker;

    landingTarget = new THREE.Vector3();
    landingNormal = normal.clone();
    landingQuaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), normal
    );
    landingDestination = new THREE.Vector3();

    approachLinePositions = new Float32Array(6);
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(approachLinePositions, 3)
    );
    approachLine = new THREE.Line(
      lineGeometry,
      new THREE.LineBasicMaterial({
        color: 0x8fcbd7,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      })
    );
    approachLine.frustumCulled = false;
    scene.add(approachLine);

    navLabel = document.createElement("div");
    navLabel.textContent = "▼ HAVEN LANDING SITE";
    Object.assign(navLabel.style, {
      position: "absolute",
      zIndex: "18",
      display: "none",
      padding: "5px 8px",
      color: "#ffe0a6",
      background: "rgba(5,12,22,.72)",
      border: "1px solid rgba(255,199,125,.55)",
      borderRadius: "3px",
      font: "bold 10px monospace",
      letterSpacing: "1px",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      textShadow: "0 1px 4px #000",
      transform: "translate(-50%,-50%)"
    });
    root.appendChild(navLabel);
  }

  function updateNavigation() {
    if (onFoot) {
      if (approachLine) approachLine.visible = false;
      if (navLabel) navLabel.style.display = "none";
      return;
    }
    if (!landingMarker || !landingTarget || !ship || !camera) return;

    if(landingState==="idle"&&havenLandingMarker&&moonLandingMarker&&moonWorld){
      const beaconCandidates=[["haven",havenLandingMarker],["moon",moonLandingMarker],["solar",solarCommonsLandingMarker],["port",havenPortLandingMarker],["last",lastStopLandingMarker]];
      let bestBody="haven",bestMarker=havenLandingMarker,bestDistance=Infinity;
      const beaconPoint=new THREE.Vector3();
      for(const [body,marker] of beaconCandidates){if(!marker)continue;const d=ship.position.distanceTo(marker.getWorldPosition(beaconPoint));if(d<bestDistance){bestDistance=d;bestBody=body;bestMarker=marker;}}
      landingMarker=bestMarker;activeLandingBody=bestBody;
    }
    landingMarker.getWorldPosition(landingTarget);

    approachLinePositions[0] = ship.position.x;
    approachLinePositions[1] = ship.position.y;
    approachLinePositions[2] = ship.position.z;
    approachLinePositions[3] = landingTarget.x;
    approachLinePositions[4] = landingTarget.y;
    approachLinePositions[5] = landingTarget.z;

    const positionAttribute = approachLine.geometry.attributes.position;
    positionAttribute.needsUpdate = true;
    approachLine.geometry.computeBoundingSphere();

    const projected = landingTarget.clone().project(camera);
    const inFront = projected.z > -1 && projected.z < 1;
    if (inFront && cameraMode === "first") {
      const margin = 34;
      const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
      navLabel.style.display = "block";
      navLabel.style.left = Math.max(margin, Math.min(window.innerWidth - margin, x)) + "px";
      navLabel.style.top = Math.max(margin, Math.min(window.innerHeight - margin, y - 24)) + "px";
      navLabel.textContent = activeLandingBody==="port"?"▼ L'ASTROLABE OFFSHORE SPACEPORT":activeLandingBody==="moon"?"▼ LUNA LANDING SITE":activeLandingBody==="solar"?"▼ SOLAR COMMONS DOCK":activeLandingBody==="last"?"▼ THE LAST STOP SPACE DOCK":"▼ HAVEN LANDING SITE";
    } else {
      navLabel.style.display = "none";
    }

    const targetDistance = ship.position.distanceTo(landingTarget);
    if (landingButton) {
      const ready = targetDistance <= 220 && landingState === "idle";
      landingButton.disabled = !(ready || landingState === "approach");
      landingButton.style.opacity = landingButton.disabled ? "0.48" : "1";
      if (landingState === "approach") {
        landingButton.textContent = "ABORT LANDING";
      } else if (landingState === "landed") {
        landingButton.textContent = "LANDED ON "+landingBodyName(activeLandingBody);
      } else {
        landingButton.textContent = ready ? (activeLandingBody==="port"?"LAND AT L'ASTROLABE":activeLandingBody==="moon"?"LAND ON LUNA":activeLandingBody==="solar"?"DOCK AT SOLAR COMMONS":activeLandingBody==="last"?"DOCK AT THE LAST STOP":"LAND ON HAVEN") : "LANDING ASSIST";
      }
    }
    const targetText = document.getElementById("kr-target");
    const phaseText = document.getElementById("kr-phase");
    const altitude=activeLandingBody==="last"?ship.position.distanceTo(landingTarget):activeLandingBody==="solar"&&solarHabitatStation?ship.position.distanceTo(solarHabitatStation.getWorldPosition(new THREE.Vector3())):activeLandingBody==="port"&&havenPortLandingMarker?ship.position.distanceTo(landingTarget):activeLandingBody==="moon"&&moonWorld?ship.position.distanceTo(moonWorld.getWorldPosition(new THREE.Vector3()))-CONFIG.moonRadius:ship.position.distanceTo(planetCenter)-CONFIG.planetRadius;

    if (targetText) {
      targetText.textContent = "LANDING SITE: " + targetDistance.toFixed(0) + " UNITS";
    }

    let phase = "DEEP SPACE";
    if (altitude < 250) phase = activeLandingBody==="moon"?"LUNA ORBIT":activeLandingBody==="solar"?"SOLAR COMMONS APPROACH":activeLandingBody==="last"?"LAST STOP APPROACH":"HAVEN ORBIT";
    if (targetDistance < 180) phase = "APPROACH CORRIDOR";
    if (targetDistance < 55) phase = "LANDING RANGE";
    if (landingState === "approach") phase = (activeLandingBody==="solar"||activeLandingBody==="last")?"AUTOMATED DOCKING":"AUTOMATED DESCENT";
    if (landingState === "landed") phase = "LANDED // "+(activeLandingBody==="solar"?"SOLAR COMMONS DOCK":activeLandingBody==="last"?"LAST STOP DOCK":"PAD SECURE");
    if (onFoot) phase = "ON FOOT // "+(activeSurfaceBody==="moon"?"LUNA":"HAVEN");

    if (phaseText) {
      phaseText.textContent = "FLIGHT PHASE: " + phase;
    }

    if (approachLine.material) {
      approachLine.material.opacity = targetDistance < 220 ? 0.72 : 0.22;
    }
  }

  // ============================================================
  // HUD UPDATES
  // ============================================================

  function updateNavigationReadout() {
    if (!THREE || !planetWorld || !ship || !navReadout) return;

    const shipWorld = ship.getWorldPosition(new THREE.Vector3());
    const shipLocal = planetWorld.worldToLocal(shipWorld.clone());
    const shipRadius = shipLocal.length();
    const shipLat = Math.asin(THREE.MathUtils.clamp(shipLocal.y / Math.max(1, shipRadius), -1, 1)) * 180 / Math.PI;
    const shipLon = Math.atan2(shipLocal.z, shipLocal.x) * 180 / Math.PI;

    let observerWorld = shipWorld.clone();
    let headingWorld = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion())).normalize();
    let observerLabel = "SHIP";
    if (onFoot && playerAvatar) {
      observerWorld = buggyMode && havenBuggy
        ? havenBuggy.getWorldPosition(new THREE.Vector3())
        : playerAvatar.getWorldPosition(new THREE.Vector3());
      if (buggyMode && havenBuggy) {
        headingWorld.set(0, 0, -1).applyQuaternion(havenBuggy.getWorldQuaternion(new THREE.Quaternion())).normalize();
        observerLabel = "ROVER";
      } else {
        headingWorld.copy(playerHeading || headingWorld);
        observerLabel = "YOU";
      }
    }

    const coordinateRoot=onFoot&&activeSurfaceBody==="moon"&&moonWorld?moonWorld:planetWorld;
    const local = coordinateRoot.worldToLocal(observerWorld.clone());
    const radius = local.length();
    const lat = Math.asin(THREE.MathUtils.clamp(local.y / Math.max(1, radius), -1, 1)) * 180 / Math.PI;
    const lon = Math.atan2(local.z, local.x) * 180 / Math.PI;
    const nearHaven = Math.abs(radius - (activeSurfaceBody==="moon"?CONFIG.moonRadius:CONFIG.planetRadius)) < 900;
    const polarLatitude = Math.abs(lat) >= 89.95;
    const coords = nearHaven
      ? "LAT " + (polarLatitude ? (lat >= 0 ? "90.0000° N" : "90.0000° S") : Math.abs(lat).toFixed(4) + "° " + (lat >= 0 ? "N" : "S")) + "  LON " + (polarLatitude ? "POLAR" : Math.abs(lon).toFixed(4) + "° " + (lon >= 0 ? "E" : "W"))
      : "SPACE X " + observerWorld.x.toFixed(0) + " Y " + observerWorld.y.toFixed(0) + " Z " + observerWorld.z.toFixed(0);

    const inversePlanetRotation = coordinateRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const localHeading = headingWorld.clone().applyQuaternion(inversePlanetRotation).normalize();
    const normal = local.clone().normalize();
    // Define north from Haven's fixed +Y axis projected onto the
    // observer's local horizon. This avoids longitude-wrap sign changes.
    const north = new THREE.Vector3(0, 1, 0)
      .addScaledVector(normal, -normal.y);
    if (north.lengthSq() < 1e-8) {
      // Geographic north is undefined at either pole; use Haven +Z as
      // a deterministic fallback so the compass does not jump randomly.
      north.set(0, 0, 1).addScaledVector(normal, -normal.z);
    }
    north.normalize();
    const east = normal.clone().cross(north).normalize();
    localHeading.addScaledVector(normal, -localHeading.dot(normal)).normalize();
    const bearing = (Math.atan2(localHeading.dot(east), localHeading.dot(north)) * 180 / Math.PI + 360) % 360;
    const headings = ["N","NE","E","SE","S","SW","W","NW"];
    const compass = headings[Math.round(bearing / 45) % 8];

    const coordsNode = document.getElementById("kr-nav-coords");
    const headingNode = document.getElementById("kr-nav-heading");
    const xyzNode = document.getElementById("kr-nav-xyz");
    const shipNode = document.getElementById("kr-nav-ship");
    if (coordsNode) coordsNode.textContent = (onFoot && activeSurfaceBody === "moon" ? "LUNA-" : "HAVEN-") + CONFIG.seed + "  " + observerLabel + "  " + coords;
    if (headingNode) headingNode.textContent = "HDG " + compass + " " + bearing.toFixed(0) + "°";
    if (xyzNode) {
      xyzNode.textContent = "WORLD XYZ  " +
        observerWorld.x.toFixed(1) + ", " +
        observerWorld.y.toFixed(1) + ", " +
        observerWorld.z.toFixed(1);
    }
    if (shipNode) {
      if (onFoot) {
        const distanceToShip = observerWorld.distanceTo(shipWorld);
        const shipDirectionLocal = shipWorld.clone()
          .sub(observerWorld)
          .applyQuaternion(inversePlanetRotation);
        shipDirectionLocal.addScaledVector(
          normal, -shipDirectionLocal.dot(normal)
        );
        const shipBearing = shipDirectionLocal.lengthSq() > 1e-8
          ? (Math.atan2(shipDirectionLocal.dot(east), shipDirectionLocal.dot(north)) * 180 / Math.PI + 360) % 360
          : 0;
        shipNode.textContent = "SHIP RANGE " + distanceToShip.toFixed(1) +
          "u  //  BRG " + shipBearing.toFixed(0) + "°  //  XYZ " +
          shipWorld.x.toFixed(1) + ", " + shipWorld.y.toFixed(1) + ", " +
          shipWorld.z.toFixed(1);
      } else {
        shipNode.textContent = "HAVEN " + ship.position.distanceTo(planetCenter).toFixed(0) + "u";
      }
    }
    if (compassRose && compassRose.style) {
      compassRose.style.transform = "rotate(" + (-bearing) + "deg)";
      for (const mark of compassRose.children) mark.style.transform = "rotate(" + bearing + "deg)";
    }
  }

  function updateHUD() {
    updateNavigationReadout();
    const distance = ship.position.distanceTo(planetCenter);

    const altitude =
      distance - CONFIG.planetRadius;

    const location =
      document.getElementById("kr-location");

    const speed =
      document.getElementById("kr-speed");

    const distanceText =
      document.getElementById("kr-distance");

    const moonText =
      document.getElementById("kr-moon");

    const status =
      document.getElementById("kr-status");

    if (!location) return;

    if (onFoot) {
      if (playerInSpaceFlight) {
        const jetSpeed = playerFlightVelocity ? playerFlightVelocity.length() : 0;
        location.textContent = "LOCATION: PERSONAL FLIGHT";
        speed.textContent = "JETPACK VELOCITY: " + jetSpeed.toFixed(1) + " M/S";
        distanceText.textContent = "HAVEN RANGE: " + playerAvatar.position.distanceTo(planetCenter).toFixed(0) + " UNITS";
        status.textContent = "JETPACK FLIGHT // " + (explorerEquipment.thrusting ? "BOOSTING" : "GRAVITY DESCENT");
        return;
      }
      location.textContent = "LOCATION: " + (activeSurfaceBody === "moon" ? "LUNA SURFACE" : "HAVEN SURFACE");
      speed.textContent = "MOVEMENT: " + ((keys.w || keys.s) ? "WALKING" : "STANDING");
      distanceText.textContent = "EXPLORATION: ON FOOT";
      if (moonText && moonOrbit) {
        moonText.textContent = "LUNA: " + moonOrbit.rotation.y.toFixed(2) + " ORBIT";
      }
      status.textContent = "SURFACE EXPLORATION // HAVEN";
      return;
    }

    const currentSpeed = Math.sqrt(
      velocity.x * velocity.x +
      velocity.y * velocity.y +
      velocity.z * velocity.z
    );

    speed.textContent =
      "VELOCITY: " + currentSpeed.toFixed(1);

    distanceText.textContent =
      "HAVEN: " + altitude.toFixed(0) + " UNITS";

    if (moonText && moonOrbit) {
      moonText.textContent =
        "LUNA: " + moonOrbit.rotation.y.toFixed(2) + " ORBIT";
    }

    if (altitude < 35) {
      location.textContent =
        activeLandingBody==="moon"?"LOCATION: LUNA APPROACH":activeLandingBody==="last"?"LOCATION: LAST STOP APPROACH":"LOCATION: HAVEN APPROACH";

      status.textContent =
        "DESTINATION IN RANGE";

    } else if (altitude < 250) {
      location.textContent =
        activeLandingBody==="moon"?"LOCATION: LUNA ORBIT":activeLandingBody==="last"?"LOCATION: LAST STOP ORBIT":"LOCATION: HAVEN ORBIT";

      status.textContent =
        "APPROACHING VIDEO WORLD";

    } else {
      location.textContent =
        "LOCATION: DEEP SPACE";

      status.textContent =
        "SYSTEM ONLINE";
    }
  }

