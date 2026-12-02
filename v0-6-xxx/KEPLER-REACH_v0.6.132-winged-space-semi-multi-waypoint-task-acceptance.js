(async () => {
  "use strict";

  const startedAt = new Date().toISOString();
  const api = window.KeplerReach && window.KeplerReach.vehicles &&
    window.KeplerReach.vehicles.wingedSpaceSemi;
  const report = {
    schema: "kepler-winged-space-semi-multi-waypoint-task-acceptance/1",
    version: "0.6.132",
    startedAt,
    checks: {},
    results: {
      controllerRuns: [],
      ownershipProbe: null,
      humanPriorityProbe: null,
      errors: []
    },
    pass: false
  };

  const check = (name, value, detail) => {
    report.checks[name] = !!value;
    if (detail !== undefined) report.results[name] = detail;
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const distance3 = (a, b) => Math.hypot(
    a[0] - b[0], a[1] - b[1], a[2] - b[2]
  );
  const addScaled = (origin, direction, amount) => [
    origin[0] + direction[0] * amount,
    origin[1] + direction[1] * amount,
    origin[2] + direction[2] * amount
  ];

  const finish = () => {
    report.finishedAt = new Date().toISOString();
    report.durationMs = Date.parse(report.finishedAt) - Date.parse(startedAt);
    report.pass = Object.values(report.checks).every(Boolean) &&
      report.results.errors.length === 0;

    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "kepler-v0.6.132-multi-waypoint-task-acceptance.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    console.log("KEPLER v0.6.132 MULTI-WAYPOINT TASK ACCEPTANCE", report);
    return report;
  };

  try {
    check("apiAvailable", !!api);
    if (!api) throw new Error("Winged Space Semi public API unavailable.");

    const methods = [
      "startTask", "taskObserve", "cancelTask", "taskAcceptanceCheck",
      "previewRouteTarget", "observe", "setIntent", "stop", "describe"
    ];
    check("publicMethodsAvailable",
      methods.every(name => typeof api[name] === "function"), methods);

    const contract = api.taskAcceptanceCheck();
    check("taskContractPassed", !!(contract && contract.pass), contract);

    const description = api.describe();
    const expectedControllers = ["human", "npc", "script", "llm-agent"];
    check("allFourControllersAdvertised",
      Array.isArray(description.taskControllers) &&
      expectedControllers.every(name => description.taskControllers.includes(name)),
      description.taskControllers);

    const initialTask = api.taskObserve();
    const initialVehicle = api.observe();
    check("vehicleAvailable", !!(initialVehicle && initialVehicle.available));
    check("vehicleOperational", !!(initialVehicle && initialVehicle.operational));
    check("humanUnoccupied", contract && contract.humanOccupied === false);
    check("noActiveTask", !!(initialTask && !initialTask.active), initialTask);
    check("routeIdle", !!(initialTask && initialTask.route && !initialTask.route.active),
      initialTask && initialTask.route);

    if (!report.checks.publicMethodsAvailable ||
        !report.checks.taskContractPassed ||
        !report.checks.vehicleAvailable ||
        !report.checks.vehicleOperational ||
        !report.checks.humanUnoccupied ||
        !report.checks.noActiveTask ||
        !report.checks.routeIdle) {
      throw new Error("Preconditions failed; no acceptance tasks were started.");
    }

    // Ownership isolation: a second remote identity must not take over an
    // active task, and the current owner must be able to cancel it.
    const ownershipPreview = api.previewRouteTarget(4.5);
    check("ownershipTargetAvailable",
      !!(ownershipPreview && ownershipPreview.available &&
        Array.isArray(ownershipPreview.target)));

    const ownershipStart = api.startTask(
      { destination: ownershipPreview.target },
      {
        controller: "npc",
        by: "v0.6.132-ownership-probe",
        maxDurationMs: 30000,
        waypointRadius: 1.5
      }
    );
    check("ownershipProbeAccepted",
      !!(ownershipStart && ownershipStart.ok && ownershipStart.task &&
        ownershipStart.task.controller === "npc"),
      ownershipStart);

    const competing = api.startTask(
      { destination: ownershipPreview.target },
      {
        controller: "llm-agent",
        by: "v0.6.132-competing-controller",
        maxDurationMs: 30000
      }
    );
    check("competingRemoteRejected",
      !!(competing && !competing.ok &&
        competing.error === "TASK_OWNERSHIP_MISMATCH"),
      competing);

    const cancelled = api.cancelTask({ controller: "npc" });
    const afterCancel = api.taskObserve();
    const ownershipCleanup = !api.observe().active;
    report.results.ownershipProbe = {
      start: ownershipStart,
      competing,
      cancel: cancelled,
      terminal: afterCancel,
      intentReleased: ownershipCleanup
    };
    check("ownerCanCancel",
      !!(cancelled && cancelled.ok && cancelled.task &&
        cancelled.task.status === "interrupted"), cancelled);
    check("cancelClearsIntent", ownershipCleanup);

    // Exercise an actual three-waypoint task for every requester identity.
    // The second leg is lateral, so the route must turn and continue in order.
    for (const controller of expectedControllers) {
      const preview = api.previewRouteTarget(4.5);
      const validPreview = !!(preview && preview.available &&
        Array.isArray(preview.from) && Array.isArray(preview.forward) &&
        Array.isArray(preview.right));
      if (!validPreview) {
        check(controller + "WaypointPreviewAvailable", false, preview);
        break;
      }

      const p1 = addScaled(preview.from, preview.forward, 4.5);
      const p2 = addScaled(p1, preview.right, 4.5);
      const p3 = addScaled(p2, preview.forward, 4.5);
      const waypoints = [p1, p2, p3];

      const before = api.observe();
      const start = api.startTask(
        { waypoints },
        {
          controller,
          by: "v0.6.132-multi-waypoint-" + controller,
          maxDurationMs: 60000,
          waypointRadius: 1.5
        }
      );

      const accepted = !!(start && start.ok && start.task &&
        start.task.active && start.task.controller === controller &&
        start.task.route && start.task.route.waypointCount === 3);

      const run = {
        controller,
        waypoints,
        accepted,
        start: start || null,
        progress: [],
        maxWaypointsReached: 0,
        terminal: null,
        displacement: 0
      };

      if (accepted) {
        const deadline = Date.now() + 62000;
        while (Date.now() < deadline) {
          const observed = api.taskObserve();
          const reached = Number(observed && observed.route &&
            observed.route.waypointsReached || 0);

          if (reached > run.maxWaypointsReached) {
            run.maxWaypointsReached = reached;
            run.progress.push({
              waypointsReached: reached,
              waypointIndex: observed.route.waypointIndex,
              observedAt: new Date().toISOString()
            });
          }

          if (!observed.active) {
            run.terminal = observed;
            break;
          }
          await sleep(150);
        }

        if (!run.terminal) {
          const observed = api.taskObserve();
          if (!observed.active) run.terminal = observed;
          else {
            run.timeoutSnapshot = observed;
            api.cancelTask({ controller });
            run.terminal = api.taskObserve();
          }
        }

        const after = api.observe();
        if (before.worldPosition && after.worldPosition) {
          run.displacement = distance3(before.worldPosition, after.worldPosition);
        }
      }

      run.arrived = !!(run.terminal &&
        run.terminal.status === "arrived" &&
        run.terminal.controller === controller &&
        run.terminal.error === null);
      run.routeCompleted = !!(run.terminal &&
        run.terminal.route &&
        run.terminal.route.completed);
      run.waypointCountCorrect = !!(run.terminal &&
        run.terminal.route &&
        run.terminal.route.waypointCount === 3);
      run.allWaypointsReached = !!(run.terminal &&
        run.terminal.route &&
        run.terminal.route.waypointsReached === 3);
      run.progressOrdered = run.progress.every((entry, index, list) =>
        index === 0 || entry.waypointsReached > list[index - 1].waypointsReached);
      run.intentReleased = !api.observe().active;
      run.vehicleOperational = !!api.observe().operational;

      report.results.controllerRuns.push(run);
      check(controller + "MultiWaypointTaskAccepted", accepted, start);
      check(controller + "WaypointsReachedInOrder",
        run.allWaypointsReached && run.progressOrdered, run.progress);
      check(controller + "FinalArrivalPublished", run.arrived, run.terminal);
      check(controller + "RouteCompleted", run.routeCompleted);
      check(controller + "ThreeWaypointsReported", run.waypointCountCorrect);
      check(controller + "IntentReleased", run.intentReleased);
      check(controller + "VehicleOperational", run.vehicleOperational);

      if (!accepted || !run.arrived || !run.allWaypointsReached) {
        if (api.taskObserve().active) api.cancelTask({ controller });
        break;
      }
    }

    // Human movement intent must interrupt a remote multi-waypoint task.
    const priorityPreview = api.previewRouteTarget(4.5);
    const priorityWaypoints = [
      priorityPreview.target,
      addScaled(priorityPreview.target, priorityPreview.right, 4.5),
      addScaled(
        addScaled(priorityPreview.target, priorityPreview.right, 4.5),
        priorityPreview.forward,
        4.5
      )
    ];
    const priorityStart = api.startTask(
      { waypoints: priorityWaypoints },
      {
        controller: "script",
        by: "v0.6.132-human-priority-probe",
        maxDurationMs: 30000,
        waypointRadius: 1.5
      }
    );

    let humanIntentResult = null;
    let interrupted = null;
    let humanStop = null;

    if (priorityStart && priorityStart.ok) {
      humanIntentResult = api.setIntent(
        { forward: 0, turn: 0, strafe: 0 },
        {
          controller: "human",
          by: "v0.6.132-human-priority-probe",
          ttlMs: 1000
        }
      );
      interrupted = api.taskObserve();
      humanStop = api.stop({ controller: "human" });
    }

    const finalVehicle = api.observe();
    const priorityPassed = !!(
      priorityStart && priorityStart.ok &&
      humanIntentResult && humanIntentResult.ok &&
      interrupted && interrupted.status === "interrupted" &&
      interrupted.error === "manual-controller-took-control"
    );

    report.results.humanPriorityProbe = {
      start: priorityStart,
      humanIntent: humanIntentResult,
      interrupted,
      stop: humanStop,
      finalVehicle
    };
    check("humanPriorityTaskStarted", !!(priorityStart && priorityStart.ok),
      priorityStart);
    check("humanIntentInterruptsTask", priorityPassed, interrupted);
    check("humanStopAccepted", !!(humanStop && humanStop.ok), humanStop);
    check("finalIntentReleased",
      !!(finalVehicle && !finalVehicle.active &&
        finalVehicle.controller === null &&
        finalVehicle.intent &&
        finalVehicle.intent.forward === 0 &&
        finalVehicle.intent.turn === 0 &&
        finalVehicle.intent.strafe === 0),
      finalVehicle);
    check("finalVehicleOperational",
      !!(finalVehicle && finalVehicle.operational), finalVehicle);

  } catch (error) {
    report.results.errors.push(String(error && error.stack || error));
    try {
      const current = api && api.taskObserve && api.taskObserve();
      if (current && current.active) {
        api.cancelTask({ controller: current.controller || "human" });
      }
      if (api && api.stop) api.stop({ controller: "human" });
    } catch (cleanupError) {
      report.results.errors.push("Cleanup: " +
        String(cleanupError && cleanupError.stack || cleanupError));
    }
  }

  return finish();
})();