  // ============================================================
  // BIOME-DRIVEN PLANETARY VEGETATION
  // Deterministic visual ecology layered onto the existing terrain.
  // Plants are scenery only: they do not alter collision or movement.
  // ============================================================
  function createBiomeVegetation(world) {
    const rand = seededRandom((CONFIG.seed ^ 0x4b524636) >>> 0);
    const treeCapacity = 720;
    const shrubCapacity = 1180;
    const trunkGeometry = new THREE.CylinderGeometry(0.16, 0.25, 1, 5);
    const broadCanopyGeometry = new THREE.IcosahedronGeometry(1, 1);
    const coniferGeometry = new THREE.ConeGeometry(1, 1, 6);
    const shrubGeometry = new THREE.DodecahedronGeometry(1, 0);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x72513a, roughness: 1 });
    const canopyMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
    const shrubMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeCapacity);
    const broadCanopies = new THREE.InstancedMesh(broadCanopyGeometry, canopyMaterial, treeCapacity);
    const conifers = new THREE.InstancedMesh(coniferGeometry, canopyMaterial, treeCapacity);
    const shrubs = new THREE.InstancedMesh(shrubGeometry, shrubMaterial, shrubCapacity);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const color = new THREE.Color();
    let treeCount = 0, broadleafCount = 0, coniferCount = 0, shrubCount = 0;
    const visualInstances = { broadleaf: [], conifer: [], shrub: [] };
    const biomeCounts = { temperateForest: 0, borealWoodland: 0, scrubland: 0, alpineSparse: 0 };
    const placementZones = collectEcologyPlacementZones(world);
    let rejectedByClearance = 0;

    for (let attempt = 0; attempt < 18000 && (treeCount < treeCapacity || shrubCount < shrubCapacity); attempt++) {
      const y = rand() * 2 - 1;
      const angle = rand() * Math.PI * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      normal.set(ring * Math.cos(angle), y, ring * Math.sin(angle)).normalize();
      const terrain = terrainProfile(normal.x, normal.y, normal.z);
      if (!terrain.land) continue;
      const latitude = Math.abs(Math.asin(THREE.MathUtils.clamp(normal.y, -1, 1)));
      const elevation = terrain.elevation;
      const moistureProxy = terrainNoise(normal.x * 1.7 + 2.4, normal.y * 1.7 - 0.8, normal.z * 1.7 + 1.1);
      const alpine = elevation > 15 || latitude > 1.12;
      const boreal = !alpine && (latitude > 0.76 || elevation > 9);
      const forest = !alpine && !boreal && moistureProxy > -0.12;
      const scrub = !alpine && !boreal && !forest;
      const biome = alpine ? "alpineSparse" : boreal ? "borealWoodland" : forest ? "temperateForest" : "scrubland";
      biomeCounts[biome]++;

      const groundRadius = CONFIG.planetRadius + elevation + 0.08;
      const regionId = PlanetaryEcologyService.regionIdentity("haven", normal);
      const candidatePosition = normal.clone().multiplyScalar(groundRadius);
      if (!ecologyPlacementIsClear(candidatePosition, placementZones, 1.8)) { rejectedByClearance++; continue; }
      const treeChance = forest ? 0.78 : boreal ? 0.68 : alpine ? 0.12 : 0.16;
      if (treeCount < treeCapacity && rand() < treeChance) {
        const height = (forest ? 5.2 : boreal ? 6.4 : 3.2) * (0.72 + rand() * 0.62);
        const crownWidth = (forest ? 2.25 : boreal ? 1.65 : 1.15) * (0.72 + rand() * 0.55);
        dummy.position.copy(normal).multiplyScalar(groundRadius + height * 0.5);
        dummy.quaternion.setFromUnitVectors(up, normal);
        dummy.scale.set(0.72 + rand() * 0.32, height, 0.72 + rand() * 0.32);
        dummy.updateMatrix();
        trunks.setMatrixAt(treeCount, dummy.matrix);

        const isConifer = boreal || (forest && rand() < 0.22);
        dummy.position.copy(normal).multiplyScalar(groundRadius + height * (isConifer ? 0.76 : 0.70));
        dummy.quaternion.setFromUnitVectors(up, normal);
        dummy.rotateY(rand() * Math.PI * 2);
        dummy.scale.set(crownWidth, height * (isConifer ? 0.58 : 0.48), crownWidth);
        dummy.updateMatrix();
        if (isConifer) {
          conifers.setMatrixAt(coniferCount++, dummy.matrix);
          color.setHSL(0.27 + rand() * 0.035, 0.40 + rand() * 0.18, 0.20 + rand() * 0.10);
        } else {
          broadCanopies.setMatrixAt(broadleafCount++, dummy.matrix);
          color.setHSL(0.25 + rand() * 0.055, 0.42 + rand() * 0.22, 0.25 + rand() * 0.13);
        }
        if (canopyMaterial.vertexColors) {}
        const targetMesh = isConifer ? conifers : broadCanopies;
        targetMesh.setColorAt(isConifer ? coniferCount - 1 : broadleafCount - 1, color);
        visualInstances[isConifer?"conifer":"broadleaf"].push({index:isConifer?coniferCount-1:broadleafCount-1,regionId,baseColor:color.clone(),baseMatrix:dummy.matrix.clone()});
        treeCount++;
      } else if (shrubCount < shrubCapacity && rand() < (alpine ? 0.68 : scrub ? 0.84 : 0.24)) {
        const size = (alpine ? 0.42 : scrub ? 0.72 : 0.55) * (0.65 + rand() * 0.8);
        dummy.position.copy(normal).multiplyScalar(groundRadius + size * 0.42);
        dummy.quaternion.setFromUnitVectors(up, normal);
        dummy.rotateY(rand() * Math.PI * 2);
        dummy.scale.set(size * (0.8 + rand() * 0.7), size * (0.55 + rand() * 0.55), size);
        dummy.updateMatrix();
        shrubs.setMatrixAt(shrubCount, dummy.matrix);
        color.setHSL(alpine ? 0.20 : scrub ? 0.19 + rand() * 0.06 : 0.26 + rand() * 0.06, 0.30 + rand() * 0.28, 0.22 + rand() * 0.18);
        shrubs.setColorAt(shrubCount, color);
        visualInstances.shrub.push({index:shrubCount,regionId,baseColor:color.clone(),baseMatrix:dummy.matrix.clone()});
        shrubCount++;
      }
    }

    trunks.count = treeCount;
    broadCanopies.count = broadleafCount;
    conifers.count = coniferCount;
    shrubs.count = shrubCount;
    for (const mesh of [trunks, broadCanopies, conifers, shrubs]) {
      mesh.frustumCulled = false;
      mesh.userData.noCameraCollision = true;
      mesh.userData.krEnvironmentalScenery = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      world.add(mesh);
    }
    const summary = {
      schema: "kepler-vegetation/1",
      body: "haven",
      deterministic: true,
      collisionEnabled: false,
      counts: { trees: treeCount, broadleafTrees: broadleafCount, conifers: coniferCount, shrubs: shrubCount },
      biomeCandidateCounts: biomeCounts,
      placement: { protectedZones: placementZones.length, rejectedCandidates: rejectedByClearance, rule: "vegetation is excluded from building footprints and settlement structures" },
      distribution: { temperateForest: "broadleaf-dominant", borealWoodland: "conifer-dominant", scrubland: "sparse shrubs and occasional trees", alpineSparse: "sparse low vegetation" }
    };
    world.userData.krBiomeVegetation = summary;
    world.userData.krEcologyVegetationInstances = visualInstances;
    world.userData.krEnvironmentalScenery = true;
    return summary;
  }

  function createPlanet() {
    setStatus("GENERATING HAVEN");

    const geometry = new THREE.SphereGeometry(
      CONFIG.planetRadius,
      112,
      80
    );

    const positions = geometry.attributes.position;
    const colors = [];
    const ecologyTerrainVertices = [];

    const color = new THREE.Color();

    const ocean = new THREE.Color("#287f91");
    const shelf = new THREE.Color("#55b99c");
    const lowland = new THREE.Color("#d49b62");
    const mountain = new THREE.Color("#b47b9d");
    const highland = new THREE.Color("#f0d9a0");

    for (let i = 0; i < positions.count; i++) {
      let x = positions.getX(i);
      let y = positions.getY(i);
      let z = positions.getZ(i);

      const length = Math.sqrt(
        x * x + y * y + z * z
      );

      x /= length;
      y /= length;
      z /= length;

      const terrain = terrainProfile(x, y, z);
      const elevation = terrain.elevation;
      const radius = CONFIG.planetRadius + elevation;

      positions.setXYZ(
        i,
        x * radius,
        y * radius,
        z * radius
      );

      if (!terrain.land) {
        color.copy(terrain.continents < -0.34 ? ocean : shelf);
      } else if (terrain.ridges > 0.48 || elevation > 12) {
        color.copy(highland);
      } else if (terrain.ridges > 0.2 || elevation > 6) {
        color.copy(mountain);
      } else {
        color.copy(lowland);
      }
      color.multiplyScalar(0.94 + terrain.detail * 0.075 + random() * 0.035);
      if(terrain.land)ecologyTerrainVertices.push({index:i,regionId:PlanetaryEcologyService.regionIdentity("haven",new THREE.Vector3(x,y,z)),baseColor:color.clone()});

      colors.push(
        color.r,
        color.g,
        color.b
      );
    }

    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(colors, 3)
    );

    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      flatShading: true
    });

    const world = new THREE.Group();

    planet = new THREE.Mesh(
      geometry,
      material
    );

    planet.userData.krTerrainMesh = true;
    planet.userData.krEcologyTerrainVertices = ecologyTerrainVertices;
    world.add(planet);

    // Atmospheric shell

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(
        CONFIG.planetRadius + 5,
        64,
        48
      ),
      new THREE.MeshBasicMaterial({
        color: 0x438bb9,
        transparent: true,
        opacity: 0.12,
        side: THREE.FrontSide,
        depthWrite: false
      })
    );

    atmosphere.userData.noCameraCollision = true;
    world.add(atmosphere);

    createSurfaceSettlements(world);
    createLandingSite(world);
    createHavenSettlement(world);
    createPolarDestinations(world);
    createBiomeVegetation(world);

    world.position.set(
      CONFIG.planetPosition[0],
      CONFIG.planetPosition[1],
      CONFIG.planetPosition[2]
    );

    scene.add(world);

    return world;
  }

