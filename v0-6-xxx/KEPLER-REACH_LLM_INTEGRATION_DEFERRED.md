# Kepler Reach — LLM Integration Scope Decision

**Status:** Deferred  
**Decision date:** December 3, 2026

## Decision

LLM-driven gameplay, vehicle operation, and autonomous world interactions are deferred to a future phase.

The immediate Kepler Reach development effort remains focused on the core game and its shared world systems. LLM integration must not derail that work or create an open-ended development track.

## Existing LLM Resources

The developer currently has:

### Phone
- A 1.5B-parameter model.
- A 3B-parameter model.
- One phone model is configured to log into a CyTube room and chat.
- Its personality is constructed from a Markdown file.
- This is a basic chat setup, not a demonstrated gameplay agent.

### Laptop
- 7B-, 15B-, and 30B-parameter models.
- These models have not yet been run or configured.

## Actual Gameplay Status

**No LLM agent has played Kepler Reach.**

Previous vehicle acceptance tests demonstrated NPC-controlled route execution, script-controlled interfaces, support for an `llm-agent` requester identity, task lifecycle behavior, human-priority handling, and movement telemetry.

Those results do not demonstrate LLM gameplay, autonomous decision-making, or an LLM successfully controlling a character or vehicle in the world.

The `llm-agent` controller identity must not be represented as proof of actual LLM participation. In the current implementation, the identity can be retained while the shared NPC route engine executes a task.

## Deferred Work

The following are explicitly deferred:
- LLM-controlled vehicle operation.
- LLM-controlled player characters.
- Autonomous LLM exploration and navigation.
- LLM-driven NPCs and world interactions.
- Personality-driven gameplay.
- External LLM runtime integration.
- Multi-agent gameplay and coordination.

## Reconsideration Conditions

LLM integration may be reconsidered when:
1. Core Kepler Reach development has reached an appropriate stable point.
2. A specific, bounded gameplay objective has been selected.
3. An available model and runtime have been selected and tested.
4. The integration can be developed without destabilizing existing game systems.

A future experiment should begin with a small, observable gameplay task rather than immediately attempting autonomous vehicle operation or general world interaction.

## Guiding Principle

**Build the game first. Introduce LLM players later.**

LLM integration is a future capability, not a prerequisite for completing Kepler Reach's core systems.
