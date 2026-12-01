  // ------------------------------------------------------------
  // CHARACTERS: identity ledger plus player/NPC lifecycle coordination
  // ------------------------------------------------------------
  let nameTagSprite = null;
  function characterAIHeld(id) { return CharacterOwnershipService.isHeld(id); }
  function registerCharacter(spec) { return CharacterOwnershipService.register(spec); }

  function resetToOnFootState() {
    if (buggyMode) { try { exitBuggy(); } catch (_) { buggyMode = false; } }
    maritimeDriving = false; maritimeOnBoat = false;
    if (playerAvatar.parent !== scene) scene.attach(playerAvatar);
    playerSeatedInShip = false;
    VehicleOccupancyPublicationService.refresh();
    playerGrounded = true; playerVerticalSpeed = 0; playerAirHeight = 0;
    explorerEquipment.thrusting = false; playerInSpaceFlight = false;
    if (playerFlightVelocity) playerFlightVelocity.set(0, 0, 0);
    clearKeys();
  }
  function finishOnFootEntry() {
    recenterCamera(); orientAvatar();
    onFoot = true; avatarIsWalking = false; playerAvatar.visible = CameraService.mode === "third";
    if (ship) ship.visible = true;
    if (disembarkButton) disembarkButton.style.display = "none";
    if (boardShipButton) boardShipButton.style.display = "block";
    if (landingButton) landingButton.style.display = "none";
    if (navLabel) navLabel.style.display = "none";
    if (approachLine) approachLine.visible = false;
    createPracticeTargets();
  }
  function placePlayerInStationFrame(root, localPosition, faceWorld) {
    resetToOnFootState();
    stationInteriorMode = true; stationWalkRoot = root; activeSurfaceBody = "haven";
    root.updateWorldMatrix(true, false);
    playerAvatar.position.copy(root.localToWorld(localPosition.clone()));
    const q = root.getWorldQuaternion(new THREE.Quaternion());
    playerUp.set(0, 1, 0).applyQuaternion(q).normalize();
    let heading = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    if (faceWorld) heading = faceWorld.clone().sub(playerAvatar.position);
    heading.addScaledVector(playerUp, -heading.dot(playerUp));
    if (heading.lengthSq() < 1e-8) heading.set(0, 0, -1).applyQuaternion(q);
    playerHeading.copy(heading.normalize()); playerFlightForward.copy(playerHeading);
    finishOnFootEntry();
  }
  function placePlayerOnSurface(worldPosition, body, faceWorld) {
    resetToOnFootState();
    stationInteriorMode = false; stationWalkRoot = null; activeSurfaceBody = body === "moon" ? "moon" : "haven";
    const surface = sampleSurface(worldPosition);
    playerAvatar.position.copy(surface.position); playerUp.copy(surface.up);
    let heading = faceWorld ? faceWorld.clone().sub(surface.position) : playerHeading.clone();
    heading.addScaledVector(playerUp, -heading.dot(playerUp));
    if (heading.lengthSq() < 1e-8) heading.set(1, 0, 0).addScaledVector(playerUp, -playerUp.x);
    playerHeading.copy(heading.normalize()); playerFlightForward.copy(playerHeading);
    finishOnFootEntry();
  }

  function setPlayerNameTag(text) {
    if (!THREE || !playerAvatar) return;
    if (nameTagSprite) {
      playerAvatar.remove(nameTagSprite);
      if (nameTagSprite.material.map) nameTagSprite.material.map.dispose();
      nameTagSprite.material.dispose();
      nameTagSprite = null;
    }
    if (!text) return;
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 128;
    const g = canvas.getContext("2d");
    g.fillStyle = "rgba(8,18,26,.72)"; g.fillRect(0, 24, 512, 80);
    g.strokeStyle = "#9bd3c6"; g.lineWidth = 4; g.strokeRect(2, 26, 508, 76);
    g.fillStyle = "#f4ead0"; g.font = "bold 44px monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(text).slice(0, 22), 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.name = "KR_PLAYER_NAMETAG"; sprite.scale.set(3.2, 0.8, 1); sprite.position.set(0, 2.7, 0);
    sprite.userData.noCameraCollision = true;
    playerAvatar.add(sprite);
    nameTagSprite = sprite;
  }

  function publishActiveCharacterWorldIdentity() {
    const id = CharacterOwnershipService.activeId;
    const character = CharacterOwnershipService.get(id);
    if (!character || !playerAvatar) return null;
    const claim = CharacterOwnershipService.getClaim(id);
    const published = CharacterWorldPublicationService.publish({
      id, name: character.name, role: character.role,
      actor: playerAvatar,
      controller: claim ? claim.controller : "human",
      claimedBy: claim ? claim.by : null
    });
    return published && published.id === "character:" + id ? published : null;
  }

  function rollbackCharacterClaim(id, body) {
    CharacterOwnershipService.deleteClaim(id);
    CharacterOwnershipService.setHeld(id, false);
    if (body) body.visible = true;
    ControlService.clearIntent();
    CharacterOwnershipService.setActiveId("explorer");
    setPlayerNameTag(null);
    VehicleOccupancyPublicationService.refresh();
    CharacterWorldPublicationService.remove(id);
    try { publishActiveCharacterWorldIdentity(); } catch (_) { /* best-effort Explorer publication */ }
  }

  function characterSummary(id) {
    id = id || CharacterOwnershipService.activeId;
    const c = CharacterOwnershipService.get(id), claim = CharacterOwnershipService.getClaim(id);
    const clientName = (typeof window !== "undefined" && window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : null;
    return {
      id, name: c ? (id === "explorer" ? (clientName || c.name) : c.name) : id, role: c ? c.role : "",
      controller: claim ? claim.controller : "human", claimedBy: claim ? claim.by : (id === "explorer" ? clientName : null),
      since: claim ? claim.since : null, aiSuspended: CharacterOwnershipService.isHeld(id)
    };
  }

  function releaseCharacter(id, silent) {
    id = String(id || CharacterOwnershipService.activeId);
    const claim = CharacterOwnershipService.getClaim(id), c = CharacterOwnershipService.get(id);
    if (!claim) return { ok: false, error: "NOT_CLAIMED" };
    CharacterOwnershipService.deleteClaim(id);
    CharacterOwnershipService.setHeld(id, false);
    const body = c && c.getBody ? c.getBody() : null;
    if (body) body.visible = true;
    if (CharacterOwnershipService.activeId === id) {
      // Prevent the outgoing controller's command from continuing on Explorer.
      ControlService.clearIntent();
      CharacterOwnershipService.setActiveId("explorer");
      setPlayerNameTag(null);
    }
    // Claim and active-character changes affect the published vehicle operator.
    // Refresh after the identity transition so One World cannot retain the released claim.
    VehicleOccupancyPublicationService.refresh();

    // A release is not complete until the outgoing One World identity is gone.
    // A missing record is already clean; a thrown removal or surviving record
    // must be reported instead of silently claiming cleanup succeeded.
    let removalFailed = false;
    try {
      CharacterWorldPublicationService.remove(id);
      removalFailed = !!WorldService.getEntity("character:" + id);
    } catch (_) {
      removalFailed = true;
    }
    if (removalFailed) return { ok: false, error: "WORLD_REMOVAL_FAILED", id, released: true };

    // Explorer is the embodied fallback after an active character is released.
    // Validate the publication just as claim/handoff do; never report a clean
    // release while the active identity has no corresponding One World record.
    if (CharacterOwnershipService.activeId === "explorer") {
      let explorerPublication = null;
      try { explorerPublication = publishActiveCharacterWorldIdentity(); } catch (_) { /* surfaced below */ }
      if (!explorerPublication) {
        return { ok: false, error: "PUBLICATION_FAILED", id, released: true, activeCharacter: "explorer" };
      }
    }
    if (!silent) setStatus("CHARACTER RELEASED // " + (c ? c.name.toUpperCase() : id));
    return { ok: true };
  }

  function claimCharacter(id, opts) {
    opts = opts || {};
    id = String(id);
    const c = CharacterOwnershipService.get(id);
    if (!c) return { ok: false, error: "UNKNOWN_CHARACTER", id };
    if (!THREE || !playerAvatar || !playerUp) return { ok: false, error: "NOT_READY" };
    const controller = ["human", "agent", "script"].includes(opts.controller) ? opts.controller : "human";
    const clientName = (window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : "local";
    const by = String(opts.by || clientName).slice(0, 60);
    const existing = CharacterOwnershipService.getClaim(id);
    if (existing && existing.by !== by && !opts.force) return { ok: false, error: "ALREADY_CLAIMED", claimedBy: existing.by };
    if (CharacterOwnershipService.activeId !== id && CharacterOwnershipService.activeId !== "explorer") {
      const release = releaseCharacter(CharacterOwnershipService.activeId, true);
      // Do not layer a new character claim over a release whose world cleanup
      // or Explorer fallback publication failed. The release already happened,
      // so propagate its explicit partial-failure result to the caller.
      if (release && release.ok === false && release.released) return release;
    }
    if (CharacterOwnershipService.activeId !== id) CharacterWorldPublicationService.remove(CharacterOwnershipService.activeId);
    // A new claim starts with neutral agent/script input.
    ControlService.clearIntent();
    CharacterOwnershipService.setClaim(id, { by, controller, since: Date.now() });
    ControlService.noteControllerActivity();
    CharacterOwnershipService.setActiveId(id);
    VehicleOccupancyPublicationService.refresh();
    let characterBody = null;
    if (id !== "explorer") {
      CharacterOwnershipService.setHeld(id, true);
      characterBody = c.getBody ? c.getBody() : null;
      if (characterBody) characterBody.visible = false;
      try {
        if (c.spawn) c.spawn();
      } catch (error) {
        // A failed spawn must not leave a character claimed but unembodied.
        rollbackCharacterClaim(id, characterBody);
        console.warn("[Kepler Reach] Character spawn failed:", id, error);
        return { ok: false, error: "SPAWN_FAILED", id };
      }
      setPlayerNameTag(c.name.toUpperCase() + (c.role ? " // " + c.role.toUpperCase() : ""));
      setStatus("NOW PLAYING " + c.name.toUpperCase() + " // " + controller.toUpperCase() + " (" + by + ")");
    }
    let publication = null;
    try { publication = publishActiveCharacterWorldIdentity(); } catch (error) {
      console.warn("[Kepler Reach] Character publication failed:", id, error);
    }
    if (!publication) {
      rollbackCharacterClaim(id, characterBody);
      return { ok: false, error: "PUBLICATION_FAILED", id };
    }
    return { ok: true, character: characterSummary(id) };
  }

  // Controller handoff (roadmap 9.5): identity and state stay; only who drives changes.
  function handoffCharacter(controller, opts) {
    opts = opts || {};
    if (!["human", "agent", "script"].includes(controller)) return { ok: false, error: "UNKNOWN_CONTROLLER" };
    const id = CharacterOwnershipService.activeId, existing = CharacterOwnershipService.getClaim(id);
    const clientName = (window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : "local";
    const by = String(opts.by || (existing && existing.by) || clientName).slice(0, 60);
    // A handoff transfers authority, not the outgoing controller's last command.
    ControlService.clearIntent();
    CharacterOwnershipService.setClaim(id, { by, controller, since: Date.now() });
    VehicleOccupancyPublicationService.refresh();
    ControlService.noteControllerActivity();
    let publication = null;
    try { publication = publishActiveCharacterWorldIdentity(); } catch (error) {
      console.warn("[Kepler Reach] Character handoff publication failed:", id, error);
    }
    if (!publication) {
      if (existing) CharacterOwnershipService.setClaim(id, existing);
      else CharacterOwnershipService.deleteClaim(id);
      VehicleOccupancyPublicationService.refresh();
      try { publishActiveCharacterWorldIdentity(); } catch (_) { /* retain prior ownership state */ }
      return { ok: false, error: "PUBLICATION_FAILED", id };
    }
    setStatus("CONTROL // " + characterSummary(id).name.toUpperCase() + " -> " + controller.toUpperCase() + " (" + by + ")");
    return { ok: true, character: characterSummary(id), control: controlOwnerInfo() };
  }
  function controlOwnerInfo() {
    return ControlService.ownershipSnapshot(localControllerType());
  }

  function bindUsername(username, id) {
    return CharacterOwnershipService.bindUsername(username, id);
  }
  function autoClaimCharacter(username) {
    const raw = username || (window.CLIENT && window.CLIENT.name) || "";
    const name = String(raw).trim().toLowerCase();
    if (!name) return null;
    const id = CharacterOwnershipService.resolveUsername(name);
    if (id) return claimCharacter(id, { by: String(raw), controller: "human" });
    publishActiveCharacterWorldIdentity();
    return null;
  }

  const benisBody = () => (lastStopDinerRef && lastStopDinerRef.userData.dockScene && lastStopDinerRef.userData.dockScene.userData.benis) || null;
  registerCharacter({ id: "explorer", name: "Explorer", role: "Explorer", description: "The default traveller. Anyone can play this one." });
  registerCharacter({
    id: "benis", name: "Benis", role: "Sheriff",
    description: "Frog-like humanoid sheriff of The Last Stop. Patrols the jail until someone plays him.",
    getBody: benisBody,
    spawn() {
      const body = benisBody();
      if (!body || !lastStopDinerRef) return;
      const local = lastStopDinerRef.worldToLocal(body.getWorldPosition(new THREE.Vector3()));
      placePlayerInStationFrame(lastStopDinerRef, new THREE.Vector3(local.x, 5.9, local.z));
    }
  });
  registerCharacter({
    id: "moonman", name: "Moon Man", role: "Proprietor, Moon Man's Rx",
    description: "Runs the apothecary and exploration-gear shop on Haven.",
    getBody: () => null,
    spawn() { if (moonRxRef) placePlayerOnSurface(moonRxRef.localToWorld(new THREE.Vector3(0, 0, 9)), "haven", moonRxRef.getWorldPosition(new THREE.Vector3())); }
  });
  registerCharacter({
    id: "sancho", name: "Sancho", role: "Proprietor, Sancho's Armory",
    description: "Sells frontier sidearms and practical hardware on Haven.",
    getBody: () => null,
    spawn() { if (sanchosArmoryRef) placePlayerOnSurface(sanchosArmoryRef.localToWorld(new THREE.Vector3(0, 0, 9)), "haven", sanchosArmoryRef.getWorldPosition(new THREE.Vector3())); }
  });

  // ------------------------------------------------------------
  // STATE SNAPSHOT (JSON-safe, for scripts and LLM agents)
  // ------------------------------------------------------------
  function getControlFrame() {
    const mode = ControlService.mode;
    let obj = null;
    if (mode === "ship") obj = ship;
    else if (mode === "buggy") obj = havenBuggy;
    else if (mode === "boat") obj = maritimeBoat;
    else if (mode === "jetski") obj = maritimeJetski;
    const custom = activeControllable();
    if (custom && custom.getObject) { try { obj = custom.getObject() || obj; } catch (_) { /* ignore */ } }
    if (obj) {
      const q = obj.getWorldQuaternion(new THREE.Quaternion());
      return { pos: obj.getWorldPosition(new THREE.Vector3()), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize(), forward: new THREE.Vector3(0, 0, -1).applyQuaternion(q).normalize() };
    }
    if (!playerAvatar || !playerUp || !playerHeading) return null;
    const fwd = (playerInSpaceFlight && playerFlightForward ? playerFlightForward : playerHeading).clone();
    return { pos: playerAvatar.position.clone(), up: playerUp.clone(), forward: fwd.normalize() };
  }

  function nearbyEntities(frame, maxRange, limit) {
    const out = [];
    const right = frame.forward.clone().cross(frame.up);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const add = (id, kind, name, obj, extra) => {
      if (!obj) return;
      try {
        const p = obj.getWorldPosition(new THREE.Vector3()), v = p.clone().sub(frame.pos), d = v.length();
        if (d > maxRange || d < 0.01) return;
        const flat = v.clone().addScaledVector(frame.up, -v.dot(frame.up));
        out.push({ id, kind, name, distanceM: roundTo(d, 1), bearingDeg: roundTo(Math.atan2(flat.dot(right), flat.dot(frame.forward)) * 180 / Math.PI, 0), ...(extra || {}) });
      } catch (_) { /* ignore */ }
    };
    add("space-rv", "vehicle", "Space RV", ship, { hint: "board_ship within 36 m" });
    add("luna-rover", "vehicle", "Luna Utility Rover", havenBuggy, { hint: "vehicle_toggle within 13 m" });
    add("passenger-launch", "vehicle", "Passenger Launch", maritimeBoat);
    add("personal-watercraft", "vehicle", "Personal Watercraft", maritimeJetski);
    add("landing-pad", "landing-pad", "Landing beacon", landingMarker, { hint: "landing_assist within 220 m" });
    add("lemmy", "npc", "Lemmy", bartenderNpcRef, { hint: "Lemmy's Ranch: buy, accept_quest" });
    add("moonman-rx", "shop", "Moon Man's Rx", moonRxRef, { hint: "buy within 24 m" });
    add("sanchos-armory", "shop", "Sancho's Armory", sanchosArmoryRef, { hint: "buy within 24 m" });
    add("whizz-dance-house", "venue", "Whizz's Dance House", whizzDanceRef);
    add("wildlife-gates", "poi", "Wildlife habitat gates", habitatGate, { hint: "open_wildlife_gates within 28 m" });
    const dock = lastStopDinerRef && lastStopDinerRef.userData.dockScene && lastStopDinerRef.userData.dockScene.userData;
    if (dock) {
      if (CharacterOwnershipService.activeId !== "benis") add("benis", "npc", "Benis (Sheriff)", dock.benis);
      add("mia", "npc", "Mia", dock.mia);
    }
    const npcs = solarHabitatStation && solarHabitatStation.userData.biosphere && solarHabitatStation.userData.biosphere.npcs;
    if (npcs) for (const npc of npcs) add("solar-" + String(npc.name).toLowerCase().replace(/[^a-z0-9]+/g, "-"), "npc", npc.name, npc.group, { hint: "talk_nearest within 8.5 m" });
    for (const spec of ControllableRegistryService.list()) {
      if (!spec.getObject) continue;
      try { add(spec.id, "vehicle", spec.label, spec.getObject()); } catch (_) { /* ignore */ }
    }
    out.sort((a, b) => a.distanceM - b.distanceM);
    return out.slice(0, limit || 14);
  }

  // ---- v0.4.06 observation additions -------------------------------------------------------
  function bearingFor(frame, point) {
    const right = frame.forward.clone().cross(frame.up);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    right.normalize();
    const v = new THREE.Vector3(point.x, point.y, point.z).sub(frame.pos);
    const flat = v.clone().addScaledVector(frame.up, -v.dot(frame.up));
    return { distanceM: roundTo(v.length(), 1), bearingDeg: roundTo(Math.atan2(flat.dot(right), flat.dot(frame.forward)) * 180 / Math.PI, 0) };
  }
  function destinationsList(frame) {
    const out = [];
    const add = (id, name, kind, obj, extra) => {
      if (!obj) return;
      try {
        const p = obj.getWorldPosition(new THREE.Vector3());
        out.push({ id, name, kind, positionM: vecJson(p), ...bearingFor(frame, p), ...(extra || {}) });
      } catch (_) { /* ignore */ }
    };
    add("haven-landing-site", "Haven landing site", "planet-pad", havenLandingMarker, { beacon: true, ship: "landing_assist within 220 m", onFoot: "Kinetic Field descent onto the pad" });
    add("luna-landing-site", "Luna landing site", "moon-pad", moonLandingMarker, { beacon: true, ship: "landing_assist within 220 m", onFoot: "Kinetic Field descent; low gravity makes a slow drift down, so point the nose down and boost" });
    add("l-astrolabe", "L'Astrolabe offshore spaceport", "offshore-spaceport", havenPortLandingMarker, { beacon: true, ship: "landing_assist within 220 m", onFoot: "Kinetic Field descent onto the deck" });
    add("quai-de-haven", "Quai de Haven shore dock", "shore-dock", havenShoreDockRoot, { beacon: false, ship: "no landing beacon", onFoot: "walk, boat, or Kinetic Field descent onto the quay" });
    add("solar-commons-dock", "Solar Commons orbital dock", "station-dock", solarCommonsLandingMarker, { beacon: true, ship: "landing_assist within 220 m", onFoot: "Kinetic Field descent onto the apron" });
    add("last-stop-dock", "The Last Stop space dock", "station-dock", lastStopLandingMarker, { beacon: true, ship: "landing_assist within 220 m", onFoot: "Kinetic Field descent onto the apron (x >= 38 in the station frame to launch)" });
    out.sort((a, b) => a.distanceM - b.distanceM);
    return out;
  }
  function describeStructure(pos) {
    const roots = [["l-astrolabe", havenPortRoot], ["quai-de-haven", havenShoreDockRoot], ["solar-commons", solarHabitatStation], ["last-stop", lastStopDinerRef]];
    for (const [id, root] of roots) {
      if (!root) continue;
      const b = (root.userData && root.userData.walkBounds) || (id === "last-stop" ? { minX: -41, maxX: 154, minZ: -47, maxZ: 47, floorY: 5.9 } : null);
      if (!b) continue;
      const local = root.worldToLocal(pos.clone());
      if (local.x >= b.minX && local.x <= b.maxX && local.z >= b.minZ && local.z <= b.maxZ && Math.abs(local.y - b.floorY) < 4) return id;
    }
    return null;
  }
  function kineticFieldInfo() {
    const mode = ControlService.mode;
    if (mode === "jetpack") return { active: true, canLaunch: false, reason: "already flying" };
    if (mode !== "walk") return { active: false, canLaunch: false, reason: "Kinetic Field is available on foot only" };
    if (stationInteriorMode && stationWalkRoot) {
      const bounds = stationWalkRoot.userData && stationWalkRoot.userData.walkBounds;
      const explicit = !!(bounds && Number.isFinite(bounds.launchX) && bounds.launchX > -900);
      const launchX = explicit ? bounds.launchX : (stationWalkRoot === lastStopDinerRef ? 38 : null);
      if (launchX !== null) {
        const local = stationWalkRoot.worldToLocal(playerAvatar.position.clone());
        if (local.x < launchX) return { active: false, canLaunch: false, reason: "walk out to the space dock to launch", gate: { launchX, currentX: roundTo(local.x, 1) } };
      }
    }
    return { active: false, canLaunch: true };
  }

  function describeLocation() {
    let station = null;
    if (onFoot && stationInteriorMode && stationWalkRoot) {
      if (stationWalkRoot === lastStopDinerRef) station = "last-stop";
      else if (stationWalkRoot === solarHabitatStation) station = "solar-commons";
      else if (stationWalkRoot === havenPortRoot) station = "l-astrolabe";
      else if (stationWalkRoot === havenShoreDockRoot) station = "quai-de-haven";
      else if (stationWalkRoot === maritimeBoat) station = "passenger-launch";
    }
    const pos = (getControlFrame() || {}).pos;
    let nearest = null, bodies = [];
    if (pos && planetWorld && moonWorld) {
      const h = getCelestialBodyState(planetWorld, CONFIG.planetRadius, terrainProfile, pos, BODY_PHYSICS.haven.gravity);
      const l = getCelestialBodyState(moonWorld, CONFIG.moonRadius, moonTerrainProfile, pos, BODY_PHYSICS.moon.gravity);
      nearest = h.altitude <= l.altitude ? { body: "haven", altitudeM: roundTo(h.altitude, 1) } : { body: "luna", altitudeM: roundTo(l.altitude, 1) };
      // upM points away from each body's centre: fly along -upM to descend toward it.
      bodies = [
        { body: "haven", altitudeM: roundTo(h.altitude, 1), radiusM: CONFIG.planetRadius, centerM: vecJson(planetWorld.getWorldPosition(new THREE.Vector3())), upM: vecJson(h.up) },
        { body: "luna", altitudeM: roundTo(l.altitude, 1), radiusM: CONFIG.moonRadius, centerM: vecJson(moonWorld.getWorldPosition(new THREE.Vector3())), upM: vecJson(l.up) }
      ];
    }
    const gravity = pos ? WorldService.queryGravityField(pos) : null;
    return {
      station, structure: (onFoot && playerAvatar) ? describeStructure(playerAvatar.position) : null,
      surfaceBody: station ? null : (onFoot ? (activeSurfaceBody === "moon" ? "luna" : "haven") : null),
      nearestBody: nearest, bodies, gravityMS2: gravity ? roundTo(gravity.magnitude, 2) : 0, gravityField: gravity ? gravity.id : null
    };
  }

  function getAgentState() {
    if (!THREE || !playerAvatar || !playerUp || destroyed) return { api: API_SCHEMA_VERSION, version: CONFIG.version, ready: false };
    const frame = getControlFrame();
    if (!frame) return { api: API_SCHEMA_VERSION, version: CONFIG.version, ready: false };
    const mode = ControlService.mode, custom = activeControllable();
    const speed = mode === "ship" ? Math.hypot(velocity.x, velocity.y, velocity.z)
      : mode === "buggy" ? Math.abs(buggySpeed)
      : mode === "jetpack" ? (playerFlightVelocity ? playerFlightVelocity.length() : 0)
      : (mode === "walk" && avatarIsWalking) ? WORLD_SCALE.walkSpeed : 0;
    const surface = (mode === "walk" && !stationInteriorMode) ? sampleSurface(playerAvatar.position) : null;
    const controlSnapshot = ControlService.snapshot();
    const state = {
      api: API_SCHEMA_VERSION, version: CONFIG.version, ready: true, timeS: roundTo(performance.now() / 1000, 2),
      character: characterSummary(),
      controller: { source: controlSnapshot.active ? controlSnapshot.by : "human", agentIntentActive: controlSnapshot.active, agentIntent: controlSnapshot.intent },
      mode: custom ? custom.mode : mode, modeHelp: custom ? custom.help : MODE_HELP[mode], view: CameraService.mode,
      location: describeLocation(),
      self: {
        positionM: vecJson(frame.pos), up: vecJson(frame.up), forward: vecJson(frame.forward), speedMS: roundTo(speed, 1),
        grounded: mode === "walk" ? !!playerGrounded : false, onFoot, inVehicle: mode !== "walk" && mode !== "jetpack",
        slopeDegrees: surface ? roundTo(surface.slopeDegrees, 1) : null
      },
      ship: ship ? {
        parked: shipParked, landingState, terrainContact: shipTerrainContact,
        positionM: vecJson(ship.position), occupied: !onFoot
      } : null,
      rover: havenBuggy ? { driving: buggyMode, occupants: Array.from(havenBuggy.userData.occupants ? havenBuggy.userData.occupants.values() : []).map(o => ({ id: o.id, type: o.type, label: o.label, slot: o.slot })) } : null,
      nearby: nearbyEntities(frame, 160, 14),
      vehicleInteractions: VehicleInteractionService.observe(frame),
      vehicleControlOwnership: VehicleControlOwnershipService.snapshot(),
      vehicleReconciliation: VehicleStateReconciliationService.reconcile(),
      destinations: destinationsList(frame),
      events: statusLog.slice(-12),
      kineticField: kineticFieldInfo(),
      control: controlOwnerInfo(),
      inventory: ranchGame.inventory.map(x => ({ ...x })), credits: ranchGame.credits, quests: ranchGame.quests.map(x => ({ ...x })),
      ecologyResources: ecologyResourceInventorySnapshot(),
      equipment: { rayGun: { shots: explorerEquipment.shots, hits: explorerEquipment.hits }, jetpackThrusting: explorerEquipment.thrusting },
      world: { ...WorldService.summary(),
        physical: WorldService.queryPhysicalInteractions({center:frame.pos,radius:18,limit:80}),
        simulation: WorldService.evaluateActorPhysics({position:frame.pos,up:frame.up,forward:frame.forward,includeSupport:mode==="walk"||mode==="buggy",lookAhead:8,limit:40}) },
      actions: ActionService.list(false).map(a => a.name),
      // Keep the compact executable-action list stable, but expose parameterized
      // actions separately so agents can discover required arguments even when
      // the current state cannot be evaluated without those arguments.
      parameterizedActions: ActionService.list(true).filter(a => Object.keys(a.params || {}).length > 0),
      custom: null
    };
    if (custom && custom.getState) { try { state.custom = custom.getState(); } catch (error) { state.custom = { error: String(error && error.message ? error.message : error) }; } }
    return state;
  }

  function describeAgentApi() {
    return {
      api: API_SCHEMA_VERSION, version: CONFIG.version,
      summary: "Kepler Reach is an arcade 3D exploration game. Read state(), choose an intent (continuous controls) and/or an action (one-off), repeat.",
      intent: { fields: INTENT_FIELDS, aliases: INTENT_ALIASES, ttlMs: "default 800 (watchdog stop); 0 = hold until input.clear()" },
      modes: MODE_HELP,
      actions: ActionService.list(true),
      characters: CharacterOwnershipService.list().map(c => ({ id: c.id, name: c.name, role: c.role, description: c.description, claim: CharacterOwnershipService.hasClaim(c.id) ? characterSummary(c.id) : null })),
      controllables: ControllableRegistryService.list().map(c => ({ id: c.id, label: c.label, mode: c.mode, help: c.help, actions: c.actionNames.slice() })),
      command: {
        usage: "await KeplerReach.agent.command({ character?, vehicleInteraction?:{vehicleId}, action?, params?, intent?, hold?, wait?, stop?, by? })",
        notes: [
          "intent is applied for `hold` ms (default 800), then expires, so an idle agent never runs away.",
          "wait (ms, max 10000) pauses before the returned state snapshot; hold implies wait.",
          "character claims a roster character (human, agent or script controllers); the local avatar becomes that character.",
          "Every call returns { ok, state } where state is the same JSON as KeplerReach.state().",
          "state.destinations lists every curated landing site/dock with position, distance, bearing and how to reach it; state.events is the recent HUD message log; state.kineticField says whether you can launch here and why not; state.location.structure names the structure you are standing on.",
          "state.vehicleInteractions lists currently available nearby vehicle actions; state.vehicleReconciliation reports read-only consistency between legacy occupancy and One World publication for each supported vehicle.",
          "Claiming a character as 'agent' or 'script' locks the local human's movement input; it is handed back automatically after 20 s without agent input, or immediately with KeplerReach.characters.reclaim()."
        ]
      }
    };
  }

  function agentGuide() {
    return [
      "World collision integration: world.colliders({center,radius,limit}) lists registered solid collider entities; world.supports({center,radius,limit}) lists registered walkable support entities.",
      "World spatial services: world.gravityFields({limit}) and world.boundaries({limit}) list registered gravity volumes and spherical travel boundaries; these share stable identity and lifecycle with all other World entities.",
      "Unified spatial queries: world.spatial.nearby({center,radius,kinds,tags,limit}), world.spatial.query(...) and world.spatial.nearest(...) return active entities by world-space distance from one shared registry.",
      "world.interactions.nearby({center:[x,y,z],radius:12}) discovers solids, supports, terrain, structures, gravityFields and boundaries in one response.",
      "world.simulation.evaluateActor({actor, radius:0.45, height:2, lookAhead:8}) evaluates an actor against shared gravity, support, forward solid obstacles and spherical boundaries.",
      "world.simulation.resolveActorStep({from:[x,y,z],to:[x,y,z],up:[x,y,z],radius:0.45,height:2}) returns a collision-resolved world position with wall sliding, boundary handling and optional support; set boundaries:false for actors whose owning environment manages bounds, and use exclude:[object] to ignore an actor's own collider hierarchy.",
      "world.simulation.captureSupportFrame(supportObject) captures a moving platform; carryActorWithSupport(actorObject,frame,{up,forward}) applies its world transform delta to an actor and returns the carried orientation vectors. Call refreshSupportFrame(frame) to reset the attachment after teleporting/repositioning an actor.",
      "Moving-support attachments work with nested Object3D hierarchies and are reusable by humans, LLM agents, scripts, creatures and vehicles.",
      "Ground fauna use the shared swept-capsule solver for obstacle-aware locomotion; KeplerReach.ecology.fauna() reports stable IDs and the last resolved movement result.",
      "world.registerPhysical(object,{kind:'structure',solid:true,walkable:true}) registers a physical object with shared classification tags. Terrain and structures can join the same spatial index without bespoke query systems.",
      "Collider/support lists expose the same registered entities consumed by existing collision and terrain-support algorithms; this release preserves those solvers.",
      "Humans, LLM agents and scripts share the character-control contract: input.set(), agent.command(), character claim/reclaim, and registerControllable() for additional actor controllers.",
      "World entities are available through KeplerReach.world: list(), get(id), query({center,radius,kind,tag,limit}) and snapshot({kind,tag,lifecycle,limit}).",
      "For registered non-instanced Three.js objects, world.setTransform(id,{position:[x,y,z],space:'world'}) or {quaternion:[x,y,z,w],space:'world'} writes a transform; scale is local-space.",
      "world.refresh() refreshes cached transform snapshots after legacy systems move scene objects. Instanced-mesh records remain read-only through this transform API.",
      "You are playing Kepler Reach through window.KeplerReach.agent.",
      "Loop: state = KeplerReach.state(); decide; await KeplerReach.agent.command({...}).",
      "Movement: command({ intent:{ forward:1, turn:-0.5 }, hold:1000 }) moves for one second then stops.",
      "One-off: command({ action:'board_ship' }) / 'vehicle_toggle' / 'buy' {item} / 'talk_nearest' ...; vehicleInteraction:{vehicleId:'haven-rover'} resolves an available interaction by stable vehicle ID.",
      "Look at state.nearby (distanceM, bearingDeg: 0 ahead, +90 right) to find things; state.actions lists what is possible right now.",
      "state.mode tells you which controls matter (walk, jetpack, ship, buggy, boat, jetski) and modeHelp explains them.",
      "To play a roster character: command({ character:'benis', by:'MyAgent' }). Release with KeplerReach.characters.release('benis').",
      "Call KeplerReach.agent.describe() for the full machine-readable schema."
    ].join("\n");
  }

  async function agentCommand(cmd) {
    cmd = cmd && typeof cmd === "object" ? cmd : {};
    const out = { ok: true };
    const by = cmd.by ? String(cmd.by).slice(0, 60) : undefined;
    if (cmd.character) {
      out.character = claimCharacter(cmd.character, { by, controller: ["agent", "script", "human"].includes(cmd.controller) ? cmd.controller : "agent", force: !!cmd.force });
      if (!out.character.ok) out.ok = false;
    }
    if (cmd.vehicleInteraction) {
      const request=cmd.vehicleInteraction;
      const vehicleId=typeof request==="string"?request:request.vehicleId;
      out.vehicleInteraction=VehicleInteractionService.execute(vehicleId,getControlFrame());
      if(!out.vehicleInteraction.ok)out.ok=false;
    }
    if (cmd.action) {
      out.action = ActionService.execute(cmd.action, cmd.params);
      if (!out.action.ok) out.ok = false;
    }
    let hold = Math.max(0, Math.min(60000, Number(cmd.hold) || 0));
    if (cmd.intent === null) ControlService.clearIntent();
    else if (cmd.intent !== undefined) ControlService.setIntent(cmd.intent, { by, ttlMs: hold > 0 ? hold : (cmd.ttlMs !== undefined ? cmd.ttlMs : 800), merge: !!cmd.merge });
    const wait = Math.max(0, Math.min(10000, hold > 0 ? hold : (Number(cmd.wait) || 0)));
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    if (cmd.stop) ControlService.clearIntent();
    out.state = getAgentState();
    return out;
  }
