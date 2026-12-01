// Character identity and claim ledger.
// This module owns character metadata/claim bookkeeping only. Actor spawning,
// scene visibility, player placement, name tags and HUD effects stay in the
// character API lifecycle coordinator.
const CharacterOwnershipService = (() => {
  const roster = new Map();
  const claims = new Map();
  const held = new Set();
  const usernameBindings = {};
  let activeId = "explorer";

  function register(spec) {
    if (!spec || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(String(spec.id || ""))) throw new Error("Character id must be lowercase letters, digits, - or _.");
    const record = {
      id: spec.id, name: String(spec.name || spec.id).slice(0, 40), role: String(spec.role || "").slice(0, 80),
      description: String(spec.description || "").slice(0, 240),
      usernames: Array.isArray(spec.usernames) ? spec.usernames.map(u => String(u).slice(0, 60)) : [],
      getBody: typeof spec.getBody === "function" ? spec.getBody : null,
      spawn: typeof spec.spawn === "function" ? spec.spawn : null
    };
    roster.set(record.id, record);
    return record.id;
  }

  return Object.freeze({
    register,
    get(id) { return roster.get(id); },
    list() { return Array.from(roster.values()); },
    getClaim(id) { return claims.get(id); },
    hasClaim(id) { return claims.has(id); },
    setClaim(id, claim) { claims.set(id, claim); return claim; },
    deleteClaim(id) { return claims.delete(id); },
    setHeld(id, value) { if (value) held.add(id); else held.delete(id); },
    isHeld(id) { return held.has(id); },
    get activeId() { return activeId; },
    setActiveId(id) { activeId = id; return activeId; },
    bindUsername(username, id) {
      if (!roster.has(String(id))) return false;
      usernameBindings[String(username).trim().toLowerCase()] = String(id);
      return true;
    },
    resolveUsername(name) {
      let id = usernameBindings[name];
      if (!id) for (const character of roster.values()) {
        if (character.usernames.some(username => username.toLowerCase() === name)) { id = character.id; break; }
      }
      return id;
    },
    controllerType() {
      const claim = claims.get(activeId);
      return claim ? claim.controller : "human";
    }
  });
})();
