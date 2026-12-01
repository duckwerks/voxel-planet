  // ============================================================
  // ECOLOGICAL PLACEMENT CLEARANCE // v0.6.38
  // Building footprints are protected. Designated habitats are
  // separate world entities with explicit interior boundaries.
  // ============================================================
  function collectEcologyPlacementZones(root) {
    const zones = [];
    if (!root) return zones;
    root.updateWorldMatrix(true, true);
    const visited = new Set();
    root.traverse(object => {
      if (object.userData && object.userData.krSolidRoot && !visited.has(object)) {
        visited.add(object);
        const bounds = new THREE.Box3().setFromObject(object);
        if (!bounds.isEmpty()) {
          const sphere = bounds.getBoundingSphere(new THREE.Sphere());
          zones.push({ kind:"building-footprint", center:sphere.center.clone(), radius:sphere.radius + 4.5, id:object.name || "structure" });
        }
      }
      if (object.isInstancedMesh && object.userData && object.userData.krPlacementObstacleInstances) {
        const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
        const padding = Number(object.userData.krPlacementObstacleInstances.padding) || 3.2;
        for (let index=0; index<object.count; index++) {
          object.getMatrixAt(index,matrix);
          matrix.decompose(position,quaternion,scale);
          zones.push({ kind:"settlement-footprint", center:position.clone(), radius:Math.max(scale.x,scale.z)*0.85+padding, id:"settlement-instance-"+index });
        }
      }
    });
    return zones;
  }
  function ecologyPlacementIsClear(position, zones, extraPadding=0) {
    for (const zone of zones || []) {
      const clearance = zone.radius + extraPadding;
      if (position.distanceToSquared(zone.center) < clearance*clearance) return false;
    }
    return true;
  }
  function habitatDescriptor(object) {
    const data = object && object.userData && object.userData.krEcologicalHabitat;
    if (!data) return null;
    return { ...data, id:object.name || data.id };
  }

