// Shared analytical terrain and registered walkable-support queries.
// This adapter owns no registry, gravity, collision, or movement state.
const ActorSupportQueryService = (() => {
  function sampleSurface(worldPosition) {
    const surfaceRoot=activeSurfaceBody==="moon"&&moonWorld?moonWorld:planetWorld;
    const surfaceRadius=activeSurfaceBody==="moon"?CONFIG.moonRadius:CONFIG.planetRadius;
    const profile=activeSurfaceBody==="moon"?moonTerrainProfile:terrainProfile;
    const local = surfaceRoot.worldToLocal(worldPosition.clone());
    const radial = local.clone().normalize();
    const terrain = profile(radial.x, radial.y, radial.z);
    // Estimate the terrain gradient along two tangent directions so the
    // explorer follows the actual slope rather than the planet radius.
    let east = new THREE.Vector3(0, 1, 0).cross(radial);
    if (east.lengthSq() < 1e-7) east.set(1, 0, 0);
    east.normalize();
    const north = radial.clone().cross(east).normalize();
    const sampleAngle = activeSurfaceBody==="moon" ? (1.0/CONFIG.moonRadius) : 0.006;
    const sampleAt = direction => {
      const n = radial.clone().addScaledVector(direction, sampleAngle).normalize();
      return profile(n.x, n.y, n.z).elevation;
    };
    const metresPerStep = surfaceRadius * sampleAngle * 2;
    const gradientEast = (sampleAt(east) - sampleAt(east.clone().negate())) / metresPerStep;
    const gradientNorth = (sampleAt(north) - sampleAt(north.clone().negate())) / metresPerStep;
    const normalLocal = radial.clone().addScaledVector(east, -gradientEast)
      .addScaledVector(north, -gradientNorth).normalize();
    // Place the capsule foot point just above the sampled terrain. The
    // character body remains aligned to radial gravity, not this terrain slope.
    const surfaceLocal = radial.clone().multiplyScalar(
      surfaceRadius + terrain.elevation + AVATAR_SOLE_CLEARANCE
    );
    const surfaceWorld = surfaceRoot.localToWorld(surfaceLocal);
    const worldRotation = surfaceRoot.getWorldQuaternion(new THREE.Quaternion());
    const terrainNormalWorld = normalLocal.applyQuaternion(worldRotation).normalize();
    const radialUpWorld = radial.clone().applyQuaternion(worldRotation).normalize();
    const slope = Math.acos(THREE.MathUtils.clamp(terrainNormalWorld.dot(radialUpWorld), -1, 1));
    // Publish a location-scoped sample of the continuous terrain profile.
    // The support position includes sole clearance; surfacePosition does not.
    const terrainSurfaceWorld = surfaceWorld.clone().addScaledVector(radialUpWorld, -AVATAR_SOLE_CLEARANCE);
    const terrainSample = {
      schema: "kepler-terrain-sample/1",
      body: activeSurfaceBody === "moon" ? "moon" : "haven",
      coordinateSpace: "world",
      position: worldPosition.toArray(),
      surfacePosition: terrainSurfaceWorld.toArray(),
      direction: radialUpWorld.toArray(),
      elevation: Number(terrain.elevation) || 0,
      land: !!terrain.land,
      landform: String(terrain.landform || "plain"),
      normal: terrainNormalWorld.toArray(),
      radialUp: radialUpWorld.toArray(),
      slopeDegrees: THREE.MathUtils.radToDeg(slope)
    };
    // Planetary gravity always points toward the planet centre. Terrain normal
    // is deliberately separate and must never tip the whole character/camera.
    const gravityWorld = radialUpWorld.clone().negate();
    return {
      position: surfaceWorld,
      up: radialUpWorld,
      gravity: gravityWorld,
      terrainNormal: terrainNormalWorld,
      terrain,
      terrainSample,
      slope,
      slopeDegrees: THREE.MathUtils.radToDeg(slope),
      grounded: true
    };
  }

  function sampleFootSupport(worldPosition, up, options) {
    options = options || {};
    supportSampleStats.samples++;
    const gravityUp = up && up.isVector3 ? up.clone().normalize() : new THREE.Vector3(0,1,0);
    const maxRise = options.maxRise === undefined ? 0.55 : Math.max(0, options.maxRise);
    const maxDrop = options.maxDrop === undefined ? 1.25 : Math.max(0, options.maxDrop);
    const terrain = sampleSurface(worldPosition);
    const terrainDelta = terrain.position.clone().sub(worldPosition).dot(gravityUp);
    let best = null, bestDistance = Infinity;
    const preferredSupportObject = options.preferredSupportObject || null;
    if (walkableSurfaces.length) {
      // Registered supports may be attached to rotating stations, elevators, or
      // other moving structures. Refresh their complete parent transform chain
      // before raycasting so support hits and face normals use the current frame.
      for (const supportMesh of walkableSurfaces) {
        if (supportMesh && supportMesh.parent) supportMesh.updateWorldMatrix(true, false);
      }
      const origin = worldPosition.clone().addScaledVector(gravityUp, maxRise + AVATAR_SOLE_CLEARANCE + 0.08);
      walkSurfaceRaycaster.set(origin, gravityUp.clone().negate());
      walkSurfaceRaycaster.near = 0;
      walkSurfaceRaycaster.far = maxRise + maxDrop + AVATAR_SOLE_CLEARANCE + 0.08;
      const hits = walkSurfaceRaycaster.intersectObjects(walkableSurfaces, false);
      supportSampleStats.raycasts++;
      supportSampleStats.raycastHits+=hits.length;
      for (const hit of hits) {
        if (!hit.face || !hit.object.visible || !hit.object.parent) {
          supportSampleStats.invalidHits++;
          continue;
        }
        walkSurfaceNormalMatrix.getNormalMatrix(hit.object.matrixWorld);
        const normal = hit.face.normal.clone().applyMatrix3(walkSurfaceNormalMatrix).normalize();
        const alignment = normal.dot(gravityUp);
        if (alignment < Math.cos(THREE.MathUtils.degToRad(WALK_SURFACE_MAX_SLOPE_DEGREES))) {
          supportSampleStats.slopeRejected++;
          continue;
        }
        const supportPosition = hit.point.clone().addScaledVector(gravityUp, AVATAR_SOLE_CLEARANCE);
        const signed = supportPosition.clone().sub(worldPosition).dot(gravityUp);
        if (signed > maxRise || signed < -maxDrop) {
          supportSampleStats.rangeRejected++;
          continue;
        }
        const distance = Math.abs(signed);
        // At a shared edge, two registered meshes can describe the same
        // physical floor within a few millimetres. Prefer the support already
        // under the explorer for near-equal samples; otherwise use the nearest
        // surface as before. This prevents support ownership flicker at seams.
        const preferredTie = preferredSupportObject && hit.object === preferredSupportObject &&
          best && Math.abs(distance - bestDistance) <= 0.015 && best.supportObject !== preferredSupportObject;
        if (distance < bestDistance - 1e-5 || preferredTie || !best) {
          bestDistance = distance;
          const slope = Math.acos(THREE.MathUtils.clamp(alignment,-1,1));
          best = {position:supportPosition,up:gravityUp.clone(),gravity:gravityUp.clone().negate(),
            terrainNormal:normal,terrain:terrain.terrain,slope,slopeDegrees:THREE.MathUtils.radToDeg(slope),
            grounded:true,supportId:hit.object.userData.krWalkableSurface,supportObject:hit.object,
            supportLocalPoint:hit.object.worldToLocal(hit.point.clone()),
            supportWorldMatrix:hit.object.matrixWorld.clone()};
        }
      }
    }
    if (best) {
      supportSampleStats.structuralSelections++;
      return best;
    }
    if (terrainDelta <= maxRise && terrainDelta >= -maxDrop) {
      supportSampleStats.terrainFallbacks++;
      terrain.supportId = "terrain:" + activeSurfaceBody;
      terrain.supportObject = null;
      return terrain;
    }
    supportSampleStats.misses++;
    return null;
  }

  return Object.freeze({sampleSurface, sampleFootSupport});
})();
