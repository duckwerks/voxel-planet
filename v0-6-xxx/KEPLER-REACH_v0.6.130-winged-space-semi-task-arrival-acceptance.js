// KEPLER REACH v0.6.130 — Winged Space Semi NPC Task Arrival Acceptance
// Run in the CyTube browser console while the Winged Space Semi is available.
// This is a test harness only; it does not modify the game runtime.

(async () => {
  "use strict";

  const VERSION = "0.6.130";
  const startedAt = new Date().toISOString();
  const startedMs = performance.now();
  const report = {
    schema: "kepler-winged-space-semi-task-arrival-acceptance/1",
    version: VERSION,
    startedAt,
    checks: {},
    results: {},
    errors: [],
    pass: false
  };

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (name, value, detail) => {
    report.checks[name] = !!value;
    if (detail !== undefined) report.results[name] = detail;
    if (!value) report.errors.push(name + " failed");
    return !!value;
  };

  let semi = null;
  let ownTaskId = null;

  try {
    const api = globalThis.KeplerReach;
    semi = api && api.vehicles && api.vehicles.wingedSpaceSemi;

    check("apiAvailable", !!semi);
    if (!semi) throw new Error("KeplerReach.vehicles.wingedSpaceSemi is unavailable.");

    const required = [
      "startTask", "taskObserve", "taskAcceptanceCheck",
      "taskReliabilityAcceptanceCheck", "previewRouteTarget"
    ];
    const missing = required.filter(name => typeof semi[name] !== "function");
    check("publicMethodsAvailable", missing.length === 0, { required, missing });
    if (missing.length) throw new Error("Required public task API methods are missing.");

    const contract = semi.taskAcceptanceCheck();
    const reliability = semi.taskReliabilityAcceptanceCheck();
    check("taskContractPassed", !!contract && contract.pass === true, contract);
    check("taskReliabilityContractPassed", !!reliability && reliability.pass === true, reliability);

    const beforeTask = semi.taskObserve();
    const beforeVehicle = beforeTask && beforeTask.vehicle;
    check("vehicleAvailable", !!beforeVehicle && beforeVehicle.available === true);
    check("vehicleOperational", !!beforeVehicle && beforeVehicle.operational === true);
    check("humanUnoccupied", !!contract && contract.humanOccupied === false);
    check("noActiveTask", !!beforeTask && beforeTask.active === false, beforeTask);
    check("routeIdle", !!beforeTask && beforeTask.route && beforeTask.route.active === false);

    if (report.errors.length) throw new Error("Preflight checks failed; no task was started.");

    const preview = semi.previewRouteTarget(8);
    check("targetPreviewAvailable", !!preview && preview.available === true, preview);
    if (!preview || preview.available !== true || !Array.isArray(preview.target)) {
      throw new Error("Could not obtain a safe nearby route target.");
    }

    const startPosition = beforeVehicle.worldPosition;
    check("startingPositionAvailable", Array.isArray(startPosition) && startPosition.length === 3, startPosition);
    if (!Array.isArray(startPosition) || startPosition.length !== 3) {
      throw new Error("Vehicle world position is unavailable.");
    }

    const start = semi.startTask(
      { destination: preview.target },
      {
        controller: "npc",
        by: "v0.6.130-arrival-acceptance",
        maxDurationMs: 45000,
        waypointRadius: 1.5
      }
    );
    check("taskAccepted", !!start && start.ok === true, start);
    if (!start || start.ok !== true) throw new Error("NPC task was not accepted.");

    ownTaskId = start.task && start.task.id;
    check("taskStartedRunning", !!start.task && start.task.active === true &&
      start.task.status === "running", start.task);

    const deadline = performance.now() + 50000;
    let latest = semi.taskObserve();
    while (performance.now() < deadline) {
      await sleep(250);
      latest = semi.taskObserve();
      if (!latest || latest.status !== "running" || latest.active !== true) break;
    }

    check("taskReachedArrived", !!latest && latest.status === "arrived" &&
      latest.active === false, latest);
    check("routeCompleted", !!latest && !!latest.route &&
      latest.route.completed === true && latest.route.active === false, latest && latest.route);
    check("taskHasNoError", !!latest && latest.error == null, latest && latest.error);
    check("intentReleased", !!latest && !!latest.vehicle &&
      latest.vehicle.active === false && latest.vehicle.controller == null, latest && latest.vehicle);
    check("taskHistoryRecorded", !!latest && Array.isArray(latest.history) &&
      latest.history.some(item => item.id === ownTaskId && item.status === "arrived"),
      latest && latest.history);

    const finalPosition = latest && latest.vehicle && latest.vehicle.worldPosition;
    const displacement = Array.isArray(finalPosition)
      ? Math.hypot(
          finalPosition[0] - startPosition[0],
          finalPosition[1] - startPosition[1],
          finalPosition[2] - startPosition[2]
        )
      : null;
    report.results.displacement = displacement;
    report.results.startPosition = startPosition;
    report.results.target = preview.target;
    report.results.finalPosition = finalPosition || null;
    check("vehicleDisplaced", Number.isFinite(displacement) && displacement > 1.0, displacement);

    const finalObservation = semi.taskObserve();
    check("vehicleRemainsOperational", !!finalObservation && !!finalObservation.vehicle &&
      finalObservation.vehicle.available === true &&
      finalObservation.vehicle.operational === true, finalObservation && finalObservation.vehicle);

  } catch (error) {
    report.errors.push(String(error && error.message || error));
  } finally {
    if (semi && ownTaskId) {
      try {
        const state = semi.taskObserve();
        if (state && state.active && state.id === ownTaskId) {
          semi.cancelTask({ controller: "npc" });
          report.results.cleanupCancelledOwnTask = true;
        }
      } catch (cleanupError) {
        report.errors.push("cleanup: " + String(cleanupError && cleanupError.message || cleanupError));
      }
    }

    report.finishedAt = new Date().toISOString();
    report.durationMs = Math.round(performance.now() - startedMs);
    report.pass = report.errors.length === 0 &&
      Object.values(report.checks).every(Boolean);

    console.log("KEPLER REACH v" + VERSION + " TASK ARRIVAL ACCEPTANCE", report);

    try {
      const blob = new Blob([JSON.stringify(report, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "kepler-v0.6.130-task-arrival-acceptance.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      report.results.reportDownloaded = true;
    } catch (downloadError) {
      console.warn("Automatic report download failed; report remains in the console output.", downloadError);
    }
  }

  return report;
})();
