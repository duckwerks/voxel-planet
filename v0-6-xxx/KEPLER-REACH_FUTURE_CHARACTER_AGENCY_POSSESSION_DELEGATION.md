# Kepler Reach — Future Design Concept: Character Agency, Possession & Delegation

**Status:** Future design concept; not scheduled and not started  
**Relationship to roadmap:** Separate from Phase 5 — Persistent World & Civilization  
**LLM requirement:** None for foundational mechanics. Actual LLM integration remains separately deferred.

## 1. Vision

Kepler Reach could become a world in which players do more than control one permanent avatar. A player may step into the life of an inhabitant, operate a character for a while, direct characters to perform work, or allow an automated controller to operate them.

The core idea is that a character belongs to the persistent world as an individual, while the entity currently controlling that character can change.

This concept explores:
- Human players temporarily taking control of NPC characters ("body snatching" or possession).
- Characters being operated by human, scripted, or LLM controllers.
- Players assigning work and delegating tasks to NPCs or agents.
- A simple in-game scripting language for reusable instructions.
- Optional ownership, stewardship, employment, and management relationships.
- A possible later form of player-to-player character swapping, subject to separate consent and permission rules.

This is a design direction, not a commitment to implement every feature.

## 2. Foundational model: identity is separate from control

The most important architectural principle is:

> Character identity ≠ Player identity ≠ Controller identity.

A character has a persistent identity and world state independent of whoever is currently operating it.

**Character identity may include**
- Name, appearance, model, and biography.
- Inventory, possessions, home, job, and affiliations.
- Relationships and reputation.
- Personal history, memories, schedule, and current state.
- Persistent location and other world attributes.

**Controller identity describes**
- The human player, script, NPC behavior system, or LLM agent currently authorized to issue actions.
- The permissions and capabilities granted to that controller.
- The control session and its lifecycle.

Changing controllers must not erase, duplicate, or overwrite the character's identity or history.

## 3. Human possession of NPC characters

A human player could temporarily take control of an existing NPC and play as that character.

**Illustrative flow**
1. The player encounters Rhea at the Solar Commons.
2. The player requests or initiates possession, subject to the game's rules.
3. The world transfers control authority to the player.
4. The player operates Rhea using the character's existing body, identity, inventory, relationships, and world state.
5. Rhea's actions become part of Rhea's persistent history.
6. When the player releases control or disconnects, control returns to an appropriate NPC/script controller and Rhea continues as the same character.

Possible gameplay examples:
- Take over a bartender and operate the bar.
- Take over a truck driver and make a delivery.
- Take over a rancher and tend the ranch.
- Take over a spaceport worker and operate a facility.

**Design questions to resolve later**
- Which NPCs are eligible?
- Is possession voluntary, transactional, limited by location, or governed by other game rules?
- What happens to the player's original avatar while they are possessing someone?
- How are inventory use, job duties, relationships, and character-specific permissions handled?
- What happens if the controlling player disconnects or becomes inactive?
- How does the NPC resume autonomous behavior without losing continuity?

Possession should transfer temporary control, not transfer ownership of identity.

## 4. Player-to-player body swapping

Taking over an NPC and taking over another human player's character are different features.

Player-to-player character takeover or swapping is only a possible future gameplay idea. It must not be assumed to work like NPC possession.

Before such a feature is considered, define:
- Explicit consent and revocation.
- Whether both players must approve a swap.
- What happens to each player's original character and possessions.
- Protection against coercive or unauthorized control.
- Disconnect, timeout, and recovery behavior.
- Clear indicators showing who is controlling each character.

No player should silently lose control of their own character. A consensual body-swap mechanic could be explored as a deliberate game mode or opt-in interaction.

## 5. Multiple controller types

The same character-control contract should support different controller types.

| Controller | Intended role |
|---|---|
| Human player | Direct, immediate character control |
| NPC behavior system | Default autonomous routines and reactions |
| Script | Executes explicit, bounded instructions |
| LLM agent | Interprets goals and selects permitted actions |

A character could transition between controllers. For example, an NPC behavior system operates Rhea during normal activity; a human temporarily possesses her; on release, her normal behavior resumes. In a later version, an LLM agent could be assigned to operate her or pursue a goal.

The control handoff must be explicit and observable:
- One authoritative controller at a time for direct control.
- Clear rules for controller priority and preemption.
- Defined handoff and release behavior.
- No simultaneous conflicting movement or action commands.
- Persistent character state remains authoritative throughout the handoff.

An LLM should not receive unrestricted access to the game runtime. It should use the same validated action interfaces available to scripts, with explicit permissions, limits, and audit logs.

## 6. In-game scripting and command language

A player-facing scripting system could let humans give NPCs and agents instructions without writing JavaScript.

