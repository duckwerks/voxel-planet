# Kepler Reach — Phase 5: Persistent World & Civilization

**Status:** Proposed phase specification; not started  
**Scope:** Core game systems for a persistent, inhabited, interactive world  
**Dependency:** Existing world, character, movement, creature, and vehicle foundations  
**LLM requirement:** None. LLM gameplay and autonomous LLM control remain deferred.

## 1. Purpose

Phase 5 turns Kepler Reach from a collection of places and functioning movement systems into a world whose inhabitants and locations have continuity.

The central requirement is:

> NPCs should live in the world, not just appear in it.

A character has a persistent identity and world state. Their location, activity, schedule, relationships, memories, and intentions should describe the same character rather than being disconnected features. Dialogue, navigation, and work are expressions of that shared state.

Phase 5 is about making the world persist and function. It is not the phase for player possession of characters, NPC ownership, general-purpose player scripting, or LLM agents taking control.

## 2. Design principles

1. **One authoritative world state.** Systems should read and update a shared source of truth rather than maintaining conflicting copies of NPC or facility state.
2. **Persistent identity.** An NPC remains the same individual across sessions, locations, activities, and behavior changes.
3. **Data-driven behavior.** Schedules, activities, facility operations, and dialogue context should be defined as data and processed by reusable systems where practical.
4. **Deterministic foundations first.** Core behavior must work without an LLM. Authored content and ordinary code should be sufficient to run the world.
5. **Reuse existing world systems.** NPCs and creatures should use established world movement, collision, support, and vehicle interfaces wherever applicable; avoid parallel movement implementations.
6. **Modular implementation.** Keep responsibilities separated. A large monolithic personality or simulation subsystem is not a prerequisite.
7. **Bounded scope and acceptance.** Each milestone has observable completion criteria. New ideas do not silently expand the phase.

## 3. Milestones

### 5.1 — Persistence Foundation

Persist meaningful world state so changes survive leaving and returning.

**In scope**
- Stable identifiers for persistent entities and locations.
- Save and restore meaningful changes to objects, structures, interactive states, and selected facility state.
- Persist NPC identity and the state required by later milestones.
- Defined handling for missing, invalid, or older saved data.
- Separate static/generated world content from mutable persistent state.

**Acceptance**
- Change a supported world object or interactive state, leave/reload, and verify the change remains.
- Load a saved world without duplicating persistent entities.
- Invalid or incomplete saved data fails safely and reports a useful diagnostic.
- Repeated save/load cycles do not silently lose supported state.

### 5.2 — Universal World Clock

Introduce one authoritative shared simulation clock. Players and NPCs must not each invent world time from their local device clocks.

**Clock model**
- Maintain a canonical simulation timestamp from an authoritative source. UTC/epoch time is suitable for internal representation; clients may synchronize or estimate it but must not become independent authorities.
- Provide a consistent shared reference civil clock for schedules and display. The current design proposal uses California local time (America/Los_Angeles) as the reference convention, not as the physics engine.
- Derive planetary day/night and local solar time from the canonical clock plus each world's rotation period, phase, and location.
- Derive orbital/year/season cycles independently, with configurable acceleration if needed. A long orbital year need not run at real-time speed.
- Portals and travel between worlds do not reset the universal clock. A separate clock domain requires an explicit future design decision.
- Keep NPC schedule time distinct from a planet's local-solar-time display unless a later design explicitly chooses local-planet schedules.

**Open implementation decisions**
- Identify and verify the authoritative time source available in the actual CyTube/runtime environment before implementation.
- Decide whether the California reference follows daylight-saving transitions or uses a fixed year-round game-time convention. The America/Los_Angeles proposal implies daylight-saving-aware civil time; a fixed-offset game calendar is a valid alternative if deliberately chosen.
- Set initial rotation periods, orbital periods, phase offsets, and acceleration ratios for Haven, Luna, and other worlds.

**Acceptance**
- Two clients observe the same authoritative world time, independent of their device time zones.
- Time advances continuously through portal travel and reload/reconnect.
- Planetary day/night derives consistently from the shared clock.
- NPC schedule evaluation receives a stable, testable time input.

### 5.3 — Persistent NPCs, Schedules & Navigation

NPCs have stable identities and routines that continue when players are elsewhere.

**In scope**
- Persistent identity, appearance/model selection, home, workplace, role, and relevant state.
- Data-driven schedules with time, activity, destination, and transition rules.
- Current activity and intended next activity represented explicitly.
- NPCs travel between locations using shared character/world movement systems.
- Use supported vehicles when appropriate and available; do not create a separate NPC-only physics or movement model.
- Resume or reconcile activity after reload, interruption, unavailable destinations, or missed schedule windows.
- Lightweight deterministic fallback behavior when a schedule step cannot be completed.

**Acceptance**
- An NPC follows a defined daily routine across multiple destinations.
- The NPC's identity and schedule state survive reload.
- An interrupted journey does not leave the NPC permanently stuck in a false activity state.
- NPC navigation uses shared world movement interfaces and reports failures clearly.

### 5.4 — NPC Personality, Relationships, Memory & Contextual Dialogue

Make NPC conversations reflect who the character is and what is happening in the world.

**In scope**
- Lightweight, combinable personality traits represented as data.
- Relationships such as family, friend, coworker, acquaintance, and rival.
- Structured event history for relevant personal and world events.
- Short, bounded memory/event records rather than unlimited transcript storage.
- Dialogue selection informed by identity, personality, current activity, location, relationships, recent events, intentions, and surroundings.
- Authored dialogue pools and deterministic context selection; rotating static lines may remain as a fallback.
- Distinct NPCs can react differently to the same event or situation.

