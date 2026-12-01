
(() => {
  "use strict";

  // ============================================================
  // KEPLER REACH 0.6.95
  // Procedural 3D Universe for CyTube
  //
  // Author: Elwood Edwards
  // Renderer: Three.js r160 / WebGL
  //
  // FEATURES
  // - v0.6.95: Preserves explorer selector and camera toggle through on-foot toolbar visibility filtering
  // - v0.6.91: Corrects Kinetic Field left/right yaw to match walking and removes the persistent equipment counter from the HUD
  // - v0.6.90: Routes Ranch settlement, cultivation and compost controls through the shared player/agent action contract with proximity validation
  // - v0.6.89: Applies Ranch environmental stress to nearby open-world vegetation within a bounded settlement radius
  // - v0.6.86: Routes Ranch flora sales and selective deliveries from the player UI through the same validated actions available to agents
  // - v0.6.85: Adds a shared nearest-resource harvest action so players and agents can gather without discovering entity IDs
  // - v0.6.84: Adds a proximity-based player GATHER control that invokes the same ecology.harvest action used by agents
  // - v0.6.83: Unifies nearest-resident and explicitly targeted conversation starts behind one proximity-checked shared action implementation
  // - v0.6.82: Pins the active Solar Commons conversation to its resident and routes player/agent conversation closure through the shared action registry
  // - v0.6.81: Gives each Solar Commons resident an independent dialogue cursor and fixes shared-action dialogue progression
  // - v0.6.79: Exposes parameterized actions and their argument schemas in live agent state for reliable action discovery
  // - v0.6.78: Routes the player TALK control and agent commands through the same parameter-aware settlement action registry
  // - v0.6.77: Adds a live read-only Solar Commons settlement observation action for shared player/agent world awareness
  // - v0.6.76: Adds stable-ID/name-targeted Solar Commons resident conversations for proximity-checked human/agent interaction parity
  // - v0.6.75: Residents pause, face nearby visitors and respond with role-aware gestures; dialogue and agent talk actions expose the same live activity state
// - v0.6.74: Gives Solar Commons staff role-specific visible work and service gestures, making resident activity legible in the shared habitat
  // - v0.6.73: Extends regional ecological feedback to land-surface vertex colors, making soil condition visible beneath affected vegetation

  // - v0.6.72: Makes regional ecological stress visibly thin vegetation crowns and shrubs, with reversible per-instance scale and color updates
  // - v0.6.71: Adds a read-only Phase 4 acceptance audit and corrects the runtime version identifier to match the release
  // - v0.6.70: Adds plot-local crop-residue recovery and residue-first composting to close a bounded cultivation nutrient loop
  // - v0.6.69: Couples Ranch plot moisture balance to local climate moisture and mapped freshwater/coast proximity signals
  // - v0.6.68: Adds plot-level nutrient depletion, soil-condition visuals and organic-matter compost recovery for Ranch cultivation
  // - v0.6.67: Adds six spatial Ranch cultivation beds with stable One World identities, soil-coupled crop growth and explicit-step ecology-limited harvest\n  // - v0.6.66: Adds explicit-step ecological settlement production, drawing down local vegetation biomass and organic matter to replenish Ranch market stock
  // - v0.6.65: Adds selective Ranch supply deliveries by resource and quantity, with inventory debit, dynamic settlement payout, stock credit and agent/UI controls
  // - v0.6.64: Adds explicit-step Ranch flora consumption, fractional per-capita demand, stock depletion, unmet-demand pressure and agent/UI controls
  // - v0.6.63: Adds a Ranch flora market with bounded population-sensitive demand, accumulated stock-sensitive pricing and agent-readable quotes
  // - v0.6.62: Connects harvested Haven flora inventory to Lemmy's Ranch settlement market with location-gated sales and fixed resource prices
  // - v0.6.61: Connects regional ecological health and soil nutrients to bounded harvest-yield bonuses, preserving baseline yield before simulation
  // - v0.6.60: Connects live building and settlement clearance footprints to depleted-resource regrowth; occupied footprints pause recovery
  // - v0.6.59: Connects mapped freshwater river/lake signals and regional thermal conditions to explicit outdoor-herbivore hydration and health
  // - v0.6.58: Couples depleted harvestable-resource regrowth to regional thermal suitability alongside soil moisture and vegetation biomass
  // - v0.6.57: Connects mapped Haven coastlines, river corridors and lake candidates to explicit regional soil-moisture and vegetation-productivity simulation
  // - v0.6.56: Begins Phase 4 with a shared read-only environmental observation API combining terrain, climate, geographic features, optional hydrology and local ecology
  // - v0.6.48: Adds individual herbivore hunger, energy, health and condition updates
  // - v0.6.55: Makes Phase 3 exit readiness evidence-based with dynamic subsystem checks and missing-criteria reporting
  // - v0.6.54: Adds an integrated read-only ecology status and Phase 3 subsystem audit
  // - v0.6.53: Adds coordinated prey-herd alarms, cohesion, spacing and terrain-aware escape route selection
  // - v0.6.52: Adds continuous predator target acquisition, terrain-following pursuit and prey escape steering
  // - v0.6.52: Adds visible stalk, chase and pounce locomotion animation with cooldowns
  // - v0.6.51: Adds a native Haven stalker predator species and explicit-step predator-prey hunting
  // - v0.6.51: Predator condition, prey removal, carrion return and regional food-web observations
  // - v0.6.50: Adds regional soil nutrient and organic-matter cycling linked to feeding, mortality and vegetation growth
  // - v0.6.50: Couples soil fertility to subsequent vegetation productivity and exposes nutrient-cycle diagnostics
  // - v0.6.49: Adds bounded, explicit-step herbivore pairing, gestation, births and starvation mortality
  // - v0.6.49: Repairs outdoor fauna food-seeking update order so parent/anchor exist before resource scans
  // - v0.6.48: Reports regional carrying-capacity pressure and reproductive readiness without spawning or removing animals
  // - v0.6.47: Connects grazer and hopper locomotion to nearby edible resources and explicit-step feeding
  // - v0.6.47: Wildlife feeding consumes berry/herb nodes and returns them to the regional regrowth cycle
  // - v0.6.46: Adds region-aware regrowth of harvested plants and wildlife food-availability observations
  // - v0.6.45: Makes regional open-world ecological condition visible in Haven vegetation
  // - v0.6.45: Applies region-specific foliage color from simulated biomass and soil moisture
  // - v0.6.44: Adds planetary ecoregion state and explicit-step open-world vegetation/soil moisture simulation
  // - v0.6.47: Adds seeking-food and feeding behavior states for outdoor grazers and hoppers
  // - v0.6.46: Links edible wild-berry/herb availability to local grazer and hopper food-coverage reports
  // - v0.6.46: Harvested resource nodes regrow after condition-dependent regional simulation time
  // - v0.6.45: Applies regional ecological state to the visible foliage of outdoor trees and shrubs
  // - v0.6.44: Connects regional climate, terrain, wild fauna and harvestable resources in planetary ecology observations
  // - v0.6.43: Makes ecological simulation visible through biomass-driven plant growth/wilting and fauna condition cues
  // - v0.6.43: Adds visual-state reporting and preserves base model scales across repeated simulation steps
  // - v0.6.42: Adds controllable habitat environment state for temperature, light, water reserve and air quality
  // - v0.6.42: Couples plant growth and animal hydration/health/energy to habitat environmental quality
  // - v0.6.41: Adds explicit-step habitat ecology simulation with plant biomass regeneration and fauna feeding
  // - v0.6.41: Persists biomass, hunger and energy in One World resident state; no automatic wall-clock ticking or population changes
  // - v0.6.40: Adds live biodome food-web observations linking resident fauna to nearby flora
  // - v0.6.40: Adds species-specific forage/pollination opportunity records and habitat ecosystem summaries
  // - v0.6.44: Exposes ecology.planetary.observe(), simulateRegion() and regions() for open-world Haven ecology
  // - v0.6.44: Adds bounded regional vegetation biomass, soil moisture, productivity and wildlife-pressure state
  // - v0.6.43: Applies biomass and health changes to living resident meshes during explicit simulation steps
  // - v0.6.43: Exposes visual condition in ecologicalState() snapshots
  // - v0.6.42: Adds setEnvironment()/environment() and environmental quality effects on plant growth, hydration, health and energy
  // - v0.6.41: Exposes habitats.simulate({elapsedHours}) and ecologicalState() for explicit, bounded feeding/regeneration steps
  // - v0.6.40: Exposes current spatial relationships through ecology.habitats.ecosystem()/foodWeb(); observation-only, no invented consumption or population simulation
  // - v0.6.39: Registers biodome flora, fauna and staff as live One World ecological residents
  // - v0.6.39: Adds stable resident identities, habitat membership and world-space resident queries
  // - v0.6.39: Exposes live biodome population snapshots with current resident positions and roles
  // - v0.6.38: Adds shared environmental placement-clearance zones around buildings and settlement structures
  // - v0.6.38: Keeps biome vegetation and harvestable resources out of occupied building footprints
  // - v0.6.38: Registers geodesic biospheres as explicit ecological habitats with bounded interior metadata
  // - v0.6.37: Adds persistent-session harvestable Haven flora nodes registered in One World
  // - v0.6.37: Adds proximity-checked resource gathering, inventory snapshots and the ecology.harvest agent action
  // - v0.6.36: Adds deterministic biome-driven vegetation across Haven, with forest, conifer and scrubland distributions
  // - v0.6.36: Registers vegetation as non-solid environmental scenery and exposes per-biome placement counts in world metadata
  // - v0.6.35: Replaces repeated downstream accumulation with a validated single-pass topological watershed accumulation
  // - v0.6.35: Widens rendered river channels to character-scale widths and exposes accumulation diagnostics
  // - v0.6.34: Corrects lake-cell ID parsing so refined lake surface meshes are generated from the published cell IDs
  // - v0.6.33: Renders terrain-sampled lake surfaces and river-channel ribbons from cached water geography
  // - v0.6.33: Registers visible lakes and rivers as non-solid One World environmental entities; exposes hydrology.rendered()
  // - v0.6.32: Estimates closed-basin lake spill saddles and provisional depression-fill footprints on the 5-degree grid
  // - v0.6.32: Adds water-level, surface-area and shoreline-cell descriptors to lake candidates and point queries
  // - v0.6.31: Adds connected ocean/coastline records, drainage-derived river paths and closed-basin lake depression-fill estimates
  // - v0.6.31: Adds waterAt() and waters() queries; water geography is cached and does not alter terrain or render meshes
  // - v0.6.30: Adds an on-demand cached 5-degree global drainage lattice (2,592 cells) for finer river-corridor geography
  // - v0.6.30: Adds flowAt() cell queries and basin summaries with contributing-cell accumulation; terrain/rendering remain unchanged
  // - v0.6.29: Haven gains a cached 72-region global drainage graph with stable watershed IDs and downstream/upstream links
  // - v0.6.29: Watershed queries expose coarse contributing-region accumulation and candidate river corridors; computation is on-demand
  // - v0.6.28: Hydrology tracing is strictly on-demand; terrain sampling no longer runs expensive drainage traces implicitly
  // - v0.6.28: Drainage trace step counts remain accurate when the returned path is capped for payload size
  // - v0.6.27: Deterministic Haven downhill hydrology traces identify candidate outlets and closed-basin regions
  // - v0.6.27: Shared hydrology.at()/trace() API and compact basin/drainage descriptors in terrain samples; Luna correctly reports no water network
  // - v0.6.26: Shared environmental climate descriptors for Haven and Luna, exposed through terrain samples and climate.at()
  // - v0.6.26: Geographic regions report sampled climate, aridity and biome composition; no terrain or gameplay changes
  // - v0.6.19: Ground fauna use time-scaled, speed-limited locomotion with non-accumulative surface bobbing
  // - v0.6.19: Wildlife habitat rails and gate panels participate in solid collision
  // - v0.6.20: Fauna steering targets are smoothed and heading changes are damped to reduce visible twitching
  // - v0.6.20: Ground fauna retain a short startle response with hysteresis instead of rapidly toggling state
  // - v0.6.25: Persistent named geographic features have stable IDs, spherical footprints and cross-region coverage queries
  // - v0.6.25: Haven feature catalogue is derived deterministically from the authoritative terrain profile; Luna crater identities follow its six existing crater centers
  // - v0.6.25: Terrain samples and region records expose nearby named-feature identities without changing terrain elevation
  // - v0.6.24: Continuous terrain-feature descriptors expose mountain, valley, plateau, plain and basin fields without changing elevation
  // - v0.6.24: Geographic regions report deterministic 3x3 landform composition summaries and dominant feature class
  // - v0.6.23: Geographic region records have stable neutral names and representative center-sample terrain descriptors
  // - v0.6.23: regionAt() accepts body-local directions or world-space positions; terrain elevations and rendering remain unchanged
  // - v0.6.22: Terrain samples expose stable 30-degree geographic region IDs and coordinate bounds for Haven and Luna
  // - v0.6.22: One World terrain API adds regionAt() and terrain schema kepler-terrain/2 without changing existing terrain heights
  // - v0.6.21: Shared planetary terrain model exposes landforms and world-space terrain queries through One World
  // - v0.6.21: Haven geography uses broader relief and softened high-frequency detail while preserving named site anchors
  // - v0.6.20: Fauna render meshes bypass per-mesh frustum culling to prevent intermittent disappearance from stale bounds
  // - v0.6.19: Fauna collision no longer uses the general overlap-escape shortcut
  // - v0.6.18: Ground fauna locomotion resolves through the shared swept-capsule collision and wall-slide solver
  // - v0.6.18: Stable fauna identities and locomotion results are exposed through the ecology snapshot
  // - v0.6.17: Ambient ground fauna now receive shared physics observations for terrain, gravity and nearby obstacles
  // - v0.6.17: Read-only ecology API exposes species, behavior, world pose and cached physics state to agents/scripts
  // - v0.6.16: Built-in explorer now uses the shared moving-support attachment service
  // - v0.6.16: Player support capture/carry preserves world transforms and orientation through parent hierarchies
  // - v0.6.15: Shared moving-support attachments carry arbitrary actors with translating/rotating platforms
  // - v0.6.15: World-space support-frame transforms preserve actor parent hierarchies and orientation vectors
  // - v0.6.15: Reusable by characters, creatures, vehicles, scripts and LLM-controlled actors
  // - v0.6.14: Shared capsule collision resolution for characters, creatures, vehicles and external controllers
  // - v0.6.14: Shared actor movement combines solid sweeps, boundary crossing, gravity and optional support sampling
  // - v0.6.14: Rover movement joins the common collision path while retaining its terrain solver
  // - v0.6.13: Shared actor-physics probes for gravity, terrain support, solid obstacles and world boundaries
  // - v0.6.13: Machine-readable physical observations exposed to characters, vehicles, LLM agents and scripts
  // - v0.6.13: Read-only simulation adapters prepare common contact resolution without replacing stable movement solvers
  // - v0.6.12: Unified physical interaction discovery for solids, supports, terrain, structures, gravity and boundaries
  // - v0.6.12: Shared physical observation for human, LLM-agent and scripted character controllers
  // - v0.6.12: Spatial filtering occurs before result limits to prevent category starvation
  // - v0.6.11: Shared world-space spatial resolver for render objects, gravity fields and spherical boundaries
  // - v0.6.11: KeplerReach.world.spatial.query/nearby/nearest use one registry-backed spatial query path
  // - v0.6.10: Gravity fields and spherical world boundaries become first-class One World entities
  // - v0.6.10: World API exposes gravityFields() and boundaries() registry queries and lifecycle removal
  // - v0.6.05: Three selectable explorers; original spaceman is default and fully restorable
  // - v0.6.05: Imported explorers receive model-relative ray-gun placement; George arm-pose fallback improved
  // - v0.6.04: Selectable Trash-Can Robot explorer; lazy GLB load, shared controller/equipment, normalized scale and procedural gait
  // - v0.6.03: Explorer selector HUD; George remains default and can be restored at any time
  // - v0.6.03: GLB attribution retained (FySyde / CC-BY-4.0 / Sketchfab Bender model)
  // - v0.6.02: Existing solid colliders and walkable supports are registered as World entities
  // - v0.6.02: Collision/support tags bridge the shared World registry to the existing collision pipeline
  // - v0.6.02: World API exposes collider/support queries and collision-index diagnostics
  // - v0.6.01: World transform-write API for registered Object3D entities (local/world position and rotation)
  // - v0.6.01: Refresh API synchronizes live scene transforms into World snapshots
  // - v0.6.01: Spatial queries select nearest matches before applying result limits
  // - v0.6.01: Snapshot filtering and truncation metadata report the actual returned set
  // - v0.6.00: One World entity registry with stable IDs, hierarchy, transforms, lifecycle, tags and state
  // - v0.6.00: Existing physical-body and support-surface systems adapt into the registry
  // - v0.6.00: Public World API for registration, inspection, queries and state updates
  // - v0.6.00: Backward-compatible Three.js rendering, gravity, collision and movement adapters
  // - v0.5.11: George taller (~2.6m world) + arms-down from T-pose for idle/walk
  // - v0.5.10: George scale fix (was double-scaled tiny) + procedural walk cycle (bones if present, else whole-body stride)
  // - v0.5.9: George-2077.glb as default on-foot explorer (CDN load, scale normalize, gun/jetpack attach, procedural fallback)
  // - v0.5.8: On-foot laser draws as a long depth-test-off tracer (not a glow ball); ship beam unchanged
  // - v0.5.7: Ray gun — bright long-lived laser beam, always visible muzzle→impact, clear hit/miss feedback
  // - v0.5.6: Unified mobile control chrome — same 8-way + look pads in walk/ship/buggy; no stuck vehicle UI
  // - v0.5.5: Asteroid belt mining — ship or EVA mining laser, instanced rock HP, ore from belt
  // - v0.5.4: Permanent LUNA MINE next to moon pad (big rocks, always visible, dig with ray gun)
  // - v0.5.3: Mine site always near pad (surface-parented) + bright beacon; ray gun fires a visible beam (not just glow)
  // - v0.5.2: 8-way D-pad replaces analog move stick; Kinetic Field flight raises both arms (~2 o'clock / 45°)
  // - v0.5.1: Mobile landscape controls — large 🔫 fire + ⛏️ dig buttons, orientation-aware layout
  // - v0.5.1: Touch-friendly ray gun / mine actions (pointer capture, no click-only)
  // - v0.5.0: VOXEL MINING — sparse chunk VoxelWorld + diggable asteroid by the Haven/Luna pad; ray gun carves voxels
  // - v0.5.0: environment destruction (mine rock, holes persist, ore counted toward credits hint)
  // - v0.4.06: Last Stop home-dock landing beacon (landing assist, disembark and re-board now work at the home station)
  // - v0.4.06: boarding a ship that was left parked in place launches from where it sits (no more teleport to the last pad)
  // - v0.4.06: agent API: turn +1 now means RIGHT in Kinetic Field; forward/strafe drive the precision translation controls
  // - v0.4.06: agent API: state() adds destinations, events (recent HUD messages), structure, kineticField gate and control owner
  // - v0.4.06: controller ownership: agent/script claims lock the human's movement input (auto hand-back after 20 s of agent silence); characters.handoff()/reclaim()
  // - v0.4.06: HUD status messages are de-duplicated (no per-frame console spam) and kept in a bounded event log
  // - v0.4.06: a single frame fault no longer stops the render loop; five faults inside three seconds do
  // - v0.4.06: removed the invalid flatShading flag on the sun's MeshBasicMaterial (console warning at startup)
  // - v0.4.05: Kinetic Field attitude follows changing local gravity frames; station launch gates are location-scoped
  // - Procedural starfield
  // - Procedural low-poly planet
  // - Dynamic vehicle occupants and cargo slots
  // - Empty rover until a player boards
  // - Procedural spacecraft
  // - Procedural orbital station
  // - Central star and lighting
  // - Atmospheric planetary shell
  // - Keyboard flight controls
  // - Mobile touch controls
  // - Stabilized third-person spacecraft chase camera
  // - First-person spacecraft cockpit camera
  // - In-flight camera switching
  // - Lemmy's Ranch economy, inventory, NPC dialogue and quests
  // - Five animated saloon dancers and buggy passenger invitations
  // - Nose-relative direct flight translation with zero drift
  // - Rotation joystick and translation D-pad
  // - Planet-radial gravity reference and upright character orientation
  // - Terrain heightfield grounding with a near-vertical-wall-only movement limit
  // - Separate terrain normals for slope and foot-placement information
  // - Live world XYZ coordinates and ship range/bearing navigation
  // - Radial terrain grounding, near-vertical wall checks and smoothed camera clearance
  // - Terrain and obstacle checks for the moon buggy
  // - Visible initialization diagnostics
  // - Modular GLB/glTF model registry and lazy loader
  // - Explorer jetpack with local-gravity thrust, fuel and twin exhaust effects
  // - Hand-held ray gun with first-person aiming and harmless practice targets
  // - In-game local GLB workshop with preview, scale/orientation controls and ship replacement
  // - Model scale/pivot normalization and named attachment sockets
  // - Procedural fallbacks retained for all current vehicles and characters
  // - v0.3.82: shared camera collision (terrain march + cached blocker list) for every view
  // - v0.3.82: ship-versus-planet/moon terrain collision (no more flying through Haven)
  // - v0.3.82: ship chase camera keeps its heading when the nose points up or down
  // - v0.3.82: rigid first-person cameras (no lag/slide), carried-frame update ordering
  // - v0.3.82: unified control intent layer: humans, scripts and LLM agents drive the same controls
  // - v0.3.82: KeplerReach.state()/input/actions/agent/characters/registerControllable API
  // - v0.3.82: character roster and claims (e.g. Benis the sheriff: human, LLM or script)
  // - v0.3.83: oriented-box (OBB) solid collision with cached local bounds, wall sliding and no pinned spawns
  // - v0.3.84: shared gravity-relative support-surface registry for terrain, pads, decks, piers and roofs
  // - v0.3.84: grounded walking, ledge departure and airborne landing query the same support system
  // - v0.3.84: support surfaces are inspectable and extensible through the public physics API
  // - v0.3.97: defer support-raycaster and normal-matrix construction until Three.js has loaded
  // - v0.3.97: resolve airborne vertical movement against shared solid colliders
  // - v0.3.98: frame-cached spatial hash limits character collision queries to nearby solid colliders
  // - v0.3.99: spatial hash uses transformed collider AABBs for conservative coverage under nested rotations and non-uniform scale
  // - v0.4.00: per-frame collision broadphase diagnostics expose index and candidate work for Phase 1 acceptance testing
  // - v0.4.01: per-frame support-surface diagnostics expose structural raycast, slope/range rejection, terrain fallback and support misses
  // - v0.4.04: restore the approved v0.4.01 mobile control layout; retain v0.4.02 flight and structural-landing behavior
  // - v0.4.02: Kinetic Field structural landing, L'Astrolabe roof access, precision translation controls
  //
  // NO SERVER REQUIRED
  // v0.4.04: BOOST and flight-look control placement restored to v0.4.01 layout
  // PUBLIC CONTROL / AGENT API IS AVAILABLE; CYTUBE NETWORK SYNC IS NOT YET IMPLEMENTED
  // ============================================================

  if (window.KeplerReach) {
    window.KeplerReach.destroy();
  }

  const CONFIG = {
    version: "0.6.95",
    seed: 847291,
    threeVersion: "0.160.0",

    starCount: 3500,
    settlementCount: 280,
    asteroidCount: 520,

    planetRadius: 110,
    moonRadius: 48,
    planetPosition: [0, 0, -650],

    acceleration: 65,
    maximumSpeed: 150,

    background: 0x11152a
  };

