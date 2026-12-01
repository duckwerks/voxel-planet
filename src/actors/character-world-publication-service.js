// Publishes the currently embodied roster identity into One World.
// CharacterOwnershipService remains the claim/roster authority; playerAvatar
// remains the physical actor. This adapter owns no character or actor registry.
const CharacterWorldPublicationService = (() => {
  // Keep one stable adapter object per character ID. The world registry
  // rejects a different object claiming an occupied ID, even when the
  // character identity itself has not changed.
  const identityObjects = new Map();

  return Object.freeze({
  publish(spec) {
    if (!spec || !spec.id || !spec.actor || !spec.actor.isObject3D) return null;
    const id = String(spec.id);
    const worldId = "character:" + id;
    let identity = identityObjects.get(worldId);
    if (!identity) {
      identity = { id: worldId, name: String(spec.name || id), characterId: id };
      identityObjects.set(worldId, identity);
    }
    identity.name = String(spec.name || id);
    const roleTag = String(spec.role || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return WorldService.registerEntity(identity, {
      id: worldId,
      kind: "character",
      name: String(spec.name || id),
      representation: "spatial-identity",
      owner: spec.claimedBy || null,
      persistence: "session",
      spatialRoot: spec.actor,
      spatialOffset: [0, 0, 0],
      tags: ["actor", "living-actor", "character", ...(roleTag ? ["role:" + roleTag] : [])],
      metadata: { characterId: id, role: String(spec.role || "") },
      state: { active: true, controller: String(spec.controller || "human"), claimedBy: spec.claimedBy || null }
    });
  },
  remove(id) {
    const worldId = "character:" + String(id || "");
    const removed = WorldService.removeEntity(worldId);
    if (!WorldService.getEntity(worldId)) identityObjects.delete(worldId);
    return removed;
  }
  });
})();
