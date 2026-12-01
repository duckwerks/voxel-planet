// ActorPhysicsService is the shared actor-facing contract for read-only
// physical observation and requested world-space movement. It composes the
// authoritative world observation and movement services; it owns no actor
// state, collision geometry, gravity fields, or simulation cadence.
const ActorPhysicsService = Object.freeze({
  observe(options={}) {
    return WorldService.evaluateActorPhysics(options);
  },
  resolveStep(options={}) {
    return PhysicalActorMovementService.resolveStep(options);
  }
});
