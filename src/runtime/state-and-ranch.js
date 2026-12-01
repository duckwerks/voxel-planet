  // ============================================================
  // APPLICATION STATE
  // ============================================================

  let THREE = null;
  let scene = null;
  let camera = null;
  let renderer = null;

  // Modular asset state is deliberately independent of the current
  // procedural scene. No external model is requested unless registered.
  const modularModels = {
    registry: new Map(),
    instances: new Set(),
    loaderPromise: null
  };

  let ship = null;
  let shipVisualRoot = null;
  let shipProceduralVisual = null;
  let activeShipModel = null;
  let modelWorkshopPanel = null;
  let modelWorkshopButton = null;
  let modelWorkshopPreview = null;
  let modelWorkshopStatus = null;
  let modelWorkshopInputs = null;
  let station = null;
  let planet = null;
  let stationRing = null;
  let asteroidBelt = null;
  let moonOrbit = null;
  let planetWorld = null;
  let moonWorld = null;
  let moonLandingMarker = null;
  let havenLandingMarker = null;
  let lastStopLandingMarker = null;
  let activeLandingBody = "haven";
  let activeSurfaceBody = "haven";
  let landingMarker = null;
  let landingTarget = null;
  let approachLine = null;
  let approachLinePositions = null;
  let navLabel = null;
  let landingButton = null;
  let disembarkButton = null;
  let boardShipButton = null;
  let playerAvatar = null;
  let playerSeatedInShip = false;
  let havenBuggy = null, buggyMode = false, buggyInteractButton = null;
  let havenPortRoot=null,havenPortLandingMarker=null,havenShoreDockRoot=null,maritimeBoat=null,maritimeJetski=null,maritimeInteractButton=null;
  let maritimeOnBoat=false,maritimeDriving=false,maritimeDrivingType="boat",maritimeHeading=0;
  let buggySpeed = 0, buggyHeading = 0;
  let habitatGate = null, habitatGateButton = null, habitatGateOpen = false;
  let southSaloonRef=null,bartenderNpcRef=null,northObservatoryRef=null,ranchInteractButton=null,ranchPanel=null,ranchPassengerDancer=null;
  let moonRxRef=null,sanchosArmoryRef=null,moonRxButton=null,sanchosButton=null,shopPanel=null;
  let whizzDanceRef=null,whizzDanceButton=null,whizzDancePanel=null;
  const ranchGame={credits:150,inventory:[{name:"Trail Rations",quantity:2},{name:"Haven Trinket",quantity:1}],quests:[],dialogue:"Welcome to Lemmy's Ranch. Pull up a stool, stranger."};
  const ranchShop=[{name:"Ranch Soda",price:8},{name:"Space Jerky",price:12},{name:"Trail Rations",price:18},{name:"Haven Souvenir",price:25}];
  let faunaReleased = false, faunaReleaseTime = 0;
  const habitatGateLeaves = [];
  const avatarWalkParts = { arms: [], legs: [], torso: null };
  let avatarIsWalking = false;
  let georgeExplorer = null; // { root, mixer, clips, proceduralHidden: [] }
  let georgeLoadPromise = null;
  let georgeLoadCandidate = null;
  let explorerSelectionGeneration = 0;
  let trashCanExplorer = null;
  let trashCanLoadPromise = null;
  let activeExplorerCharacter = "original";
  let lastGeorgeAnimTime = 0;
  const GEORGE_MODEL_URLS = [
    "https://cdn.jsdelivr.net/gh/duckwerks/voxel-planet@main/assets/George-2077.glb",
    "https://raw.githubusercontent.com/duckwerks/voxel-planet/main/assets/George-2077.glb"
  ];
  const explorerEquipment = {thrusting:false,gun:null,muzzle:null,proceduralGunParent:null,proceduralGunPosition:null,proceduralGunRotation:null,proceduralGunScale:null,targets:[],beams:[],shots:0,hits:0,oreMined:0};

  // ============================================================
  // v0.5.0 VOXEL WORLD — sparse chunks, block dig, greedy-ish mesh
  // Authoritative occupancy for mineable props (not full planet yet)
  // ============================================================
  const VOXEL_CHUNK = 16;
  const VOXEL_SCALE = 0.55; // metres per voxel edge
  let voxelWorld = null;

  function createVoxelWorld() {
    const chunks = new Map(); // "cx,cy,cz" -> { data: Uint8Array(size^3), mesh: THREE.Mesh|null, dirty: bool }
    const root = new THREE.Group();
    root.name = "KR_VOXEL_WORLD";
    const material = new THREE.MeshStandardMaterial({
      color: 0x8a7355, roughness: 0.85, metalness: 0.08, flatShading: true
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x6e5a44, roughness: 0.9, metalness: 0.12, flatShading: true
    });
    const oreMat = new THREE.MeshStandardMaterial({
      color: 0xc4a35a, roughness: 0.55, metalness: 0.35, emissive: 0x332208, emissiveIntensity: 0.35, flatShading: true
    });

    function key(cx, cy, cz) { return cx + "," + cy + "," + cz; }
    function worldToVoxel(wx, wy, wz) {
      const vx = Math.floor(wx / VOXEL_SCALE);
      const vy = Math.floor(wy / VOXEL_SCALE);
      const vz = Math.floor(wz / VOXEL_SCALE);
      return { vx, vy, vz };
    }
    function chunkOf(vx, vy, vz) {
      const cx = Math.floor(vx / VOXEL_CHUNK);
      const cy = Math.floor(vy / VOXEL_CHUNK);
      const cz = Math.floor(vz / VOXEL_CHUNK);
      const lx = ((vx % VOXEL_CHUNK) + VOXEL_CHUNK) % VOXEL_CHUNK;
      const ly = ((vy % VOXEL_CHUNK) + VOXEL_CHUNK) % VOXEL_CHUNK;
      const lz = ((vz % VOXEL_CHUNK) + VOXEL_CHUNK) % VOXEL_CHUNK;
      return { cx, cy, cz, lx, ly, lz };
    }
    function ensureChunk(cx, cy, cz) {
      const k = key(cx, cy, cz);
      let c = chunks.get(k);
      if (!c) {
        c = { data: new Uint8Array(VOXEL_CHUNK * VOXEL_CHUNK * VOXEL_CHUNK), mesh: null, dirty: false, cx, cy, cz };
        chunks.set(k, c);
      }
      return c;
    }
    function idx(lx, ly, lz) { return lx + VOXEL_CHUNK * (ly + VOXEL_CHUNK * lz); }
    function get(vx, vy, vz) {
      const { cx, cy, cz, lx, ly, lz } = chunkOf(vx, vy, vz);
      const c = chunks.get(key(cx, cy, cz));
      if (!c) return 0;
      return c.data[idx(lx, ly, lz)] || 0;
    }
    function set(vx, vy, vz, mat) {
      const { cx, cy, cz, lx, ly, lz } = chunkOf(vx, vy, vz);
      const c = ensureChunk(cx, cy, cz);
      const i = idx(lx, ly, lz);
      if (c.data[i] === mat) return false;
      c.data[i] = mat;
      c.dirty = true;
      return true;
    }

    function rebuildChunkMesh(c) {
      if (c.mesh) {
        root.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mesh = null;
      }
      const positions = [];
      const normals = [];
      const colors = [];
      const baseX = c.cx * VOXEL_CHUNK;
      const baseY = c.cy * VOXEL_CHUNK;
      const baseZ = c.cz * VOXEL_CHUNK;
      const faces = [
        [0, 1, 0, 0, 1, 0], [0, -1, 0, 0, -1, 0],
        [1, 0, 0, 1, 0, 0], [-1, 0, 0, -1, 0, 0],
        [0, 0, 1, 0, 0, 1], [0, 0, -1, 0, 0, -1]
      ];
      // 4 corners per face in local voxel space (order for outward face)
      const faceVerts = [
        // +Y
        [[0,1,0],[0,1,1],[1,1,1],[1,1,0]],
        // -Y
        [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
        // +X
        [[1,0,0],[1,1,0],[1,1,1],[1,0,1]],
        // -X
        [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
        // +Z
        [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
        // -Z
        [[0,0,0],[0,1,0],[1,1,0],[1,0,0]]
      ];
      function solid(vx, vy, vz) { return get(vx, vy, vz) !== 0; }
      for (let lz = 0; lz < VOXEL_CHUNK; lz++) {
        for (let ly = 0; ly < VOXEL_CHUNK; ly++) {
          for (let lx = 0; lx < VOXEL_CHUNK; lx++) {
            const matId = c.data[idx(lx, ly, lz)];
            if (!matId) continue;
            const vx = baseX + lx, vy = baseY + ly, vz = baseZ + lz;
            let r = 0.55, g = 0.45, b = 0.32;
            if (matId === 2) { r = 0.78; g = 0.62; b = 0.28; }
            for (let f = 0; f < 6; f++) {
              const nx = faces[f][3], ny = faces[f][4], nz = faces[f][5];
              if (solid(vx + faces[f][0], vy + faces[f][1], vz + faces[f][2])) continue;
              const corners = faceVerts[f];
              const tri = [0, 1, 2, 0, 2, 3];
              for (const t of tri) {
                const p = corners[t];
                positions.push(
                  (vx + p[0]) * VOXEL_SCALE,
                  (vy + p[1]) * VOXEL_SCALE,
                  (vz + p[2]) * VOXEL_SCALE
                );
                normals.push(nx, ny, nz);
                colors.push(r, g, b);
              }
            }
          }
        }
      }
      if (!positions.length) { c.dirty = false; return; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.88, metalness: 0.1, flatShading: true
      }));
      mesh.name = "KR_VOXEL_CHUNK_" + key(c.cx, c.cy, c.cz);
      mesh.userData.krVoxelChunk = true;
      root.add(mesh);
      c.mesh = mesh;
      c.dirty = false;
    }

    function flushDirty() {
      for (const c of chunks.values()) {
        if (c.dirty) rebuildChunkMesh(c);
      }
    }

    function fillSphere(centerWorld, radiusM, matId) {
      const rV = Math.ceil(radiusM / VOXEL_SCALE);
      const c = worldToVoxel(centerWorld.x, centerWorld.y, centerWorld.z);
      const r2 = rV * rV;
      for (let dz = -rV; dz <= rV; dz++) {
        for (let dy = -rV; dy <= rV; dy++) {
          for (let dx = -rV; dx <= rV; dx++) {
            if (dx * dx + dy * dy + dz * dz > r2) continue;
            const ore = (dx * dx + dy * dy + dz * dz) < (rV * 0.35) * (rV * 0.35) ? 2 : matId;
            set(c.vx + dx, c.vy + dy, c.vz + dz, ore);
          }
        }
      }
      flushDirty();
    }

    // DDA ray against solid voxels. origin/dir world space.
    function raycast(origin, direction, maxDist) {
      const dir = direction.clone().normalize();
      const maxD = maxDist || 48;
      const step = VOXEL_SCALE * 0.45;
      let dist = 0;
      let lastAir = null;
      while (dist <= maxD) {
        const p = origin.clone().addScaledVector(dir, dist);
        const v = worldToVoxel(p.x, p.y, p.z);
        const m = get(v.vx, v.vy, v.vz);
        if (m) {
          return {
            hit: true,
            voxel: v,
            material: m,
            point: lastAir || p,
            distance: dist
          };
        }
        lastAir = p;
        dist += step;
      }
      return { hit: false };
    }

    function digAt(vx, vy, vz, radius) {
      let removed = 0;
      const r = radius || 1;
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy + dz * dz > r * r + 0.1) continue;
            const m = get(vx + dx, vy + dy, vz + dz);
            if (m) {
              set(vx + dx, vy + dy, vz + dz, 0);
              removed++;
              if (m === 2) explorerEquipment.oreMined++;
            }
          }
        }
      }
      if (removed) flushDirty();
      return removed;
    }

    return {
      root, chunks, get, set, fillSphere, raycast, digAt, flushDirty, worldToVoxel,
      get stats() {
        let solid = 0;
        for (const c of chunks.values()) {
          for (let i = 0; i < c.data.length; i++) if (c.data[i]) solid++;
        }
        return { chunks: chunks.size, solidVoxels: solid, oreMined: explorerEquipment.oreMined };
      }
    };
  }

  function ensureVoxelWorld() {
    if (!THREE || !scene) return null;
    if (!voxelWorld) {
      voxelWorld = createVoxelWorld();
      scene.add(voxelWorld.root);
    }
    return voxelWorld;
  }

  let mineAsteroidMarker = null;
  let mineAsteroidAnchor = null; // THREE.Vector3 world pos of current mine

  function clearVoxelWorldContents() {
    if (!voxelWorld) return;
    for (const c of voxelWorld.chunks.values()) {
      if (c.mesh) {
        voxelWorld.root.remove(c.mesh);
        if (c.mesh.geometry) c.mesh.geometry.dispose();
        c.mesh = null;
      }
    }
    voxelWorld.chunks.clear();
  }


  let lunaMineRoot = null;

  function installLunaMineField() {
    if (!THREE || !moonWorld || !moonLandingMarker) return null;
    if (lunaMineRoot && lunaMineRoot.parent) {
      lunaMineRoot.parent.remove(lunaMineRoot);
      lunaMineRoot.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => m.dispose && m.dispose());
        }
      });
      lunaMineRoot = null;
    }
    const root = new THREE.Group();
    root.name = "KR_LUNA_MINE_FIELD";
    // Local offset from moon landing marker: walk forward off the pad
    root.position.set(14, 0.2, 10);
    root.userData.mineField = true;

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x8a7a62, roughness: 0.95, metalness: 0.08, flatShading: true
    });
    const oreMat = new THREE.MeshStandardMaterial({
      color: 0xd4b24a, roughness: 0.55, metalness: 0.4,
      emissive: 0x553308, emissiveIntensity: 0.45, flatShading: true
    });

    // Big obvious boulder cluster
    const rocks = [];
    const specs = [
      [0, 1.6, 0, 3.4, false],
      [3.2, 1.1, 1.5, 2.2, false],
      [-2.8, 1.0, 2.0, 2.0, false],
      [1.5, 2.4, -1.2, 1.8, true],
      [-1.2, 2.2, -2.0, 1.6, true],
      [4.5, 0.9, -1.5, 1.5, false],
      [-4.0, 0.85, 0.5, 1.4, true],
      [0.5, 0.7, 3.5, 1.3, false]
    ];
    for (let i = 0; i < specs.length; i++) {
      const [x, y, z, r, ore] = specs[i];
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        (ore ? oreMat : rockMat).clone()
      );
      mesh.position.set(x, y, z);
      mesh.rotation.set(x * 0.3, y * 0.7, z * 0.2);
      mesh.userData.mineRock = true;
      mesh.userData.ore = !!ore;
      mesh.userData.hp = ore ? 4 : 3;
      mesh.userData.maxHp = mesh.userData.hp;
      mesh.name = "KR_LUNA_MINE_ROCK_" + i;
      root.add(mesh);
      rocks.push(mesh);
    }

    // Tall sign / beacon in local frame
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 9, 8),
      new THREE.MeshStandardMaterial({ color: 0xffcc44, emissive: 0xaa6600, emissiveIntensity: 0.9 })
    );
    pole.position.set(-6, 4.5, 0);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 1.6, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xff3311, emissive: 0x770000, emissiveIntensity: 0.65 })
    );
    board.position.set(-3.2, 8.5, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffee66 })
    );
    bulb.position.set(-6, 9.2, 0);
    const light = new THREE.PointLight(0xffaa44, 3.0, 55);
    light.position.set(-6, 9.2, 0);
    // Canvas label
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 128;
    const cx = cv.getContext("2d");
    cx.fillStyle = "#4a1208";
    cx.fillRect(0, 0, 512, 128);
    cx.fillStyle = "#ffe566";
    cx.font = "bold 48px monospace";
    cx.textAlign = "center";
    cx.fillText("LUNA MINE", 256, 55);
    cx.font = "bold 28px monospace";
    cx.fillText("SHOOT ROCKS  //  ORE = GOLD", 256, 100);
    const tex = new THREE.CanvasTexture(cv);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.4),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true })
    );
    sign.position.set(-3.2, 8.5, 0.12);
    root.add(pole, board, bulb, light, sign);

    moonLandingMarker.add(root);
    lunaMineRoot = root;
    root.userData.rocks = rocks;
    return root;
  }

  function spawnPadMineAsteroid(force) {
    if (!THREE || !scene || !playerAvatar || !playerUp) return;
    const vw = ensureVoxelWorld();
    if (!vw) return;

    // Avoid stacking infinite rocks unless forced or previous site is gone/far
    if (!force && mineAsteroidAnchor && playerAvatar.position.distanceTo(mineAsteroidAnchor) < 90) {
      const stats = vw.stats;
      if (stats && stats.solidVoxels > 20) return;
    }

    clearVoxelWorldContents();

    const right = playerHeading.clone().cross(playerUp).normalize();
    // Prefer a spot on the local surface ahead-right of the player
    let anchor = playerAvatar.position.clone()
      .addScaledVector(playerHeading, 12)
      .addScaledVector(right, 5)
      .addScaledVector(playerUp, 0.5);
    try {
      if (typeof sampleSurface === "function") {
        const surface = sampleSurface(anchor);
        if (surface && surface.position) {
          anchor = surface.position.clone().addScaledVector(surface.up || playerUp, 2.6);
        }
      }
    } catch (_) {}

    // Solid diggable rock (larger, more ore in the core)
    vw.fillSphere(anchor, 5.2, 1);
    mineAsteroidAnchor = anchor.clone();

    // Bright beacon so the site is obvious from the pad
    if (mineAsteroidMarker && mineAsteroidMarker.parent) {
      mineAsteroidMarker.parent.remove(mineAsteroidMarker);
      mineAsteroidMarker.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => m.dispose && m.dispose());
        }
      });
    }
    const marker = new THREE.Group();
    marker.name = "KR_MINE_ASTEROID_MARKER";
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 7.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xffcc44, emissive: 0xaa6600, emissiveIntensity: 0.85 })
    );
    pole.position.y = 3.75;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.3, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xff4422, emissive: 0x881100, emissiveIntensity: 0.7 })
    );
    flag.position.set(1.6, 7.0, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffee66 })
    );
    bulb.position.y = 7.6;
    const light = new THREE.PointLight(0xffaa44, 2.2, 40);
    light.position.y = 7.6;
    marker.add(pole, flag, bulb, light);
    marker.position.copy(anchor);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), (playerUp || new THREE.Vector3(0,1,0)).clone().normalize());
    // Same space as voxel meshes (scene / world) so rock + beacon stay together
    marker.position.copy(anchor);
    scene.add(marker);
    mineAsteroidMarker = marker;

    setStatus("MINE SITE // ORANGE BEACON AHEAD-RIGHT // SHOOT ROCK WITH 🔫");
  }

  function sellMinedOre() {
    const ore = explorerEquipment.oreMined | 0;
    if (ore <= 0) {
      setStatus("NO ORE TO SELL // MINE THE ROCK FIRST");
      return { ok: false, sold: 0 };
    }
    const priceEach = 3;
    const credits = ore * priceEach;
    ranchGame.credits += credits;
    explorerEquipment.oreMined = 0;
    if (ranchGame.dialogue !== undefined) {
      ranchGame.dialogue = "Fine rock. Here's " + credits + " credits for " + ore + " ore.";
    }
    setStatus("SOLD " + ore + " ORE // +" + credits + " CREDITS // BALANCE " + ranchGame.credits);
    updateEquipmentHUD();
    return { ok: true, sold: ore, credits };
  }

  // Lemmy's Ranch keeps a local stock ledger for harvested flora. Prices respond
  // to the staffed/performance population and current unsold market stock.
  const ranchFloraMarket = {
    schema: "kepler-ranch-flora-market/3",
    stock: new Map(),
    basePrices: Object.freeze({"medicinal-herb":5,"wild-berries":3,"tree-resin":4}),
    // Per-capita settlement use rates, in stock units per simulated hour.
    consumptionRates: Object.freeze({"medicinal-herb":0.004,"wild-berries":0.035,"tree-resin":0.002}),
    fractionalUse: new Map(),
    productionFraction: new Map(),
    unmetDemand: new Map(),
    lastProduction: null,
    totalSimulatedHours: 0,
    lastCycle: null,
    lastTrade: null
  };
  function ranchMarketPopulation() {
    return 1 + saloonDancers.length;
  }
  function ranchFloraQuote(resource) {
    const base=ranchFloraMarket.basePrices[resource];
    if(!base)return null;
    const stock=Math.max(0,Number(ranchFloraMarket.stock.get(resource))||0);
    const population=ranchMarketPopulation();
    const shortage=Math.max(0,Number(ranchFloraMarket.unmetDemand.get(resource))||0);
    const demandFactor=THREE.MathUtils.clamp((1+Math.max(0,population-1)*0.06)*(1+Math.min(1,shortage/10)*0.3),1,1.75);
    const supplyFactor=THREE.MathUtils.clamp(1.3/(1+stock/5),0.55,1.3);
    const multiplier=THREE.MathUtils.clamp(demandFactor*supplyFactor,0.55,1.6);
    return {resource,basePrice:base,unitPrice:Math.max(1,Math.round(base*multiplier)),stock,population,unmetDemand:Number(shortage.toFixed(3)),demandFactor:Number(demandFactor.toFixed(3)),supplyFactor:Number(supplyFactor.toFixed(3)),priceMultiplier:Number(multiplier.toFixed(3))};
  }
  function ranchFloraMarketSnapshot() {
    return {schema:ranchFloraMarket.schema,settlement:"Lemmy's Ranch",population:ranchMarketPopulation(),totalSimulatedHours:Number(ranchFloraMarket.totalSimulatedHours.toFixed(3)),items:Object.keys(ranchFloraMarket.basePrices).map(resource=>ranchFloraQuote(resource)),lastCycle:ranchFloraMarket.lastCycle?{...ranchFloraMarket.lastCycle}:null,lastTrade:ranchFloraMarket.lastTrade?{...ranchFloraMarket.lastTrade}:null,lastProduction:ranchFloraMarket.lastProduction?{...ranchFloraMarket.lastProduction}:null,productionModel:"six spatial cultivation plots; crop growth and ecology-limited harvest advance only on explicit caller-supplied steps",model:"player deliveries plus ecology-limited settlement production and explicit-step consumption; unmet demand contributes to bounded pricing; no autonomous timers"};
  }
  function advanceRanchMarket(options={}) {
    const requested=Number(options.elapsedHours);
    if(!Number.isFinite(requested)||requested<=0)return {ok:false,reason:"POSITIVE_ELAPSED_HOURS_REQUIRED"};
    const elapsedHours=Math.min(24,requested),population=ranchMarketPopulation(),items=[];
    let consumed=0,unmet=0;
    for(const resource of Object.keys(ranchFloraMarket.basePrices)){
      const rate=ranchFloraMarket.consumptionRates[resource]||0;
      const fractional=(ranchFloraMarket.fractionalUse.get(resource)||0)+rate*population*elapsedHours;
      const desired=Math.floor(fractional+1e-9);
      const available=Math.max(0,Math.floor(ranchFloraMarket.stock.get(resource)||0));
      const used=Math.min(desired,available);
      const deficit=desired-used;
      ranchFloraMarket.stock.set(resource,available-used);
      ranchFloraMarket.fractionalUse.set(resource,fractional-desired);
      const backlog=Math.max(0,(ranchFloraMarket.unmetDemand.get(resource)||0)*Math.pow(0.92,elapsedHours)+deficit);
      ranchFloraMarket.unmetDemand.set(resource,Math.min(20,backlog));
      consumed+=used;unmet+=deficit;
      items.push({resource,requested:desired,consumed:used,shortage:Math.max(0,Number(backlog.toFixed(3))),remainingStock:available-used,quote:ranchFloraQuote(resource)});
    }
    ranchFloraMarket.totalSimulatedHours=Number((ranchFloraMarket.totalSimulatedHours+elapsedHours).toFixed(3));
    ranchFloraMarket.lastCycle={elapsedHours,population,consumed,unmetDemand:unmet,items};
    return {ok:true,elapsedHours,population,consumed,unmetDemand:unmet,items,market:ranchFloraMarketSnapshot(),simulation:"explicit settlement supply-consumption step"};
  }


  const ranchCultivation = {schema:"kepler-ranch-cultivation/4",plots:new Map(),lastStep:null,lastWaterContext:null};
  function ensureRanchCultivationPlots(context,regionalState) {
    if(ranchCultivation.plots.size)return ranchCultivation.plots.size;
    if(!southSaloonRef||!context||!regionalState)return 0;
    const definitions=[
      {id:"herb-a",resource:"medicinal-herb",label:"Silverleaf Bed A",rate:0.04,color:0x8fc77c},
      {id:"herb-b",resource:"medicinal-herb",label:"Silverleaf Bed B",rate:0.04,color:0x9bcf83},
      {id:"berry-a",resource:"wild-berries",label:"Berry Bed A",rate:0.07,color:0x477e54},
      {id:"berry-b",resource:"wild-berries",label:"Berry Bed B",rate:0.07,color:0x568c5d},
      {id:"resin-a",resource:"tree-resin",label:"Resin Nursery A",rate:0.0225,color:0x47764c},
      {id:"resin-b",resource:"tree-resin",label:"Resin Nursery B",rate:0.0225,color:0x5a8050}
    ];
    const wood=new THREE.MeshStandardMaterial({color:0x765039,roughness:0.96});
    const soil=new THREE.MeshStandardMaterial({color:0x493b2d,roughness:1});
    const positions=[[-9,24],[0,24],[9,24],[-9,33],[0,33],[9,33]];
    const siteUp=southSaloonRef.position.clone().normalize();
    const siteEast=new THREE.Vector3(1,0,0).applyQuaternion(southSaloonRef.quaternion).normalize();
    const siteNorth=new THREE.Vector3(0,0,1).applyQuaternion(southSaloonRef.quaternion).normalize();
    const surfaceUp=new THREE.Vector3(0,1,0);
    definitions.forEach((definition,index)=>{
      const bed=new THREE.Group();
      bed.name="KR_RANCH_CULTIVATION_"+definition.id.toUpperCase().replace(/-/g,"_");
      const tangent=siteEast.clone().multiplyScalar(positions[index][0]).addScaledVector(siteNorth,positions[index][1]);
      const radial=siteUp.clone().addScaledVector(tangent,1/CONFIG.planetRadius).normalize();
      const terrain=terrainProfile(radial.x,radial.y,radial.z);
      const surfacePoint=radial.clone().multiplyScalar(CONFIG.planetRadius+terrain.elevation+0.16);
      const parent=southSaloonRef.parent;
      const localPoint=southSaloonRef.worldToLocal(parent.localToWorld(surfacePoint));
      bed.position.copy(localPoint);
      bed.quaternion.copy(southSaloonRef.quaternion.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(surfaceUp,radial)));
      const soilMaterial=soil.clone();
      const base=new THREE.Mesh(new THREE.BoxGeometry(7.4,0.24,5.8),soilMaterial);
      base.position.y=0.22;base.receiveShadow=true;bed.add(base);
      const boards=[[7.7,0.38,0.24,0,0.36,-2.9],[7.7,0.38,0.24,0,0.36,2.9],[0.24,0.38,5.8,-3.73,0.36,0],[0.24,0.38,5.8,3.73,0.36,0]];
      for(const [w,h,d,x,y,z] of boards){const rail=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wood);rail.position.set(x,y,z);rail.castShadow=true;rail.receiveShadow=true;bed.add(rail);}
      const cropGroup=new THREE.Group();cropGroup.position.y=0.36;
      const cropMaterial=new THREE.MeshStandardMaterial({color:definition.color,roughness:0.9,flatShading:true});
      const stemGeometry=new THREE.ConeGeometry(0.17,0.62,5);
      for(let row=0;row<2;row++)for(let col=0;col<4;col++){
        const plant=new THREE.Mesh(stemGeometry,cropMaterial);
        plant.position.set(-2.25+col*1.5,0.28,-1+row*2);plant.castShadow=true;cropGroup.add(plant);
      }
      cropGroup.scale.set(1,0.08,1);bed.add(cropGroup);
      bed.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
      southSaloonRef.add(bed);
      const plot={id:"ranch-plot-"+definition.id,resource:definition.resource,label:definition.label,object:bed,cropGroup,cropMaterial,cropBaseColor:cropMaterial.color.clone(),cropStressColor:new THREE.Color(0x9a8752),soilMaterial,soilHealthyColor:new THREE.Color(0x493b2d),soilStressColor:new THREE.Color(0x756044),growthRate:definition.rate,growthProgress:0,soilMoisture:THREE.MathUtils.clamp(Number(regionalState.soilMoisture)||0,0,1),soilNutrients:THREE.MathUtils.clamp(Number(regionalState.soilNutrients)||0,0,1),visualStress:0,planted:true,harvestedUnits:0,compostedOrganicMatter:0,cropResidueOrganicMatter:0,lastHarvest:null,regionId:context.regionId};
      updateRanchPlotVisualState(plot);
      ranchCultivation.plots.set(plot.id,plot);
      WorldService.registerEntity(bed,{id:plot.id,kind:"ranch-cultivation-plot",name:plot.label,owner:"lemmy-ranch",persistence:"session",material:"cultivated-soil",tags:["settlement","agriculture","cultivation","ecology","interactable"],state:{resource:plot.resource,planted:true,growthProgress:0,soilMoisture:plot.soilMoisture,soilNutrients:plot.soilNutrients,harvestedUnits:0,cropResidueOrganicMatter:0},metadata:{areaM2:42.92,regionId:plot.regionId,growthModel:"explicit-step regional soil-coupled crop proxy"}});
    });
    return ranchCultivation.plots.size;
  }
  // Render the conditions the crops are actually experiencing. This is a
  // direct visual consequence of the same moisture/fertility values used by
  // the growth model, not a second simulation or another resource ledger.
  function updateRanchPlotVisualState(plot) {
    if(!plot)return {stress:0};
    const moisture=THREE.MathUtils.clamp(Number(plot.soilMoisture)||0,0,1);
    const nutrients=THREE.MathUtils.clamp(Number(plot.soilNutrients)||0,0,1);
    const droughtStress=1-moisture;
    const fertilityStress=1-nutrients;
    const stress=THREE.MathUtils.clamp(droughtStress*0.72+fertilityStress*0.28,0,1);
    plot.visualStress=Number(stress.toFixed(3));
    if(plot.cropMaterial&&plot.cropBaseColor&&plot.cropStressColor){
      plot.cropMaterial.color.copy(plot.cropBaseColor).lerp(plot.cropStressColor,stress*0.78);
    }
    if(plot.soilMaterial&&plot.soilHealthyColor&&plot.soilStressColor){
      plot.soilMaterial.color.copy(plot.soilHealthyColor).lerp(plot.soilStressColor,stress*0.82);
    }
    if(plot.cropGroup){
      const vigor=1-stress*0.16;
      plot.cropGroup.scale.x=vigor;
      plot.cropGroup.scale.z=vigor;
      plot.cropGroup.rotation.z=stress*0.075;
      plot.cropGroup.rotation.x=stress*0.035;
    }
    return {stress:plot.visualStress,droughtStress:Number(droughtStress.toFixed(3)),fertilityStress:Number(fertilityStress.toFixed(3))};
  }
  function ranchCultivationSnapshot() {
    const local=ranchProductionContext();
    if(local.ok)ensureRanchCultivationPlots(local.context,local.state);
    const plots=Array.from(ranchCultivation.plots.values()).map(plot=>({id:plot.id,label:plot.label,resource:plot.resource,regionId:plot.regionId,planted:plot.planted,growthProgress:Number(plot.growthProgress.toFixed(3)),growthPercent:Math.round(plot.growthProgress*100),soilMoisture:Number(plot.soilMoisture.toFixed(3)),soilNutrients:Number(plot.soilNutrients.toFixed(3)),harvestedUnits:plot.harvestedUnits,compostedOrganicMatter:Number(plot.compostedOrganicMatter.toFixed(4)),cropResidueOrganicMatter:Number(plot.cropResidueOrganicMatter.toFixed(5)),soilCondition:plot.soilNutrients>=0.65?"fertile":plot.soilNutrients>=0.35?"moderate":"depleted",visualStress:plot.visualStress,lastHarvest:plot.lastHarvest}));
    return {schema:ranchCultivation.schema,settlement:"Lemmy's Ranch",plotCount:plots.length,plantedCount:plots.filter(plot=>plot.planted).length,plots,lastStep:ranchCultivation.lastStep?{...ranchCultivation.lastStep}:null,lastCompost:ranchCultivation.lastCompost?{...ranchCultivation.lastCompost}:null,waterContext:ranchCultivation.lastWaterContext?{...ranchCultivation.lastWaterContext}:null,simulation:"spatial crop plots; growth, nutrient depletion, crop-residue composting, regional compost recovery and climate/hydrology-informed moisture advance only through explicit actions"};
  }

  function ranchProductionContext() {
    if(typeof planetaryRegionContext!=="function"||typeof planetaryRegionState!=="function"||!bartenderNpcRef||typeof bartenderNpcRef.getWorldPosition!=="function")return {ok:false,reason:"RANCH_OR_ECOLOGY_NOT_READY"};
    bartenderNpcRef.updateWorldMatrix(true,false);
    const position=bartenderNpcRef.getWorldPosition(new THREE.Vector3());
    let context;
    try { context=planetaryRegionContext({body:"haven",position}); }
    catch(error) { return {ok:false,reason:"RANCH_ECOREGION_UNAVAILABLE",detail:String(error&&error.message||error)}; }
    const state=planetaryRegionState(context.regionId,context.climate);
    return {ok:true,context,state,position:position.toArray()};
  }
  function advanceRanchProduction(options={}) {
    const requested=Number(options.elapsedHours);
    if(!Number.isFinite(requested)||requested<=0)return {ok:false,reason:"POSITIVE_ELAPSED_HOURS_REQUIRED"};
    const elapsedHours=Math.min(24,requested);
    const local=ranchProductionContext();
    if(!local.ok)return local;
    const state=local.state;
    ensureRanchCultivationPlots(local.context,state);
    if(!ranchCultivation.plots.size)return {ok:false,reason:"RANCH_CULTIVATION_PLOTS_UNAVAILABLE"};
    const regionalMoisture=THREE.MathUtils.clamp(Number(state.soilMoisture)||0,0,1);
    const regionalNutrients=THREE.MathUtils.clamp(Number(state.soilNutrients)||0,0,1);
    let climateMoisture=regionalMoisture,waterAccess=0,waterSignal="unavailable";
    try {
      const climate=terrainClimateQuery({body:"haven",position:local.position});
      if(Number.isFinite(Number(climate&&climate.moistureIndex)))climateMoisture=THREE.MathUtils.clamp(Number(climate.moistureIndex),0,1);
    } catch(error) {}
    try {
      const water=terrainWaterQuery({body:"haven",position:local.position});
      if(water&&water.available){
        const hasMappedWater=!!(water.coastline||water.lakeCandidate||(Array.isArray(water.riverSystems)&&water.riverSystems.length));
        waterAccess=hasMappedWater?1:0;
        waterSignal=water.coastline?"coastline-cell":water.lakeCandidate?"lake-candidate":water.riverSystems&&water.riverSystems.length?"river-corridor":"no-mapped-water-in-cell";
      }
    } catch(error) { waterSignal="query-failed"; }
    const moistureTarget=THREE.MathUtils.clamp(regionalMoisture*0.45+climateMoisture*0.55+waterAccess*0.08,0,1);
    ranchCultivation.lastWaterContext={regionId:local.context.regionId,regionalSoilMoisture:Number(regionalMoisture.toFixed(3)),climateMoistureIndex:Number(climateMoisture.toFixed(3)),mappedWaterAccess:waterAccess,waterSignal,moistureTarget:Number(moistureTarget.toFixed(3)),model:"coarse climate moisture proxy plus a small 5-degree mapped-water presence modifier; not rainfall or irrigation simulation"};
    const biomass=THREE.MathUtils.clamp(Number(state.vegetationBiomass)||0,0,1);
    const recipes={"medicinal-herb":{biomassCost:0.0018,organicCost:0.00035},"wild-berries":{biomassCost:0.0012,organicCost:0.00025},"tree-resin":{biomassCost:0.0024,organicCost:0.00045}};
    const totals=new Map(Object.keys(recipes).map(resource=>[resource,{requested:0,produced:0,blockedByEcology:0,plotCount:0,growthTotal:0}]));
    let biomassUsed=0,organicUsed=0,totalProduced=0;
    for(const plot of ranchCultivation.plots.values()){
      plot.soilMoisture=THREE.MathUtils.clamp(plot.soilMoisture+(moistureTarget-plot.soilMoisture)*Math.min(1,elapsedHours*0.08)-elapsedHours*(0.0015*(1-climateMoisture*0.35)),0,1);
      plot.soilNutrients=THREE.MathUtils.clamp(plot.soilNutrients+(regionalNutrients-plot.soilNutrients)*Math.min(1,elapsedHours*0.04),0,1);
      const fertility=THREE.MathUtils.clamp(0.25+plot.soilMoisture*0.45+plot.soilNutrients*0.3,0,1);
      const previousGrowth=plot.growthProgress;
      plot.growthProgress=Math.min(1.999999,plot.growthProgress+plot.growthRate*fertility*elapsedHours);
      plot.soilNutrients=THREE.MathUtils.clamp(plot.soilNutrients-Math.max(0,plot.growthProgress-previousGrowth)*0.035,0,1);
      const recipe=recipes[plot.resource],entry=totals.get(plot.resource);
      entry.plotCount++;entry.growthTotal+=plot.growthProgress;
      const requestedUnits=Math.floor(plot.growthProgress+1e-9);
      if(requestedUnits>0){
        entry.requested+=requestedUnits;
        const remainingBiomass=Math.max(0,biomass-biomassUsed);
        const remainingOrganic=Math.max(0,(Number(state.organicMatter)||0)-organicUsed);
        const capacity=Math.min(Math.floor(remainingBiomass/recipe.biomassCost+1e-9),Math.floor(remainingOrganic/recipe.organicCost+1e-9));
        const units=Math.min(requestedUnits,Math.max(0,capacity));
        const blocked=requestedUnits-units;
        biomassUsed+=units*recipe.biomassCost;organicUsed+=units*recipe.organicCost;totalProduced+=units;
        entry.produced+=units;entry.blockedByEcology+=blocked;
        plot.growthProgress=blocked>0?Math.min(0.999999,plot.growthProgress-units):plot.growthProgress-units;
        if(units>0){plot.harvestedUnits+=units;const residue=units*recipe.biomassCost*0.25;plot.cropResidueOrganicMatter=Number((plot.cropResidueOrganicMatter+residue).toFixed(6));plot.lastHarvest={units,elapsedHours,regionId:plot.regionId,residueOrganicMatter:Number(residue.toFixed(6))};ranchFloraMarket.stock.set(plot.resource,Math.max(0,Number(ranchFloraMarket.stock.get(plot.resource))||0)+units);}
      }
      plot.cropGroup.scale.y=0.08+THREE.MathUtils.clamp(plot.growthProgress,0,1)*0.92;
      const plotVisual=updateRanchPlotVisualState(plot);
      WorldService.setEntityState(plot.id,{growthProgress:Number(plot.growthProgress.toFixed(4)),soilMoisture:Number(plot.soilMoisture.toFixed(4)),soilNutrients:Number(plot.soilNutrients.toFixed(4)),soilCondition:plot.soilNutrients>=0.65?"fertile":plot.soilNutrients>=0.35?"moderate":"depleted",visualStress:plotVisual.stress,harvestedUnits:plot.harvestedUnits,compostedOrganicMatter:Number(plot.compostedOrganicMatter.toFixed(4)),cropResidueOrganicMatter:Number(plot.cropResidueOrganicMatter.toFixed(5)),lastHarvest:plot.lastHarvest});
    }
    state.vegetationBiomass=Number(Math.max(0,biomass-biomassUsed).toFixed(4));
    state.organicMatter=Number(Math.max(0,(Number(state.organicMatter)||0)-organicUsed).toFixed(4));
    state.ecologicalHealth=Number(THREE.MathUtils.clamp(state.vegetationBiomass*0.58+regionalMoisture*0.27+regionalNutrients*0.15,0,1).toFixed(4));
    // Ranch production draws on the same regional biomass as the open-world
    // ecosystem. Refresh the matching vegetation and terrain visuals now so
    // the settlement has a visible, spatially local environmental consequence.
    const regionalVisual=applyPlanetaryVegetationVisualState(local.context.regionId,state,{centerWorld:local.position,radiusM:90});
    const items=Array.from(totals,([resource,value])=>({resource,requested:value.requested,produced:value.produced,blockedByEcology:value.blockedByEcology,plotCount:value.plotCount,averageGrowth:value.plotCount?Number((value.growthTotal/value.plotCount).toFixed(3)):0,marketStock:Number(ranchFloraMarket.stock.get(resource))||0}));
    const result={elapsedHours,regionId:local.context.regionId,biome:local.context.climate.biome,plotCount:ranchCultivation.plots.size,produced:totalProduced,plotVisuals:Array.from(ranchCultivation.plots.values()).map(plot=>({id:plot.id,soilMoisture:Number(plot.soilMoisture.toFixed(3)),soilNutrients:Number(plot.soilNutrients.toFixed(3)),visualStress:plot.visualStress})),biomassUsed:Number(biomassUsed.toFixed(5)),organicMatterUsed:Number(organicUsed.toFixed(5)),regionalVisual,moistureDrivers:{...ranchCultivation.lastWaterContext},remainingInputs:{vegetationBiomass:state.vegetationBiomass,organicMatter:state.organicMatter,soilMoisture:state.soilMoisture,soilNutrients:state.soilNutrients},items};
    ranchCultivation.lastStep={elapsedHours,regionId:result.regionId,produced:totalProduced,plotCount:result.plotCount,moistureTarget:ranchCultivation.lastWaterContext.moistureTarget,waterSignal:ranchCultivation.lastWaterContext.waterSignal};
    ranchFloraMarket.lastProduction=result;
    if(ranchPanel&&ranchPanel.style.display!=="none")renderRanchPanel("bar");
    return {ok:true,...result,market:ranchFloraMarketSnapshot(),cultivation:ranchCultivationSnapshot(),model:"spatial Ranch cultivation plots with explicit-step growth, ecology-limited harvest and climate/hydrology-informed soil moisture"};
  }


  function compostRanchPlots(options={}) {
    if(!onFoot||!nearWorld(bartenderNpcRef,30))return {ok:false,reason:"MUST_BE_AT_LEMMYS_RANCH"};
    const local=ranchProductionContext();
    if(!local.ok)return local;
    ensureRanchCultivationPlots(local.context,local.state);
    const state=local.state,available=Math.max(0,Number(state.organicMatter)||0);
    const costPerNutrient=0.012;
    let organicMatterUsed=0,residueUsed=0,restoredNutrients=0,plotsTreated=0;
    const items=[];
    for(const plot of ranchCultivation.plots.values()){
      const deficit=Math.max(0,0.82-plot.soilNutrients);
      const requestedCompost=deficit*costPerNutrient;
      const fromResidue=Math.min(requestedCompost,Math.max(0,Number(plot.cropResidueOrganicMatter)||0));
      const fromRegional=Math.min(requestedCompost-fromResidue,Math.max(0,available-organicMatterUsed));
      const cost=fromResidue+fromRegional;
      const restored=cost/costPerNutrient;
      plot.cropResidueOrganicMatter=Number(Math.max(0,plot.cropResidueOrganicMatter-fromResidue).toFixed(6));
      residueUsed+=fromResidue;
      if(restored>0.0001){
        plot.soilNutrients=THREE.MathUtils.clamp(plot.soilNutrients+restored,0,1);
        plot.compostedOrganicMatter+=cost;organicMatterUsed+=cost;restoredNutrients+=restored;plotsTreated++;
      }
      const plotVisual=updateRanchPlotVisualState(plot);
      WorldService.setEntityState(plot.id,{soilNutrients:Number(plot.soilNutrients.toFixed(4)),visualStress:plotVisual.stress,soilCondition:plot.soilNutrients>=0.65?"fertile":plot.soilNutrients>=0.35?"moderate":"depleted",compostedOrganicMatter:Number(plot.compostedOrganicMatter.toFixed(4)),cropResidueOrganicMatter:Number(plot.cropResidueOrganicMatter.toFixed(5))});
      items.push({id:plot.id,label:plot.label,soilNutrients:Number(plot.soilNutrients.toFixed(3)),compostApplied:Number(cost.toFixed(5))});
    }
    state.organicMatter=Number(Math.max(0,available-organicMatterUsed).toFixed(5));
    ranchCultivation.lastCompost={plotsTreated,organicMatterUsed:Number(organicMatterUsed.toFixed(5)),residueOrganicMatterUsed:Number(residueUsed.toFixed(5)),totalCompostUsed:Number((organicMatterUsed+residueUsed).toFixed(5)),restoredNutrients:Number(restoredNutrients.toFixed(4)),regionId:local.context.regionId};
    if(ranchPanel&&ranchPanel.style.display!=="none")renderRanchPanel("bar");
    return {ok:true,plotsTreated,organicMatterUsed:Number(organicMatterUsed.toFixed(5)),residueOrganicMatterUsed:Number(residueUsed.toFixed(5)),totalCompostUsed:Number((organicMatterUsed+residueUsed).toFixed(5)),restoredNutrients:Number(restoredNutrients.toFixed(4)),remainingOrganicMatter:state.organicMatter,items,cultivation:ranchCultivationSnapshot(),model:"plot-local crop residues are composted first, then regional organic matter supplements depleted spatial plots"};
  }

  function deliverRanchSupply(options={}) {
    if(!onFoot||!nearWorld(bartenderNpcRef,30))return {ok:false,reason:"MUST_BE_AT_LEMMYS_RANCH"};
    const resource=String(options.resource||"");
    if(!Object.prototype.hasOwnProperty.call(ranchFloraMarket.basePrices,resource))return {ok:false,reason:"UNKNOWN_RANCH_RESOURCE"};
    const requested=Number(options.quantity);
    if(!Number.isFinite(requested)||requested<=0)return {ok:false,reason:"POSITIVE_QUANTITY_REQUIRED"};
    const quantity=Math.min(10000,Math.floor(requested));
    if(quantity<=0)return {ok:false,reason:"POSITIVE_WHOLE_QUANTITY_REQUIRED"};
    const available=Math.max(0,Math.floor(Number(ecologyResourceInventory.get(resource))||0));
    if(available<quantity)return {ok:false,reason:"INSUFFICIENT_HARVESTED_INVENTORY",resource,requested:quantity,available};
    const quote=ranchFloraQuote(resource);
    if(!quote)return {ok:false,reason:"RESOURCE_NOT_TRADED"};
    const credits=quantity*quote.unitPrice;
    const remaining=available-quantity;
    if(remaining>0)ecologyResourceInventory.set(resource,remaining);
    else ecologyResourceInventory.delete(resource);
    ranchFloraMarket.stock.set(resource,quote.stock+quantity);
    ranchGame.credits+=credits;
    ranchFloraMarket.lastTrade={type:"selective-delivery",sold:quantity,credits,items:[{resource,quantity,unitPrice:quote.unitPrice,basePrice:quote.basePrice,marketStockBefore:quote.stock,marketStockAfter:quote.stock+quantity,credits}],population:ranchMarketPopulation()};
    ranchGame.dialogue="Supply delivered: "+quantity+" "+resource.replace(/-/g," ")+". Lemmy paid "+credits+" credits.";
    setStatus("RANCH SUPPLY DELIVERY // "+quantity+" "+resource.toUpperCase()+" // +"+credits+" CREDITS");
    if(ranchPanel&&ranchPanel.style.display!=="none")renderRanchPanel("bar");
    return {ok:true,resource,delivered:quantity,remainingInventory:remaining,unitPrice:quote.unitPrice,credits,balance:ranchGame.credits,marketStock:quote.stock+quantity,market:ranchFloraMarketSnapshot()};
  }

  function sellHarvestedEcologyResources() {
    if(!onFoot||!nearWorld(bartenderNpcRef,30))return {ok:false,reason:"MUST_BE_AT_LEMMYS_RANCH"};
    const sold=[];
    let credits=0,total=0;
    for(const [resource,amount] of ecologyResourceInventory) {
      const quantity=Math.max(0,Math.floor(Number(amount)||0));
      const quote=ranchFloraQuote(resource);
      if(!quantity||!quote)continue;
      const value=quantity*quote.unitPrice;
      sold.push({resource,quantity,unitPrice:quote.unitPrice,basePrice:quote.basePrice,marketStockBefore:quote.stock,credits:value});
      credits+=value;total+=quantity;
    }
    if(!total)return {ok:false,reason:"NO_HARVESTED_FLORA_TO_SELL",sold:0,credits:0};
    for(const item of sold) {
      ecologyResourceInventory.delete(item.resource);
      ranchFloraMarket.stock.set(item.resource,(ranchFloraMarket.stock.get(item.resource)||0)+item.quantity);
    }
    ranchGame.credits+=credits;
    ranchFloraMarket.lastTrade={sold:total,credits,items:sold.map(item=>({...item})),population:ranchMarketPopulation()};
    ranchGame.dialogue="Good harvest. I bought "+total+" flora items for "+credits+" credits. Market prices will adjust as our shelves fill.";
    setStatus("RANCH PURCHASE // "+total+" FLORA SOLD // +"+credits+" CREDITS");
    if(ranchPanel&&ranchPanel.style.display!=="none")renderRanchPanel("bar");
    return {ok:true,sold:total,credits,items:sold,balance:ranchGame.credits,market:"Lemmy's Ranch",marketState:ranchFloraMarketSnapshot(),priceModel:"bounded population demand and accumulated market-stock supply"};
  }

  let playerInSpaceFlight = false;
  let playerFlightVelocity = null;
  // Keeps initial ascent radial even if camera-look input changes pitch.
  let jetpackLaunchAssist = 0;
  let boostButton=null,fireButton=null,digButton=null,equipmentReadout=null,aimReticle=null;
  const buggyWheels = [];
  const PLAYER_COLLISION_RADIUS = PLAYER_CAPSULE.radius;
  const BUGGY_COLLISION_RADIUS = 2.65;

  // Walk freely over the sampled heightfield. Elevation differences are not
  // obstacles: a two-metre explorer must not be stopped by arbitrary 45 cm
  // steps or by steep-but-traversable 45-80 degree terrain. Only a virtually
  // vertical face (89.5 degrees or steeper) is treated as an impassable wall.
