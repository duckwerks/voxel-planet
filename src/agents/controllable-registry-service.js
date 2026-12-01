// Owns pluggable actor-controller registrations and their action bindings.
// Intent arbitration and frame application remain in ControlService/control-system.
const ControllableRegistryService = (() => {
  const records = new Map();
  const warned = new Set();

  // Callers receive immutable descriptors, never the registry's mutable records.
  function describe(record) {
    if (!record) return null;
    return Object.freeze({
      id: record.id, label: record.label, mode: record.mode, help: record.help,
      captureInput: record.captureInput, isActive: record.isActive,
      applyIntent: record.applyIntent, getState: record.getState, getObject: record.getObject,
      actionNames: Object.freeze(record.actionNames.slice())
    });
  }

  function active() {
    for (const spec of records.values()) {
      try { if (spec.isActive()) return describe(spec); } catch (_) { /* ignore unavailable controllers */ }
    }
    return null;
  }

  function register(spec) {
    if (!spec || typeof spec !== "object") throw new Error("registerControllable needs a spec object.");
    if (!validModelId(spec.id)) throw new Error("Controllable id must be 1-80 safe identifier characters.");
    if (typeof spec.isActive !== "function") throw new Error("Controllable needs isActive().");
    if (records.has(spec.id)) throw new Error("Controllable is already registered: " + spec.id);
    const actions = spec.actions && typeof spec.actions === "object" ? Object.keys(spec.actions) : [];
    const actionNames = actions.map(name => spec.id + "." + name);
    for (let i = 0; i < actions.length; i++) {
      const action = spec.actions[actions[i]];
      if (!action || typeof action.run !== "function") throw new Error("Controllable action needs run(): " + actionNames[i]);
      if (ActionService.has(actionNames[i])) throw new Error("Controllable action is already registered: " + actionNames[i]);
    }
    const record = {
      id: spec.id, label: String(spec.label || spec.id), mode: String(spec.mode || spec.id),
      help: String(spec.help || ""), captureInput: spec.captureInput !== false,
      isActive: spec.isActive, applyIntent: typeof spec.applyIntent === "function" ? spec.applyIntent : null,
      getState: typeof spec.getState === "function" ? spec.getState : null,
      getObject: typeof spec.getObject === "function" ? spec.getObject : null,
      actionNames: []
    };
    try {
      for (let i = 0; i < actions.length; i++) {
        const full = actionNames[i];
        ActionService.register(full, { ...spec.actions[actions[i]], source: record.id });
        record.actionNames.push(full);
      }
    } catch (error) {
      for (const name of record.actionNames) ActionService.unregister(name);
      throw error;
    }
    records.set(record.id, record);
    let registered = true;
    return {
      id: record.id,
      unregister() {
        if (!registered) return false;
        registered = false;
        for (const name of record.actionNames) ActionService.unregister(name);
        if (records.get(record.id) === record) records.delete(record.id);
        warned.delete(record.id);
        return true;
      }
    };
  }

  function run(delta) {
    for (const spec of records.values()) {
      let isActive = false;
      try { isActive = !!spec.isActive(); } catch (_) { isActive = false; }
      if (!isActive || !spec.applyIntent) continue;
      try { spec.applyIntent({ ...controlFrameIntent }, delta); }
      catch (error) {
        if (!warned.has(spec.id)) {
          warned.add(spec.id);
          console.error("[Kepler Reach] Controllable failed:", spec.id, error);
        }
      }
    }
  }

  return Object.freeze({
    register,
    active,
    list: () => Array.from(records.values(), describe),
    run
  });
})();