**Example**

Rhea at home in the morning may mention her children, school, and work. At work she may refer to her morning or plans for later. At lunch at Space Hamburger, she may talk about the trip there or a recent encounter.

**Architecture guidance**
- Keep stable traits, current state, schedule/task intent, relationships, and event history as distinct data concerns.
- Dialogue should query those sources; it should not become the authoritative store of world history.
- A separate personality/dialogue module may be introduced when justified, but a large standalone personality engine is not required to begin.
- No LLM is required for personality, memory, or dialogue in this phase.

**Acceptance**
- At least two NPCs produce contextually different dialogue in the same situation.
- A supported event can influence later dialogue after a reload.
- Dialogue reflects current activity/location and at least one relationship or recent event.
- Missing context falls back safely to authored dialogue.

### 5.5 — Functional Settlements & Businesses

Turn selected locations into usable places with operational purpose.

**Candidate locations**
- Last Stop diner and space dock.
- Lemmy's Ranch / saloon.
- Sancho's Armory.
- Solar Commons habitat and agriculture.
- Port l'Astrolabe spaceport.

**In scope**
- Select a bounded set of representative facilities rather than attempting to make every building functional at once.
- Define facility state, operating hours, services, and staff roles.
- Give each selected facility at least one meaningful player interaction.
- NPCs can travel to, work at, and use the selected facilities.
- Facility state and meaningful changes persist.

**Acceptance**
- Each selected pilot facility has a working interaction with an observable result.
- At least one NPC role uses a facility as part of its schedule.
- Opening/closing or availability state behaves consistently with the world clock.
- Relevant facility changes survive reload.

### 5.6 — World Events & Facility Activity

Give the world a lightweight activity layer that connects NPCs, facilities, and persistent state.

**In scope**
- Structured events for meaningful actions: work shifts, visits, conversations, service use, facility changes, and other selected gameplay events.
- Basic scripted NPC, creature, and facility activity.
- Events can update persistent state and become eligible context for NPC memory/dialogue.
- Activity continues or is reconciled when a player leaves and returns; avoid simulating every frame of an unobserved world if a deterministic time-based update is sufficient.
- Clear limits on event history size and update frequency.

**Acceptance**
- A selected scripted activity changes world state and records a corresponding event.
- An NPC can later reference a relevant recorded event.
- Returning to an area produces a coherent state rather than duplicated or contradictory activity.
- Background activity is bounded and does not require an LLM.

### 5.7 — Player Interaction & Consequences

Make player actions matter to the persistent world.

**In scope**
- Interactions with supported doors, furniture, terminals, vehicles, objects, and facility services.
- Interactions update the shared authoritative world state.
- NPCs can respond to selected player actions through schedules, state changes, or contextual dialogue.
- Player-visible feedback for success, failure, and unavailable interactions.

**Acceptance**
- Complete representative interactions in more than one facility.
- At least one player action creates a persistent change.
- At least one NPC or facility responds to a player-created event.
- Changes remain coherent after reload.

### 5.8 — Integrated Gameplay Acceptance

Run a finite end-to-end acceptance scenario using real gameplay and structured logs.

**Representative scenario**
1. Load the world and verify the shared clock.
2. Observe an NPC at their scheduled starting location.
3. Allow or direct the NPC through a routine involving travel and a functional facility.
4. Interact with the NPC or facility as a player.
5. Create a persistent world event.
6. Leave/reload or reconnect.
7. Verify the NPC, facility, event history, and world time reconcile correctly.
8. Verify contextual dialogue can use the resulting history.

**Completion criteria**
- All preceding milestone acceptance checks pass.
- No duplicate persistent NPCs or facilities are created by reload.
- NPC identity, schedule, location, and activity remain coherent.
- World time and planetary presentation remain consistent.
- Player interactions have persistent, observable consequences.
- A structured report records pass/fail, logs, and known limitations.

## 4. Explicit exclusions

The following are not Phase 5 requirements:

- Human players taking over or possessing NPC bodies.
- Player-to-player body swapping or character takeover.
- Ownership or management rights over NPCs or other players.
- A general-purpose player-facing in-game scripting language.
- LLM-controlled NPCs, LLM vehicle driving, or autonomous LLM agents.
- Multi-agent LLM coordination.
- Complex economy, trading, or market simulation.
- Full survival simulation.
- Large-scale multiplayer persistence redesign.
- Political systems, warfare, or advanced faction simulation.
- A procedural universe-generation overhaul.
- A comprehensive personality simulation framework.

Basic authored scripts for NPC schedules and bounded world activity are included. A general-purpose language that players use to command characters is a separate future concept.

## 5. Relationship to deferred LLM integration

LLM gameplay remains explicitly deferred. Phase 5 must be complete and useful with deterministic NPC logic, authored dialogue, and ordinary scripted activity.

The existing controller/task work is a possible foundation for future experimentation, but requester labels or scripted/NPC execution do not establish that an LLM has actually controlled or played a character.

See also: KEPLER-REACH_LLM_INTEGRATION_DEFERRED.md.

## 6. Phase status and change control

This document records a proposed scope and acceptance plan. It does not mean Phase 5 has started, nor does it authorize implementation by itself.

Before the first Phase 5 build:
- Review and approve the milestone order and acceptance criteria.
- Resolve the clock-source and civil-time convention decisions needed for 5.2.
- Identify the initial persistence scope and representative NPC/facility test cases.
- Keep newly proposed features in a future-work list unless explicitly accepted into this phase.

Phase 5 is complete when milestone 5.8 passes and the agreed scope is closed. New feature ideas should be considered separately rather than extending the phase indefinitely.
