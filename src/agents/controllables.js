  // PLUGGABLE VEHICLES / GADGETS
  // ------------------------------------------------------------
  const controllables = new Map();
  const controllableWarned = new Set();
  function activeControllable() {
    for (const spec of controllables.values()) {
      try { if (spec.isActive()) return spec; } catch (_) { /* ignore */ }
    }
    return null;
  }
  function registerControllable(spec) {
    if (!spec || typeof spec !== "object") throw new Error("registerControllable needs a spec object.");
    if (!validModelId(spec.id)) throw new Error("Controllable id must be 1-80 safe identifier characters.");
    if (typeof spec.isActive !== "function") throw new Error("Controllable needs isActive().");
    const record = {
      id: spec.id, label: String(spec.label || spec.id), mode: String(spec.mode || spec.id),
      help: String(spec.help || ""), captureInput: spec.captureInput !== false,
      isActive: spec.isActive, applyIntent: typeof spec.applyIntent === "function" ? spec.applyIntent : null,
      getState: typeof spec.getState === "function" ? spec.getState : null,
      getObject: typeof spec.getObject === "function" ? spec.getObject : null,
      actionNames: []
    };
    controllables.set(record.id, record);
    if (spec.actions && typeof spec.actions === "object") {
      for (const name of Object.keys(spec.actions)) {
        const action = spec.actions[name];
        const full = record.id + "." + name;
        ActionService.register(full, { ...action, source: record.id });
        record.actionNames.push(full);
      }
    }
    return {
      id: record.id,
      unregister() {
        for (const n of record.actionNames) ActionService.unregister(n);
        controllables.delete(record.id);
      }
    };
  }
  function runControllables(delta) {
    for (const spec of controllables.values()) {
      let active = false;
      try { active = !!spec.isActive(); } catch (_) { active = false; }
      if (!active || !spec.applyIntent) continue;
      try { spec.applyIntent({ ...controlFrameIntent }, delta); }
      catch (error) {
        if (!controllableWarned.has(spec.id)) { controllableWarned.add(spec.id); console.error("[Kepler Reach] Controllable failed:", spec.id, error); }
      }
    }
  }

  // ------------------------------------------------------------
