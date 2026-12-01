  // ============================================================
  // SHARED CAMERA COLLISION + SHIP TERRAIN COLLISION // v0.3.82
  //
  // One collision pass for every camera (surface, jetpack, station,
  // buggy, ship). Terrain is tested analytically by marching the camera
  // ray against the heightfield; everything else uses a cached list of
  // solid meshes that is pre-filtered by distance, so we no longer
  // raycast the whole scene (planet sphere included) every frame.
  // ============================================================

  const cameraBlockerCache = { list: [], stamp: -1e9, scratch: [] };

  function refreshCameraBlockers(force) {
    const now = performance.now();
    if (!force && now - cameraBlockerCache.stamp < 1500) return cameraBlockerCache.list;
    cameraBlockerCache.stamp = now;
    const list = [];
    if (scene) {
      scene.updateMatrixWorld(true);
      scene.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        if (o.userData && o.userData.krTerrainMesh) return;
        const m = o.material;
        if (m && !Array.isArray(m) && m.transparent && m.depthWrite === false) return;
        let n = o, skip = false;
        while (n) {
          if (n.userData && n.userData.noCameraCollision) { skip = true; break; }
          n = n.parent;
        }
        if (skip) return;
        let radius = Infinity;
        if (!o.isInstancedMesh) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          const bs = o.geometry.boundingSphere;
          if (bs) radius = (bs.center.length() + bs.radius) * o.matrixWorld.getMaxScaleOnAxis();
        }
        o.userData.krCamRadius = radius;
        list.push(o);
      });
    }
    cameraBlockerCache.list = list;
    return list;
  }

  function cameraHitIgnored(object, ignore) {
    let n = object;
    while (n) {
      if (ignore && ignore.includes(n)) return true;
      if (n.userData && n.userData.noCameraCollision) return true;
      if (n.visible === false) return true;
      if (n === scene) return false;
      n = n.parent;
    }
    return true; // detached from the scene: stale cache entry
  }

  function cameraTerrainLimit(target, dir, len, clearance) {
    let limit = len;
    const bodies = [
      { root: planetWorld, radius: CONFIG.planetRadius, profile: terrainProfile, g: BODY_PHYSICS.haven.gravity },
      { root: moonWorld, radius: CONFIG.moonRadius, profile: moonTerrainProfile, g: BODY_PHYSICS.moon.gravity }
    ];
    const probe = new THREE.Vector3(), centre = new THREE.Vector3();
    const steps = 10;
    for (const b of bodies) {
      if (!b.root) continue;
      b.root.getWorldPosition(centre);
      if (centre.distanceTo(target) - b.radius > len + 60) continue;
      for (let s = 1; s <= steps; s++) {
        const t = len * s / steps;
        probe.copy(target).addScaledVector(dir, t);
        const st = getCelestialBodyState(b.root, b.radius, b.profile, probe, b.g);
        if (st.altitude < clearance) {
          limit = Math.min(limit, Math.max(0, len * (s - 1) / steps));
          break;
        }
      }
    }
    return limit;
  }

  // Returns a camera position that is no farther from `target` than
  // `desired`, pulled in front of terrain and solid meshes.
  function resolveCameraSafe(target, desired, ignore, opts) {
    opts = opts || {};
    const minDist = opts.minDist !== undefined ? opts.minDist : 0.72;
    const clearance = opts.clearance !== undefined ? opts.clearance : WORLD_SCALE.cameraClearance;
    const dir = desired.clone().sub(target), len = dir.length();
    if (!(len > 1e-4) || !isFinite(len)) return desired.clone();
    dir.multiplyScalar(1 / len);
    let safe = Math.min(len, cameraTerrainLimit(target, dir, len, 0.6));
    if (cameraRaycaster) {
      const blockers = refreshCameraBlockers(false), filtered = cameraBlockerCache.scratch, reach = len + 1;
      filtered.length = 0;
      for (let i = 0; i < blockers.length; i++) {
        const o = blockers[i], r = o.userData.krCamRadius;
        if (r !== Infinity) {
          const e = o.matrixWorld.elements, dx = e[12] - target.x, dy = e[13] - target.y, dz = e[14] - target.z, lim = reach + r;
          if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
        }
        filtered.push(o);
      }
      cameraRaycaster.near = 0.12;
      cameraRaycaster.far = len + 0.5;
      cameraRaycaster.set(target, dir);
      const hits = cameraRaycaster.intersectObjects(filtered, false);
      for (const hit of hits) {
        if (hit.distance > 0.25 && !cameraHitIgnored(hit.object, ignore)) {
          safe = Math.min(safe, hit.distance - clearance);
          break;
        }
      }
    }
    safe = Math.max(Math.min(minDist, len), Math.min(len, safe));
    return target.clone().addScaledVector(dir, safe);
  }

  // The spacecraft can no longer fly through Haven or Luna. Hull clearance is
  // 2.0 m, below the touchdown altitude, so landing and launching never pop.
  const SHIP_MIN_ALTITUDE = 2.0;
  let shipTerrainContact = false;
  function resolveShipTerrain() {
    shipTerrainContact = false;
    if (!ship || !THREE) return;
    const bodies = [
      { root: planetWorld, radius: CONFIG.planetRadius, profile: terrainProfile, floor: -0.3 },
      { root: moonWorld, radius: CONFIG.moonRadius, profile: moonTerrainProfile, floor: -1e9 }
    ];
    for (const b of bodies) {
      if (!b.root) continue;
      const local = b.root.worldToLocal(ship.position.clone()), dist = local.length();
      if (dist < 1e-3 || dist > b.radius + 40) continue;
      const radial = local.clone().multiplyScalar(1 / dist);
      const elevation = Math.max(b.profile(radial.x, radial.y, radial.z).elevation, b.floor);
      const minRadius = b.radius + elevation + SHIP_MIN_ALTITUDE;
      if (dist < minRadius) {
        local.copy(radial).multiplyScalar(minRadius);
        ship.position.copy(b.root.localToWorld(local));
        shipTerrainContact = true;
      }
    }
  }

