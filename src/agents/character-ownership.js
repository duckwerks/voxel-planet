// Character identity and claim ledger.
// This module owns character metadata/claim bookkeeping only. Actor spawning,
// scene visibility, player placement, name tags and HUD effects stay in the
// character API lifecycle coordinator.
const CharacterOwnershipService = (() => {
  const roster = new Map();
  const claims = new Map();
  const held = new Set();
  const usernameBindings = new Map();

  function normalizeUsername(value) { return String(value == null ? "" : value).trim().toLowerCase(); }
  function describe(record) {
    if (!record) return null;
    return Object.freeze({ id: record.id, name: record.name, role: record.role, description: record.description,
      usernames: Object.freeze(record.usernames.slice()), getBody: record.getBody, spawn: record.spawn });
  }
  let activeId = "explorer";

  function register(spec) {
    if (!spec || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(String(spec.id || ""))) throw new Error("Character id must be lowercase letters, digits, - or _.");
    if (roster.has(spec.id)) throw new Error("Character is already registered: " + spec.id);
    const record = Object.freeze({
      id: spec.id, name: String(spec.name || spec.id).slice(0, 40), role: String(spec.role || "").slice(0, 80),
      description: String(spec.description || "").slice(0, 240),
      usernames: Object.freeze(Array.isArray(spec.usernames) ? spec.usernames.map(u => String(u).slice(0, 60)) : []),
      getBody: typeof spec.getBody === "function" ? spec.getBody : null,
      spawn: typeof spec.spawn === "function" ? spec.spawn : null
    });
    roster.set(record.id, record);
    return record.id;
  }

  return Object.freeze({
    register,
    get(id) { return describe(roster.get(id)); },
    list() { return Array.from(roster.values(), describe); },
    getClaim(id) { const claim = claims.get(id); return claim ? Object.freeze({ ...claim }) : null; },
    hasClaim(id) { return claims.has(id); },
    setClaim(id, claim) { const snapshot = Object.freeze({ ...(claim || {}) }); claims.set(id, snapshot); return snapshot; },
    deleteClaim(id) { return claims.delete(id); },
    setHeld(id, value) { if (value) held.add(id); else held.delete(id); },
    isHeld(id) { return held.has(id); },
    get activeId() { return activeId; },
    setActiveId(id) { activeId = id; return activeId; },
    bindUsername(username, id) {
      const key = normalizeUsername(username), characterId = String(id);
      if (!key || !roster.has(characterId)) return false;
      usernameBindings.set(key, characterId);
      return true;
    },
    resolveUsername(name) {
      const key = normalizeUsername(name);
      if (!key) return undefined;
      const id = usernameBindings.get(key);
      if (id && roster.has(id)) return id;
      for (const character of roster.values()) {
        if (character.usernames.some(username => normalizeUsername(username) === key)) return character.id;
      }
      return undefined;
    },
    controllerType() {
      const claim = claims.get(activeId);
      return claim ? claim.controller : "human";
    }
  });
})();
