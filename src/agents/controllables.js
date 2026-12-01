  // Compatibility functions preserve the existing public and frame-loop contracts.
  function activeControllable() { return ControllableRegistryService.active(); }
  function registerControllable(spec) { return ControllableRegistryService.register(spec); }
  function runControllables(delta) { return ControllableRegistryService.run(delta); }

  // ------------------------------------------------------------
