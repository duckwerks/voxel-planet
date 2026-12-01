// Publishes the currently embodied roster identity into One World.
// CharacterOwnershipService remains the claim/roster authority; playerAvatar
// remains the physical actor. This adapter owns no character or actor registry.
const CharacterWorldPublicationService = Object.freeze({
  publish(spec) {
    if (!spec || !spec.id || !spec.actor || !spec.actor.isObject3D) return null;
    const id = String(spec.id);
    const identity = { id: "character:" + id, name: String(spec.name || id), characterId: id };
    const roleTag = String(spec.role || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return WorldService.registerEntity(identity, {
      id: "character:" + id,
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
    return WorldService.removeEntity("character:" + String(id || ""));
  }
});
