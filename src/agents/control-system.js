  // ============================================================
  // CONTROL LAYER // v0.3.82
  //
  // ONE vocabulary of control for every kind of player:
  //   - humans      : keyboard / touch (existing handlers, unchanged)
  //   - scripts     : KeplerReach.input.set({...}) every frame or with a TTL
  //   - LLM agents  : KeplerReach.agent.command({...}) -> JSON state back
  //
  // Intent fields (all optional, -1..1 unless noted):
  //   forward  walk / throttle / ship thrust
  //   turn     +1 = right
  //   strafe   ship sideways, +1 = right
  //   pitch    +1 = nose up (jetpack and ship)
  //   boost    boolean: jetpack launch/thrust (kinetic field)
  //   lookX/lookY  camera orbit, same sign as the LOOK pad arrows
  //
  // Everything an intent cannot express (boarding, buying, talking...) is a
  // named ACTION. New vehicles/gadgets plug in with registerControllable().
  // ============================================================

  const API_SCHEMA_VERSION = "kepler-reach/5.4";
  const INTENT_FIELDS = Object.freeze({
    forward: { type: "number", range: [-1, 1], description: "Walk / drive / ship thrust. +1 forward, -1 back." },
    turn: { type: "number", range: [-1, 1], description: "Steer or turn. +1 right, -1 left." },
    strafe: { type: "number", range: [-1, 1], description: "Ship sideways translation. +1 right." },
    pitch: { type: "number", range: [-1, 1], description: "Nose up (+1) or down (-1) in jetpack flight and the ship." },
    boost: { type: "boolean", description: "Hold true to fire the jetpack (kinetic field) and fly along your nose." },
    lookX: { type: "number", range: [-1, 1], description: "Orbit the camera sideways (like the LOOK pad right arrow)." },
    lookY: { type: "number", range: [-1, 1], description: "Orbit the camera vertically (like the LOOK pad up arrow)." }
  });
  const INTENT_ALIASES = Object.freeze({ move: "forward", thrust: "forward", throttle: "forward", steer: "turn", yaw: "turn", jump: "boost" });
  const MODE_HELP = Object.freeze({
    walk: "On foot. forward walks, turn rotates, boost launches the jetpack, look orbits the camera.",
    jetpack: "Kinetic-field flight. boost thrusts along your nose at full speed; turn (+1 = right) yaws, pitch tilts the nose; forward/strafe give slow precision translation (and hover). Release everything to descend.",
    ship: "Spacecraft. forward thrusts along the nose, strafe slides sideways, turn yaws, pitch tilts.",
    buggy: "Luna utility rover. forward is throttle, turn steers.",
    boat: "Passenger launch at the helm. forward is throttle, turn steers.",
    jetski: "Personal watercraft. forward is throttle, turn steers."
  });
  const AGENT_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "space"];
  const agentControl = {
    active: false, by: null, expires: 0, saved: null,
    intent: { forward: 0, turn: 0, strafe: 0, pitch: 0, lookX: 0, lookY: 0, boost: false }
  };
  let controlFrameIntent = { forward: 0, turn: 0, strafe: 0, pitch: 0, lookX: 0, lookY: 0, boost: false };

  function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }
  function roundTo(n, d) { const m = Math.pow(10, d === undefined ? 2 : d); return Math.round(n * m) / m; }
  function vecJson(v) { return v ? { x: roundTo(v.x), y: roundTo(v.y), z: roundTo(v.z) } : null; }

  function sanitizeIntent(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    const num = v => { const n = Number(v); return Number.isFinite(n) ? clampUnit(n) : 0; };
    for (const key of Object.keys(raw)) {
      const name = INTENT_ALIASES[key] || key;
      if (name === "boost") out.boost = !!raw[key];
      else if (name in agentControl.intent && name !== "boost") out[name] = num(raw[key]);
    }
    return out;
  }

  function getControlMode() {
    if (buggyMode) return "buggy";
    if (onFoot) {
      if (maritimeDriving) return maritimeDrivingType === "jetski" ? "jetski" : "boat";
      return playerInSpaceFlight ? "jetpack" : "walk";
    }
    return "ship";
  }

  function setAgentIntent(raw, opts) {
    opts = opts || {};
    const patch = sanitizeIntent(raw);
    const intent = agentControl.intent;
    if (!opts.merge) { intent.forward = intent.turn = intent.strafe = intent.pitch = intent.lookX = intent.lookY = 0; intent.boost = false; }
    Object.assign(intent, patch);
    let ttl = opts.ttlMs === undefined ? 800 : Number(opts.ttlMs);
    if (!Number.isFinite(ttl) || ttl < 0) ttl = 800;
    ttl = Math.min(ttl, 120000);
    // ttl 0 = hold until clear() is called. The default (800 ms) is a
    // watchdog: if an agent goes quiet, its character stops instead of running away.
    agentControl.expires = ttl === 0 ? Infinity : performance.now() + ttl;
    agentControl.active = true;
    lastAgentInputAt = performance.now();
    agentControl.by = String(opts.by || agentControl.by || "agent").slice(0, 60);
    return { ...intent };
  }

  function clearAgentIntent() {
    const intent = agentControl.intent;
    intent.forward = intent.turn = intent.strafe = intent.pitch = intent.lookX = intent.lookY = 0;
    intent.boost = false;
    agentControl.active = false;
    agentControl.expires = 0;
    return true;
  }

  function humanIntent() {
    const b = v => (v ? 1 : 0);
    return {
      forward: clampUnit(b(keys.w) - b(keys.s) + touchFlightThrust),
      turn: clampUnit(b(keys.d) - b(keys.a) - touchFlightYaw),
      strafe: clampUnit(b(keys.arrowright) - b(keys.arrowleft) + touchFlightStrafe),
      pitch: clampUnit(b(keys.arrowup) - b(keys.arrowdown) + touchFlightPitch),
      lookX: clampUnit(lookInputX), lookY: clampUnit(lookInputY),
      boost: !!keys.space
    };
  }

  // Called at the start of every frame. Merges agent intent into the same
  // inputs the keyboard and touch pads write, so ONE movement implementation
  // serves everybody. Restored after the frame by restoreAgentControls().
  // Controller ownership (roadmap 9.5): when the local character is claimed by an agent or script,
  // the human's movement input is locked out while that controller is alive. If the agent goes
  // silent for HUMAN_LOCK_GRACE_MS the human is handed control back automatically.
  const HUMAN_LOCK_GRACE_MS = 20000;
  let lastAgentInputAt = 0;
  function localControllerType() {
    const claim = characterClaims.get(localCharacterId);
    return claim ? claim.controller : "human";
  }
  function humanInputLocked() {
    if (localControllerType() === "human") return false;
    return performance.now() - lastAgentInputAt < HUMAN_LOCK_GRACE_MS;
  }

  function applyAgentControls() {
    agentControl.saved = null;
    if (agentControl.active && performance.now() > agentControl.expires) clearAgentIntent();
    const locked = humanInputLocked();
    const idle = { forward: 0, turn: 0, strafe: 0, pitch: 0, lookX: 0, lookY: 0, boost: false };
    const human = locked ? idle : humanIntent(), a = agentControl.intent;
    const merged = {
      forward: clampUnit(human.forward + (agentControl.active ? a.forward : 0)),
      turn: clampUnit(human.turn + (agentControl.active ? a.turn : 0)),
      strafe: clampUnit(human.strafe + (agentControl.active ? a.strafe : 0)),
      pitch: clampUnit(human.pitch + (agentControl.active ? a.pitch : 0)),
      lookX: clampUnit(human.lookX + (agentControl.active ? a.lookX : 0)),
      lookY: clampUnit(human.lookY + (agentControl.active ? a.lookY : 0)),
      boost: human.boost || (agentControl.active && a.boost)
    };
    controlFrameIntent = merged;
    const custom = activeControllable(), capture = custom && custom.captureInput;
    if (!agentControl.active && !capture && !locked) return;
    const saved = { keys: {}, yaw: touchFlightYaw, pitch: touchFlightPitch, thrust: touchFlightThrust, strafe: touchFlightStrafe, lookX: lookInputX, lookY: lookInputY };
    for (const k of AGENT_KEYS) saved.keys[k] = keys[k];
    agentControl.saved = saved;
    if (capture || locked) {
      // A registered vehicle (or an agent/script owner) holds the controls: the human's inputs are neutral this frame.
      for (const k of AGENT_KEYS) keys[k] = false;
      touchFlightYaw = touchFlightPitch = touchFlightThrust = touchFlightStrafe = 0;
      lookInputX = lookInputY = 0;
    }
    if (capture) return;
    if (!agentControl.active) return;
    const mode = getControlMode(), dz = 0.25;
    if (mode === "ship") {
      touchFlightYaw = clampUnit(touchFlightYaw - a.turn);
      touchFlightPitch = clampUnit(touchFlightPitch + a.pitch);
      touchFlightThrust = clampUnit(touchFlightThrust + a.forward);
      touchFlightStrafe = clampUnit(touchFlightStrafe + a.strafe);
    } else if (mode === "jetpack") {
      // Keep the public intent convention consistent with walking: +turn is right.
      // Kinetic Field now uses the same yaw direction, so invert the intent at this
      // input boundary rather than mirroring the flight rotation.
      touchFlightYaw = clampUnit(touchFlightYaw - a.turn);
      touchFlightPitch = clampUnit(touchFlightPitch + a.pitch);
      touchFlightThrust = clampUnit(touchFlightThrust + a.forward);
      touchFlightStrafe = clampUnit(touchFlightStrafe + a.strafe);
      if (a.boost) keys.space = true;
    } else {
      if (a.forward > dz) keys.w = true; else if (a.forward < -dz) keys.s = true;
      if (a.turn < -dz) keys.a = true; else if (a.turn > dz) keys.d = true;
      if (mode === "walk" || mode === "buggy") {
        lookInputX = clampUnit(lookInputX + a.lookX);
        lookInputY = clampUnit(lookInputY + a.lookY);
      }
      if (mode === "walk" && a.boost) keys.space = true;
    }
  }

  function restoreAgentControls() {
    const s = agentControl.saved;
    if (!s) return;
    for (const k of AGENT_KEYS) keys[k] = s.keys[k];
    touchFlightYaw = s.yaw; touchFlightPitch = s.pitch; touchFlightThrust = s.thrust; touchFlightStrafe = s.strafe;
    lookInputX = s.lookX; lookInputY = s.lookY;
    agentControl.saved = null;
  }
  // Stable control boundary. Existing human/agent arbitration remains authoritative.
  const ControlService = Object.freeze({
    setIntent: setAgentIntent,
    clearIntent: clearAgentIntent,
    get mode() { return getControlMode(); },
    get frameIntent() { return { ...controlFrameIntent }; },
    get agentIntent() { return { ...agentControl.intent }; },
    snapshot() { return { active: !!agentControl.active, by: agentControl.by, intent: { ...agentControl.intent } }; },
    noteControllerActivity() { lastAgentInputAt = performance.now(); return lastAgentInputAt; },
    ownershipSnapshot(controller) {
      const locked = controller !== "human" && performance.now() - lastAgentInputAt < HUMAN_LOCK_GRACE_MS;
      return { controller: controller || "human", humanLocked: locked, graceMsLeft: locked ? Math.max(0, Math.round(HUMAN_LOCK_GRACE_MS - (performance.now() - lastAgentInputAt))) : 0 };
    }
  });

  // ------------------------------------------------------------
