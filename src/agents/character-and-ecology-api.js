  // ------------------------------------------------------------
  // CHARACTERS: who is being played, by whom, and how
  // ------------------------------------------------------------
  const characterRoster = new Map();
  const characterClaims = new Map();
  const characterHeld = new Set();
  const CHARACTER_USERNAME_BINDINGS = {}; // e.g. { "moon man": "moonman", "benis": "benis" }
  let localCharacterId = "explorer";
  let nameTagSprite = null;
  function characterAIHeld(id) { return characterHeld.has(id); }

  function registerCharacter(spec) {
    if (!spec || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(String(spec.id || ""))) throw new Error("Character id must be lowercase letters, digits, - or _.");
    const record = {
      id: spec.id, name: String(spec.name || spec.id).slice(0, 40), role: String(spec.role || "").slice(0, 80),
      description: String(spec.description || "").slice(0, 240),
      usernames: Array.isArray(spec.usernames) ? spec.usernames.map(u => String(u).slice(0, 60)) : [],
      getBody: typeof spec.getBody === "function" ? spec.getBody : null,
      spawn: typeof spec.spawn === "function" ? spec.spawn : null
    };
    characterRoster.set(record.id, record);
    return record.id;
  }

  function resetToOnFootState() {
    if (buggyMode) { try { exitBuggy(); } catch (_) { buggyMode = false; } }
    maritimeDriving = false; maritimeOnBoat = false;
    if (playerAvatar.parent !== scene) scene.attach(playerAvatar);
    playerSeatedInShip = false;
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

  function characterSummary(id) {
    id = id || localCharacterId;
    const c = characterRoster.get(id), claim = characterClaims.get(id);
    const clientName = (typeof window !== "undefined" && window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : null;
    return {
      id, name: c ? (id === "explorer" ? (clientName || c.name) : c.name) : id, role: c ? c.role : "",
      controller: claim ? claim.controller : "human", claimedBy: claim ? claim.by : (id === "explorer" ? clientName : null),
      since: claim ? claim.since : null, aiSuspended: characterHeld.has(id)
    };
  }

  function releaseCharacter(id, silent) {
    id = String(id || localCharacterId);
    const claim = characterClaims.get(id), c = characterRoster.get(id);
    if (!claim) return { ok: false, error: "NOT_CLAIMED" };
    characterClaims.delete(id);
    characterHeld.delete(id);
    const body = c && c.getBody ? c.getBody() : null;
    if (body) body.visible = true;
    if (localCharacterId === id) { localCharacterId = "explorer"; setPlayerNameTag(null); }
    if (!silent) setStatus("CHARACTER RELEASED // " + (c ? c.name.toUpperCase() : id));
    return { ok: true };
  }

  function claimCharacter(id, opts) {
    opts = opts || {};
    id = String(id);
    const c = characterRoster.get(id);
    if (!c) return { ok: false, error: "UNKNOWN_CHARACTER", id };
    if (!THREE || !playerAvatar || !playerUp) return { ok: false, error: "NOT_READY" };
    const controller = ["human", "agent", "script"].includes(opts.controller) ? opts.controller : "human";
    const clientName = (window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : "local";
    const by = String(opts.by || clientName).slice(0, 60);
    const existing = characterClaims.get(id);
    if (existing && existing.by !== by && !opts.force) return { ok: false, error: "ALREADY_CLAIMED", claimedBy: existing.by };
    if (localCharacterId !== id && localCharacterId !== "explorer") releaseCharacter(localCharacterId, true);
    characterClaims.set(id, { by, controller, since: Date.now() });
    lastAgentInputAt = performance.now();
    localCharacterId = id;
    if (id !== "explorer") {
      characterHeld.add(id);
      const body = c.getBody ? c.getBody() : null;
      if (body) body.visible = false;
      try { if (c.spawn) c.spawn(); } catch (error) { console.warn("[Kepler Reach] Character spawn failed:", id, error); }
      setPlayerNameTag(c.name.toUpperCase() + (c.role ? " // " + c.role.toUpperCase() : ""));
      setStatus("NOW PLAYING " + c.name.toUpperCase() + " // " + controller.toUpperCase() + " (" + by + ")");
    }
    return { ok: true, character: characterSummary(id) };
  }

  // Controller handoff (roadmap 9.5): identity and state stay; only who drives changes.
  function handoffCharacter(controller, opts) {
    opts = opts || {};
    if (!["human", "agent", "script"].includes(controller)) return { ok: false, error: "UNKNOWN_CONTROLLER" };
    const id = localCharacterId, existing = characterClaims.get(id);
    const clientName = (window.CLIENT && window.CLIENT.name) ? String(window.CLIENT.name) : "local";
    const by = String(opts.by || (existing && existing.by) || clientName).slice(0, 60);
    characterClaims.set(id, { by, controller, since: Date.now() });
    lastAgentInputAt = performance.now();
    if (controller === "human") ControlService.clearIntent();
    setStatus("CONTROL // " + characterSummary(id).name.toUpperCase() + " -> " + controller.toUpperCase() + " (" + by + ")");
    return { ok: true, character: characterSummary(id), control: controlOwnerInfo() };
  }
  function controlOwnerInfo() {
    const locked = humanInputLocked();
    return { controller: localControllerType(), humanLocked: locked, graceMsLeft: locked ? Math.max(0, Math.round(HUMAN_LOCK_GRACE_MS - (performance.now() - lastAgentInputAt))) : 0 };
  }

  function bindUsername(username, id) {
    if (!characterRoster.has(String(id))) return false;
    CHARACTER_USERNAME_BINDINGS[String(username).trim().toLowerCase()] = String(id);
    return true;
  }
  function autoClaimCharacter(username) {
    const raw = username || (window.CLIENT && window.CLIENT.name) || "";
    const name = String(raw).trim().toLowerCase();
    if (!name) return null;
    let id = CHARACTER_USERNAME_BINDINGS[name];
    if (!id) for (const c of characterRoster.values()) if (c.usernames.some(u => u.toLowerCase() === name)) { id = c.id; break; }
    return id ? claimCharacter(id, { by: String(raw), controller: "human" }) : null;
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
      if (localCharacterId !== "benis") add("benis", "npc", "Benis (Sheriff)", dock.benis);
      add("mia", "npc", "Mia", dock.mia);
    }
    const npcs = solarHabitatStation && solarHabitatStation.userData.biosphere && solarHabitatStation.userData.biosphere.npcs;
    if (npcs) for (const npc of npcs) add("solar-" + String(npc.name).toLowerCase().replace(/[^a-z0-9]+/g, "-"), "npc", npc.name, npc.group, { hint: "talk_nearest within 8.5 m" });
    for (const spec of controllables.values()) {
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
      destinations: destinationsList(frame),
      events: statusLog.slice(-12),
      kineticField: kineticFieldInfo(),
      control: controlOwnerInfo(),
      inventory: ranchGame.inventory.map(x => ({ ...x })), credits: ranchGame.credits, quests: ranchGame.quests.map(x => ({ ...x })),
      ecologyResources: ecologyResourceInventorySnapshot(),
      equipment: { rayGun: { shots: explorerEquipment.shots, hits: explorerEquipment.hits }, jetpackThrusting: explorerEquipment.thrusting },
      world: { schema: WORLD_SCHEMA_VERSION, revision: worldRevision, entities: worldEntities.size,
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
      characters: Array.from(characterRoster.values()).map(c => ({ id: c.id, name: c.name, role: c.role, description: c.description, claim: characterClaims.has(c.id) ? characterSummary(c.id) : null })),
      controllables: Array.from(controllables.values()).map(c => ({ id: c.id, label: c.label, mode: c.mode, help: c.help, actions: c.actionNames })),
      command: {
        usage: "await KeplerReach.agent.command({ character?, action?, params?, intent?, hold?, wait?, stop?, by? })",
        notes: [
          "intent is applied for `hold` ms (default 800), then expires, so an idle agent never runs away.",
          "wait (ms, max 10000) pauses before the returned state snapshot; hold implies wait.",
          "character claims a roster character (human, agent or script controllers); the local avatar becomes that character.",
          "Every call returns { ok, state } where state is the same JSON as KeplerReach.state().",
          "state.destinations lists every curated landing site/dock with position, distance, bearing and how to reach it; state.events is the recent HUD message log; state.kineticField says whether you can launch here and why not; state.location.structure names the structure you are standing on.",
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
      "One-off: command({ action:'board_ship' }) / 'vehicle_toggle' / 'buy' {item} / 'talk_nearest' ...",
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

  // ============================================================
  // HABITAT ECOSYSTEM OBSERVATION // v0.6.40
  // Builds a live, spatially grounded food-web opportunity graph from
  // registered habitat residents. These are potential relationships,
  // not claims that feeding or pollination has already occurred.
  // ============================================================
  function habitatEcosystemObservation(id="habitat:solar-commons-geode", options={}) {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const habitat=WorldService.getEntity(habitatId);
    if(!habitat || habitat.kind!=="ecological-habitat") {
      return {schema:"kepler-ecosystem/1",habitatId,available:false,reason:"HABITAT_NOT_FOUND",residents:0,relationships:[]};
    }
    const limit=Math.max(1,Math.min(500,Math.floor(Number(options.limit)||200)));
    const radius=Math.max(1,Math.min(50,Number(options.radius)||12));
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500})
      .filter(item=>item.parentId===habitatId);
    const positioned=residents.filter(item=>item.transform&&item.transform.position&&item.transform.coordinateSpace!=="parent-local");
    const flora=positioned.filter(item=>item.metadata&&item.metadata.category==="flora");
    const fauna=positioned.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const staff=positioned.filter(item=>item.metadata&&item.metadata.category==="staff");
    const point=item=>new THREE.Vector3(...item.transform.position);
    const links=[];
    const relationshipRules={
      grazer:{type:"forage-opportunity",target:"flora",rangeM:radius,description:"Ground grazer near edible vegetation"},
      hopper:{type:"browse-opportunity",target:"flora",rangeM:Math.min(radius,9),description:"Hopper near understory vegetation"},
      glider:{type:"pollination-opportunity",target:"flora",rangeM:Math.min(radius,12),description:"Glider near flowering understory plants"}
    };
    for(const animal of fauna){
      const species=String(animal.metadata.species||"");
      const rule=relationshipRules[species];
      if(!rule)continue;
      const origin=point(animal);
      let nearest=null,nearestDistance=Infinity;
      for(const plant of flora){
        // Only every third fern is marked as flowering, matching the
        // deterministic bloom placement in the biodome's plant generator.
        if(species==="glider" && !(plant.metadata.species==="fern" && Math.round(Number(plant.metadata.phase||0)/0.71)%3===0))continue;
        const distance=origin.distanceTo(point(plant));
        if(distance<nearestDistance){nearestDistance=distance;nearest=plant;}
      }
      if(nearest && nearestDistance<=rule.rangeM){
        links.push({id:animal.id+"->"+nearest.id,type:rule.type,from:animal.id,to:nearest.id,fromSpecies:species,toSpecies:nearest.metadata.species,distanceM:Number(nearestDistance.toFixed(2)),rangeM:rule.rangeM,status:"potential",description:rule.description});
      }
    }
    const counts={flora:flora.length,fauna:fauna.length,staff:staff.length,total:residents.length,positioned:positioned.length,withoutPosition:residents.length-positioned.length};
    const bySpecies={};
    for(const resident of residents){const key=String(resident.metadata&&resident.metadata.species||resident.metadata&&resident.metadata.role||"unknown");bySpecies[key]=(bySpecies[key]||0)+1;}
    return {
      schema:"kepler-ecosystem/1",habitatId,available:true,observedAt:Date.now(),
      habitat:{name:habitat.name,type:habitat.metadata&&habitat.metadata.habitatType||null,environment:habitat.metadata&&habitat.metadata.environment||null},
      population:counts,bySpecies,
      foodWeb:{model:"proximity-based potential relationships",relationshipCount:links.length,relationships:links.slice(0,limit)},
      relationships:links.slice(0,limit),
      limits:{radiusM:radius,maxRelationships:limit,simulation:"observation only; no feeding, pollination, growth, reproduction, health, mortality or population changes are simulated"}
    };
  }

  // ============================================================
  // HABITAT ECOLOGY SIMULATION // v0.6.41
  // Explicit, bounded simulation steps. No hidden timer and no
  // autonomous population changes: callers choose elapsed game-hours.
  // ============================================================
  function applyEcologyVisualState(entityId, category, value, stressed=false) {
    const entity=worldEntities.get(String(entityId));
    const object=entity&&entity.object&&entity.object.isObject3D?entity.object:null;
    if(!object)return false;
    if(!object.userData.krEcologyVisualBaseScale)object.userData.krEcologyVisualBaseScale=object.scale.toArray();
    const base=object.userData.krEcologyVisualBaseScale;
    if(category==="flora") {
      const biomass=THREE.MathUtils.clamp(Number(value)||0,0,1);
      const fullness=0.72+biomass*0.28;
      object.scale.set(base[0]*fullness,base[1]*fullness,base[2]*fullness);
      object.userData.krEcologyVisualState={biomass,stressed:!!stressed,appearance:stressed?"wilted":"healthy"};
    } else if(category==="fauna") {
      const health=THREE.MathUtils.clamp(Number(value)||0,0,1);
      const vitality=0.94+health*0.06;
      object.scale.set(base[0],base[1]*vitality,base[2]);
      object.userData.krEcologyVisualState={health,stressed:!!stressed,appearance:stressed?"weary":"healthy"};
    }
    return true;
  }

  function habitatEnvironmentSnapshot(habitat) {
    const stored=habitat&&habitat.state&&habitat.state.environment||{};
    const value=(key,fallback,min,max)=>THREE.MathUtils.clamp(Number.isFinite(Number(stored[key]))?Number(stored[key]):fallback,min,max);
    return {
      temperatureC:value("temperatureC",21,0,40),
      light:value("light",0.82,0,1),
      waterReserve:value("waterReserve",0.9,0,1),
      airQuality:value("airQuality",0.98,0,1),
      updatedAt:stored.updatedAt||null
    };
  }
  function setHabitatEnvironment(id="habitat:solar-commons-geode",patch={}) {
    const habitatId=String(id||"habitat:solar-commons-geode"),habitat=WorldService.getEntity(habitatId);
    if(!habitat||habitat.kind!=="ecological-habitat")return {updated:false,reason:"HABITAT_NOT_FOUND"};
    if(!patch||typeof patch!=="object"||Array.isArray(patch))return {updated:false,reason:"INVALID_ENVIRONMENT_PATCH"};
    const current=habitatEnvironmentSnapshot(habitat),next={...current};
    const ranges={temperatureC:[0,40],light:[0,1],waterReserve:[0,1],airQuality:[0,1]};
    for(const [key,value] of Object.entries(patch)){
      if(!(key in ranges))return {updated:false,reason:"UNKNOWN_ENVIRONMENT_FIELD",field:key};
      const n=Number(value);
      if(!Number.isFinite(n)||n<ranges[key][0]||n>ranges[key][1])return {updated:false,reason:"ENVIRONMENT_VALUE_OUT_OF_RANGE",field:key,range:ranges[key]};
      next[key]=n;
    }
    next.updatedAt=Date.now();
    WorldService.setEntityState(habitatId,{environment:next});
    return {updated:true,habitatId,environment:next};
  }
  function simulateHabitatEcology(id="habitat:solar-commons-geode", options={}) {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const habitat=WorldService.getEntity(habitatId);
    if(!habitat || habitat.kind!=="ecological-habitat")return {schema:"kepler-ecosystem-simulation/2",habitatId,available:false,reason:"HABITAT_NOT_FOUND",events:[]};
    const requested=Number(options.elapsedHours);
    if(!Number.isFinite(requested) || requested<=0)return {schema:"kepler-ecosystem-simulation/2",habitatId,available:false,reason:"POSITIVE_ELAPSED_HOURS_REQUIRED",events:[]};
    const elapsedHours=Math.min(24,requested);
    const environment=habitatEnvironmentSnapshot(habitat);
    const temperatureSuitability=THREE.MathUtils.clamp(1-Math.abs(environment.temperatureC-21)/22,0.15,1);
    const waterSuitability=THREE.MathUtils.clamp(environment.waterReserve/0.55,0,1);
    const lightSuitability=THREE.MathUtils.clamp(environment.light/0.55,0,1);
    const airSuitability=THREE.MathUtils.clamp(environment.airQuality/0.55,0,1);
    const habitatQuality=Number((temperatureSuitability*0.25+waterSuitability*0.3+lightSuitability*0.2+airSuitability*0.25).toFixed(3));
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500})
      .filter(item=>item.parentId===habitatId && item.state && item.state.alive!==false);
    const flora=residents.filter(item=>item.metadata&&item.metadata.category==="flora");
    const fauna=residents.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const herbivores=fauna.filter(item=>["grazer","hopper"].includes(String(item.metadata.species||"")));
    const position=item=>item.transform&&item.transform.position&&item.transform.coordinateSpace!=="parent-local"?new THREE.Vector3(...item.transform.position):null;
    const plantRecords=flora.map(item=>({item,point:position(item),state:item.state||{}}));
    const events=[];
    let regenerated=0,consumed=0,fed=0,stressedPlants=0,stressedAnimals=0;
    // Recycled water replenishes slowly; the living canopy and understory consume reserve.
    const waterUse=elapsedHours*(0.00035*flora.length+0.00012*fauna.length);
    const recycledWater=elapsedHours*0.00018;
    environment.waterReserve=Number(THREE.MathUtils.clamp(environment.waterReserve-waterUse+recycledWater,0,1).toFixed(4));
    environment.updatedAt=Date.now();
    // Plant growth depends on managed temperature, illumination, water and air quality.
    for(const plant of plantRecords) {
      const old=Math.max(0,Math.min(1,Number.isFinite(Number(plant.state.biomass))?Number(plant.state.biomass):1));
      const baseRate=plant.item.metadata.species==="tree"?0.004:0.012;
      const suitability=temperatureSuitability*waterSuitability*lightSuitability*airSuitability;
      const growth=elapsedHours*baseRate*suitability;
      const stress=habitatQuality<0.48;
      const loss=stress?elapsedHours*0.003*(0.48-habitatQuality)/0.48:0;
      const biomass=Number(THREE.MathUtils.clamp(old+growth-loss,0,1).toFixed(4));
      if(biomass>old+0.0001)regenerated++;
      if(stress)stressedPlants++;
      plant.state={...plant.state,alive:true,biomass,lastEcologyStepAt:Date.now(),environmentalStress:stress};
      WorldService.setEntityState(plant.item.id,{biomass,lastEcologyStepAt:plant.state.lastEcologyStepAt,environmentalStress:stress});
      applyEcologyVisualState(plant.item.id,"flora",biomass,stress);
    }
    // Herbivores feed on compatible plants in reach; all fauna respond to water and habitat quality.
    for(const animal of fauna) {
      const species=String(animal.metadata.species||""),origin=position(animal),oldState=animal.state||{};
      let hunger=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.hunger))?Number(oldState.hunger):0.2,0,1);
      let energy=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.energy))?Number(oldState.energy):0.8,0,1);
      let hydration=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.hydration))?Number(oldState.hydration):0.9,0,1);
      let health=THREE.MathUtils.clamp(Number.isFinite(Number(oldState.health))?Number(oldState.health):1,0,1);
      hunger=Math.min(1,hunger+elapsedHours*(species==="grazer"?0.035:species==="hopper"?0.045:0.018));
      hydration=THREE.MathUtils.clamp(hydration-elapsedHours*0.025+elapsedHours*0.035*environment.waterReserve,0,1);
      let nearest=null,nearestDistance=Infinity;
      if(origin&&["grazer","hopper"].includes(species))for(const plant of plantRecords) {
        if(!plant.point||plant.state.biomass<0.08)continue;
        if(species==="hopper"&&plant.item.metadata.species!=="fern")continue;
        const distance=origin.distanceTo(plant.point),range=species==="grazer"?5.5:4.5;
        if(distance<=range&&distance<nearestDistance){nearest=plant;nearestDistance=distance;}
      }
      let ate=false;
      if(nearest&&hunger>=0.2) {
        const bite=Math.min(species==="grazer"?0.12:0.08,nearest.state.biomass);
        if(bite>0) {
          nearest.state.biomass=Number((nearest.state.biomass-bite).toFixed(4));
          WorldService.setEntityState(nearest.item.id,{biomass:nearest.state.biomass,lastEcologyStepAt:Date.now()});
          applyEcologyVisualState(nearest.item.id,"flora",nearest.state.biomass,false);
          hunger=Math.max(0,hunger-(species==="grazer"?0.42:0.34));energy=Math.min(1,energy+0.18);
          ate=true;fed++;consumed+=bite;
          events.push({type:"feeding",animalId:animal.id,plantId:nearest.item.id,foodAmount:bite,distanceM:Number(nearestDistance.toFixed(2))});
        }
      }
      if(!ate)energy=Math.max(0,energy-elapsedHours*0.008);
      const stress=habitatQuality<0.42||hydration<0.35;
      if(stress){health=Math.max(0,health-elapsedHours*0.0025*(1-habitatQuality+Math.max(0,0.35-hydration)));stressedAnimals++;}
      else health=Math.min(1,health+elapsedHours*0.0005);
      WorldService.setEntityState(animal.id,{hunger:Number(hunger.toFixed(4)),energy:Number(energy.toFixed(4)),hydration:Number(hydration.toFixed(4)),health:Number(health.toFixed(4)),environmentalStress:stress,lastEcologyStepAt:Date.now(),lastFeedingStep:ate});
      applyEcologyVisualState(animal.id,"fauna",health,stress);
    }
    WorldService.setEntityState(habitatId,{environment});
    return {
      schema:"kepler-ecosystem-simulation/2",habitatId,available:true,elapsedHours,
      environment:{...environment,temperatureSuitability:Number(temperatureSuitability.toFixed(3)),waterSuitability:Number(waterSuitability.toFixed(3)),lightSuitability:Number(lightSuitability.toFixed(3)),airSuitability:Number(airSuitability.toFixed(3)),habitatQuality},
      processed:{plants:flora.length,animals:fauna.length,herbivores:herbivores.length},
      changes:{plantsRegenerated:regenerated,animalsFed:fed,biomassConsumed:Number(consumed.toFixed(4)),plantsUnderStress:stressedPlants,animalsUnderStress:stressedAnimals,waterUsed:Number(waterUse.toFixed(4)),waterRecycled:Number(recycledWater.toFixed(4))},
      events,limits:{maximumStepHours:24,clock:"explicit caller-supplied game time",automaticTicking:false,reproduction:false,mortality:false,visualGrowth:false,environmentModel:"bounded habitat-condition proxies; not fluid, atmospheric or weather simulation",visualFeedback:"plant scale reflects biomass; fauna posture scale reflects health; updated on explicit simulation steps"}
    };
  }

    function habitatEcologyState(id="habitat:solar-commons-geode") {
    const habitatId=String(id||"habitat:solar-commons-geode");
    const residents=WorldService.listEntities({kind:"ecological-resident",tag:"habitat-resident",limit:500}).filter(item=>item.parentId===habitatId);
    const plants=residents.filter(item=>item.metadata&&item.metadata.category==="flora");
    const animals=residents.filter(item=>item.metadata&&item.metadata.category==="fauna");
    const avg=items=>items.length?Number((items.reduce((sum,item)=>sum+Number(item.state&&item.state.biomass||0),0)/items.length).toFixed(3)):null;
    return {schema:"kepler-ecosystem-state/2",habitatId,environment:(()=>{const h=WorldService.getEntity(habitatId);return h?habitatEnvironmentSnapshot(h):null;})(),plants:{count:plants.length,averageBiomass:avg(plants)},animals:animals.map(item=>({id:item.id,species:item.metadata&&item.metadata.species,hunger:Number(item.state&&item.state.hunger||0),energy:Number(item.state&&item.state.energy||1),hydration:Number(item.state&&item.state.hydration||0.9),health:Number(item.state&&item.state.health||1),environmentalStress:!!(item.state&&item.state.environmentalStress),visualState:(()=>{const e=worldEntities.get(item.id);return e&&e.object&&e.object.userData.krEcologyVisualState||null;})(),lastFeedingStep:!!(item.state&&item.state.lastFeedingStep)}))};
  }