The inspiration is a small, expressive in-game language: easy to read, composable, and powerful enough to automate useful tasks.

**Illustrative syntax only — not a selected language or implementation:**

    Rhea:
      go_to("space-hamburger")
      order("lunch")
      talk_to("Mia")
      return_to("solar-commons")

    Beef:
      open_business("last-stop")
      serve_customers()
      restock("kitchen")

Potential capabilities:
- Move to a named destination.
- Interact with supported objects and facilities.
- Perform a job or task.
- Follow a schedule or repeat a bounded routine.
- Wait for an event or condition.
- Branch on simple conditions.
- Communicate or initiate a supported conversation.
- Report completion, failure, or a request for help.

**Design constraints**
- Begin with a small, limited command vocabulary.
- Use named world entities and validated actions rather than arbitrary code execution.
- Include permissions, resource limits, cancellation, and clear error reporting.
- Make scripts inspectable and understandable to players.
- Reuse the same underlying world-action interfaces used by human and automated controllers.
- Treat scripts as a separate future feature; Phase 5 only needs authored internal routines and bounded scripted activity.

## 7. Ownership, stewardship, employment, and delegation

"Owning an NPC" could mean several different things. These should not be collapsed into a single unrestricted ownership flag.

Proposed distinctions:

- **Stewardship:** a player has an ongoing relationship or responsibility for a character.
- **Employment/assignment:** a character has a job or role, such as working at a player's facility.
- **Delegation:** a player grants permission for a character or agent to perform specified tasks.
- **Control:** a controller currently has authority to operate the character.
- **Ownership of property:** a player may own a facility, vehicle, or other in-game asset, which is distinct from owning a character's identity.

A player might manage a crew at a spaceport. Some characters follow their own schedules, some accept assigned work, and some may be operated by scripts or LLMs. The player need not directly control every character.

The exact game rules, rights, limits, and persistence of these relationships remain open design questions.

## 8. LLM agents as optional operators

LLM agents may eventually operate characters, receive assignments, communicate with players, and interact with the world.

This concept does not authorize or schedule that integration. The LLM integration deferral remains in force until a separate bounded project is approved.

When LLM control is eventually explored:
- The agent receives a defined character and permission scope.
- It uses the shared character/world action interface.
- It cannot bypass collision, movement, interaction, or ownership/permission rules.
- It can be interrupted or replaced by a human according to explicit priority rules.
- Its actions and task outcomes are observable and auditable.
- A non-LLM controller remains available as a fallback.

The foundational possession, control handoff, and scripting systems should be testable with human and deterministic scripted controllers before an LLM is introduced.

## 9. Architectural implications to preserve during earlier work

Although this concept is outside Phase 5, earlier systems should avoid making it unnecessarily difficult.

Useful long-term separations include:
- Persistent character identity versus current controller.
- Character state versus player account state.
- NPC schedule/intent versus immediate control input.
- Task assignment versus task execution.
- Ownership/stewardship permissions versus temporary control authority.
- Validated world actions versus the interface used to request them.

Phase 5 should establish persistent NPC identity, world state, schedules, events, and relationships. It should not prematurely implement possession, ownership, player scripting, or LLM control.

## 10. Possible future development sequence

This is a suggested ordering, not an approved phase plan:

1. **Controller handoff foundation:** a character can safely move between NPC and human control without losing identity or state.
2. **NPC possession gameplay:** human players can temporarily operate eligible NPCs and release them cleanly.
3. **Task delegation:** players can assign bounded tasks to characters and inspect their status.
4. **Basic in-game scripting:** players can compose, save, and run limited instructions using validated world actions.
5. **Stewardship and employment:** persistent player-character relationships and management permissions.
6. **Optional LLM operators:** a separate, bounded integration using the same controller and action contracts.
7. **Optional player-to-player swapping:** only after consent, security, and recovery rules are explicitly designed.

## 11. Explicit non-commitments

This document does not:
- Add any of these features to Phase 5.
- Start Phase 6 or assign a version number.
- Approve unrestricted player control of other players.
- Establish a final ownership/economy model.
- Select a scripting language or runtime.
- Authorize arbitrary script execution.
- Start LLM integration or claim that an LLM has played Kepler Reach.

The purpose is to preserve the idea and its architectural implications so it can be evaluated deliberately after the persistent world foundation exists.

## 12. Relationship to other project documents

- Phase 5 scope: KEPLER-REACH_PHASE_5_PERSISTENT_WORLD_CIVILIZATION.md
- LLM integration deferral: KEPLER-REACH_LLM_INTEGRATION_DEFERRED.md

**Guiding idea:** A character is a persistent inhabitant of Kepler Reach. Different authorized controllers may help that character act, but the character remains the same individual.
