(async () => {
  "use strict";
  const startedAt = new Date().toISOString();
  const api = window.KeplerReach && window.KeplerReach.vehicles && window.KeplerReach.vehicles.wingedSpaceSemi;
  const report = {
    schema: "kepler-winged-space-semi-unified-task-acceptance/1",
    version: "0.6.131",
    startedAt,
    checks: {},
    results: { controllerRuns: [], errors: [] },
    pass: false
  };
  const check = (name, value, detail) => {
    report.checks[name] = !!value;
    if (detail !== undefined) report.results[name] = detail;
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const finish = () => {
    report.finishedAt = new Date().toISOString();
    report.durationMs = Date.parse(report.finishedAt) - Date.parse(startedAt);
    report.pass = Object.values(report.checks).every(Boolean) && report.results.errors.length === 0;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kepler-v0.6.131-unified-task-acceptance.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    console.log("KEPLER v0.6.131 UNIFIED TASK ACCEPTANCE", report);
    return report;
  };
  try {
    check("apiAvailable", !!api);
    if (!api) throw new Error("Winged Space Semi API unavailable.");
    const methods = ["startTask", "taskObserve", "cancelTask", "taskAcceptanceCheck", "previewRouteTarget", "observe", "setHumanOccupied"];
    check("publicMethodsAvailable", methods.every(name => typeof api[name] === "function"), methods);
    const contract = api.taskAcceptanceCheck();
    check("taskContractPassed", !!(contract && contract.pass), contract);
    const description = api.describe();
    check("allFourControllersAdvertised",
      Array.isArray(description.taskControllers) &&
      ["human", "npc", "script", "llm-agent"].every(name => description.taskControllers.includes(name)),
      description.taskControllers);
    const initial = api.taskObserve();
    const vehicle = api.observe();
    check("vehicleAvailable", !!(vehicle && vehicle.available));
    check("vehicleOperational", !!(vehicle && vehicle.operational));
    check("humanUnoccupied", !api.occupant() || api.occupant().controller !== "human");
    check("noActiveTask", !initial.active, initial);
    check("routeIdle", !initial.route.active, initial.route);
    if (!report.checks.vehicleAvailable || !report.checks.vehicleOperational ||
        !report.checks.humanUnoccupied || !report.checks.noActiveTask || !report.checks.routeIdle) {
      throw new Error("Preconditions failed; no task was started.");
    }

    // Prove remote ownership isolation while the first task is active.
    const firstTarget = api.previewRouteTarget(4.5);
    check("targetPreviewAvailable", !!(firstTarget && firstTarget.available && Array.isArray(firstTarget.target)));
    const first = api.startTask({ destination: firstTarget.target }, {
      controller: "npc", by: "v0.6.131-ownership-probe", maxDurationMs: 30000, waypointRadius: 1.5
    });
    check("npcTaskAccepted", !!(first && first.ok && first.task && first.task.controller === "npc"), first);
    const competing = api.startTask({ destination: firstTarget.target }, {
      controller: "llm-agent", by: "v0.6.131-competing-controller", maxDurationMs: 30000
    });
    check("competingRemoteRejected", !!(competing && !competing.ok &&
      competing.error === "TASK_OWNERSHIP_MISMATCH"), competing);
    const cancel = api.cancelTask({ controller: "npc" });
    check("ownerCanCancel", !!(cancel && cancel.ok && cancel.task && cancel.task.status === "interrupted"), cancel);
    check("cancelClearsIntent", !api.observe().active);

    // Exercise each controller identity through a real bounded route and arrival.
    for (const controller of ["human", "npc", "script", "llm-agent"]) {
      const preview = api.previewRouteTarget(4.5);
      const before = api.observe();
      const taskStart = api.startTask({ destination: preview.target }, {
        controller, by: "v0.6.131-acceptance-" + controller,
        maxDurationMs: 45000, waypointRadius: 1.5
      });
      const accepted = !!(taskStart && taskStart.ok && taskStart.task &&
        taskStart.task.active && taskStart.task.controller === controller);
      const run = { controller, accepted, start: taskStart || null, terminal: null, displacement: 0 };
      if (accepted) {
        const deadline = Date.now() + 47000;
        while (Date.now() < deadline) {
          const observed = api.taskObserve();
          if (!observed.active) { run.terminal = observed; break; }
          await sleep(250);
        }
        const after = api.observe();
        if (before.worldPosition && after.worldPosition) {
          const a = before.worldPosition, b = after.worldPosition;
          run.displacement = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
        }
      }
      run.arrived = !!(run.terminal && run.terminal.status === "arrived" &&
        run.terminal.controller === controller && run.terminal.error === null);
      run.routeCompleted = !!(run.terminal && run.terminal.route && run.terminal.route.completed);
      run.intentReleased = !api.observe().active;
      run.vehicleOperational = !!api.observe().operational;
      report.results.controllerRuns.push(run);
      check(controller + "TaskAccepted", accepted, taskStart);
      check(controller + "TaskArrived", run.arrived, run.terminal);
      check(controller + "RouteCompleted", run.routeCompleted);
      check(controller + "IntentReleased", run.intentReleased);
      check(controller + "VehicleOperational", run.vehicleOperational);
      if (!accepted || !run.arrived) {
        if (api.taskObserve().active) api.cancelTask({ controller });
        break;
      }
    }

    // Simulate human occupancy as a safety signal; it must interrupt any route
    // and block new tasks until occupancy is released.
    const p = api.previewRouteTarget(4.5);
    const safetyStart = api.startTask({ destination: p.target }, {
      controller: "script", by: "v0.6.131-human-priority-probe",
      maxDurationMs: 30000, waypointRadius: 1.5
    });
    let takeoverInterrupted = false, occupiedRejected = false;
    if (safetyStart && safetyStart.ok) {
      api.setHumanOccupied(true);
      const afterTakeover = api.taskObserve();
      takeoverInterrupted = afterTakeover.status === "interrupted" &&
        afterTakeover.error === "human-driver-priority";
      const blocked = api.startTask({ destination: p.target }, { controller: "llm-agent" });
      occupiedRejected = !!(blocked && !blocked.ok && blocked.error === "HUMAN_DRIVER_ACTIVE");
      api.setHumanOccupied(false);
    }
    check("humanOccupancyInterruptsTask", takeoverInterrupted);
    check("humanOccupancyBlocksRemoteTasks", occupiedRejected);
    check("finalIntentReleased", !api.observe().active);
    check("finalVehicleOperational", !!api.observe().operational);
  } catch (error) {
    report.results.errors.push(String(error && error.stack || error));
  }
  return finish();
})();