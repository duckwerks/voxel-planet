# Kepler Reach v0.6.96

Branch: `modularization/v0.6.96` (from `modularization/v0.6.95`)

## Fixes
1. Hoist `getCelestialBodyState` to outer scope so `KeplerReach.state()` / `agent.command()` no longer throw ReferenceError.
2. `returnHome` seats the pilot (`playerSeatedInShip` + `ship.attach`) so vehicle occupancy matches agent state.

## Full build file
Upload `KEPLER-REACH_v0.6.96.js` to this branch root (replace the temporary stub).

## jsDelivr (after the full JS is on this branch)
```
https://cdn.jsdelivr.net/gh/duckwerks/voxel-planet@modularization/v0.6.96/KEPLER-REACH_v0.6.96.js
```

## Previous (live CyTube)
```
https://cdn.jsdelivr.net/gh/duckwerks/voxel-planet@modularization/v0.6.95/KEPLER-REACH_v0.6.95-modular-test-fix3.js
```
