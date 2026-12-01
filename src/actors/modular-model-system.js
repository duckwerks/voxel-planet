  // ============================================================
  // LOAD THREE.JS
  //
  // IMPORTANT:
  // Use the ES module build, not the old three.min.js file.
  // ============================================================

  async function loadThree() {
    const sources = [
      "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
      "https://unpkg.com/three@0.160.0/build/three.module.js",
      "https://esm.sh/three@0.160.0"
    ];
    const failures = [];
    for (let i = 0; i < sources.length; i++) {
      try {
        setStatus("LOADING THREE.JS // SOURCE " + (i + 1) + " OF " + sources.length);
        const module = await import(sources[i]);
        if (!module || !module.WebGLRenderer || !module.Scene) {
          throw new Error("Module did not expose the expected Three.js API.");
        }
        console.info("[Kepler Reach] Three.js loaded from", sources[i]);
        return module;
      } catch (error) {
        failures.push(sources[i] + " -> " + (error && error.message ? error.message : String(error)));
        console.warn("[Kepler Reach] Three.js source failed:", failures[failures.length - 1]);
      }
    }
    throw new Error("THREE.JS COULD NOT LOAD. Check CDN access / browser console. " + failures.join(" | "));
  }

  // ============================================================
  // MODULAR MODEL SYSTEM
  //
  // GLB/glTF assets are opt-in and loaded only when requested through
  // the public API. The loader is version-matched to Three.js r160.
  // Current procedural ships, rover and avatar remain untouched.
  // ============================================================

  async function getGLTFLoader() {
    if (!modularModels.loaderPromise) {
      modularModels.loaderPromise = (async () => {
        const module = await import(
          "https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js?deps=three@0.160.0"
        );
        if (!module || typeof module.GLTFLoader !== "function") {
          throw new Error("Three.js r160 GLTFLoader module is unavailable.");
        }
        return new module.GLTFLoader();
      })().catch(error => {
        modularModels.loaderPromise = null;
        throw error;
      });
    }
    return modularModels.loaderPromise;
  }

  function validModelId(value) {
    return typeof value === "string" &&
      /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(value);
  }

  function registerModularModel(id, specification) {
    if (!validModelId(id)) {
      throw new Error("Model ID must be 1-80 safe identifier characters.");
    }
    if (!specification || typeof specification !== "object") {
      throw new Error("A model specification is required.");
    }
    const url = String(specification.url || "");
    let parsed;
    try { parsed = new URL(url, window.location.href); }
    catch (_) { throw new Error("Model URL is invalid."); }
    if (parsed.protocol !== "https:") {
      throw new Error("External model assets must use HTTPS.");
    }
    const targetSize = Number(specification.targetSize || 1);
    if (!Number.isFinite(targetSize) || targetSize <= 0 || targetSize > 10000) {
      throw new Error("targetSize must be a positive value no greater than 10000.");
    }
    const record = Object.freeze({
      id,
      url: parsed.href,
      targetSize,
      center: specification.center !== false,
      rotation: Array.isArray(specification.rotation)
        ? specification.rotation.slice(0, 3).map(Number)
        : [0, 0, 0],
      license: String(specification.license || "unspecified").slice(0, 160),
      attribution: String(specification.attribution || "").slice(0, 240)
    });
    if (record.rotation.some(value => !Number.isFinite(value))) {
      throw new Error("Model rotation must contain finite radians.");
    }
    modularModels.registry.set(id, record);
    return { id, url: record.url, targetSize, registered: true };
  }

  function normalizeModularModel(source, specification) {
    const wrapper = new THREE.Group();
    wrapper.name = "KR_MODEL_" + specification.id;
    wrapper.userData.keplerReachModel = {
      id: specification.id,
      url: specification.url,
      license: specification.license,
      attribution: specification.attribution
    };

    source.name = source.name || specification.id + "_CONTENT";
    wrapper.add(source);

    // Compute dimensions in world space before applying the target scale.
    source.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(source);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const largest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(largest) || largest < 1e-6) {
      throw new Error("Model has no usable visible geometry.");
    }

    const scale = specification.targetSize / largest;
    source.scale.multiplyScalar(scale);
    if (specification.center) {
      source.position.x -= center.x * scale;
      source.position.y -= center.y * scale;
      source.position.z -= center.z * scale;
    }
    source.rotation.x += specification.rotation[0];
    source.rotation.y += specification.rotation[1];
    source.rotation.z += specification.rotation[2];
    source.updateMatrixWorld(true);

    wrapper.userData.normalization = {
      sourceSize: { x: size.x, y: size.y, z: size.z },
      appliedScale: scale,
      targetLargestDimension: specification.targetSize,
      centered: specification.center
    };
    modularModels.instances.add(wrapper);
    return wrapper;
  }

  function disposeModularModelObject(object) {
    if (!object) return;
    if (object.parent && typeof object.parent.remove === "function") object.parent.remove(object);
    if (typeof object.traverse === "function") {
      object.traverse(node => {
        if (node.geometry && typeof node.geometry.dispose === "function") node.geometry.dispose();
        if (node.material) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach(material => {
            if (material && typeof material.dispose === "function") material.dispose();
          });
        }
      });
    }
    modularModels.instances.delete(object);
  }

  async function loadModularModel(id, options = {}) {
    const specification = modularModels.registry.get(String(id));
    if (!specification) throw new Error("Unknown modular model: " + id);
    if (destroyed || !THREE) throw new Error("Kepler Reach is not ready.");

    let loadedScene = null;
    let loadedObject = null;
    try {
      const loader = await getGLTFLoader();
      const gltf = await loader.loadAsync(specification.url);
      loadedScene = gltf && gltf.scene;
      if (destroyed) throw new Error("Kepler Reach was closed during model loading.");
      if (!gltf || !gltf.scene) throw new Error("GLB/glTF file contains no scene.");
      loadedObject = normalizeModularModel(gltf.scene, specification);
      loadedObject.userData.animations = Array.isArray(gltf.animations) ? gltf.animations : [];
      if (options.parent && typeof options.parent.add === "function") options.parent.add(loadedObject);
      return {
        id: specification.id,
        object: loadedObject,
        animations: loadedObject.userData.animations.slice(),
        source: "gltf",
        fallback: false
      };
    } catch (error) {
      // Roll back any normalized object whose attachment failed. If
      // normalization itself failed, release the unwrapped GLTF scene.
      if (loadedObject) disposeModularModelObject(loadedObject);
      else if (loadedScene) disposeModularModelObject(loadedScene);
      loadedObject = null;
      console.warn("[Kepler Reach] Modular model load failed:", id, error);

      let fallback = null;
      if (!destroyed && typeof options.fallbackFactory === "function") {
        try {
          fallback = options.fallbackFactory(THREE);
          if (fallback && options.parent && typeof options.parent.add === "function") options.parent.add(fallback);
          if (fallback) modularModels.instances.add(fallback);
        } catch (fallbackError) {
          if (fallback) disposeModularModelObject(fallback);
          fallback = null;
          console.error("[Kepler Reach] Procedural model fallback failed:", fallbackError);
        }
      }
      if (fallback) {
        return {
          id: specification.id,
          object: fallback,
          animations: [],
          source: "procedural-fallback",
          fallback: true,
          error: String(error && error.message ? error.message : error)
        };
      }
      throw error;
    }
  }

  function createModelSocket(host, name, transform = {}) {
    if (!host || typeof host.add !== "function") {
      throw new Error("A Three.js Object3D host is required.");
    }
    if (!validModelId(name)) throw new Error("Socket name is invalid.");
    if (!host.userData) host.userData = {};
    if (!host.userData.krSockets) host.userData.krSockets = {};
    if (host.userData.krSockets[name]) return host.userData.krSockets[name];

    const socket = new THREE.Group();
    socket.name = "KR_SOCKET_" + name;
    const position = Array.isArray(transform.position) ? transform.position : [0, 0, 0];
    const rotation = Array.isArray(transform.rotation) ? transform.rotation : [0, 0, 0];
    const scale = Array.isArray(transform.scale) ? transform.scale : [1, 1, 1];
    if (![...position, ...rotation, ...scale].every(Number.isFinite)) {
      throw new Error("Socket transform values must be finite numbers.");
    }
    socket.position.set(position[0] || 0, position[1] || 0, position[2] || 0);
    socket.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
    socket.scale.set(scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1);
    socket.userData.socketName = name;
    host.userData.krSockets[name] = socket;
    host.add(socket);
    return socket;
  }

  function attachModelModule(host, socketName, moduleObject) {
    if (!moduleObject || typeof moduleObject !== "object" ||
        typeof moduleObject.traverse !== "function") {
      throw new Error("A Three.js Object3D module is required.");
    }
    const sockets = host && host.userData && host.userData.krSockets;
    const socket = sockets && sockets[socketName];
    if (!socket) throw new Error("Unknown attachment socket: " + socketName);

    const previous = socket.userData && socket.userData.krAttachedModule;
    if (previous === moduleObject) {
      if (moduleObject.parent !== socket) socket.add(moduleObject);
      return moduleObject;
    }

    // Attach first: if Three.js rejects the new object, the current module
    // remains in place. A socket owns one replaceable module, not a growing
    // collection of visual children.
    socket.add(moduleObject);
    if (!socket.userData) socket.userData = {};
    socket.userData.krAttachedModule = moduleObject;

    // Only dispose a previous module that is still owned by this socket.
    // Arbitrary Object3D inputs may have externally shared geometry/materials,
    // so those are detached but never resource-disposed here.
    if (previous && previous !== moduleObject && previous.parent === socket) {
      if (modularModels.instances.has(previous)) {
        disposeModularModelObject(previous);
      } else {
        socket.remove(previous);
      }
    }
    return moduleObject;
  }

  function listModularModels() {
    return Array.from(modularModels.registry.values()).map(model => ({
      id: model.id,
      url: model.url,
      targetSize: model.targetSize,
      license: model.license,
      attribution: model.attribution
    }));
  }

