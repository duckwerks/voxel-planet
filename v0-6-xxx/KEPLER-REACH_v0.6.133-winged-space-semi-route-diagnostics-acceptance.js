(async () => {
  "use strict";

  const startedAt = new Date().toISOString();
  const api = window.KeplerReach && window.KeplerReach.vehicles &&
    window.KeplerReach.vehicles.wingedSpaceSemi;
  const report = {
    schema: "kepler-winged-space-semi-route-diagnostics-acceptance/1",
    version: "0.6.133",
    startedAt,
    checks: {},
    results: {
      controllerRuns: [],
      ownershipProbe: null,
      runtimeFailureProbe: null,
      humanPriorityProbe: null,
      telemetry: null,
      errors: []
    },
    pass: false
  };

  const check = (name, value, detail) => {
    report.checks[name] = !!value;
    if (detail !== undefined) report.results[name] = detail;
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const distance3 = (a, b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const addScaled = (origin, direction, amount) => [
    origin[0]+direction[0]*amount,
    origin[1]+direction[1]*amount,
    origin[2]+direction[2]*amount
  ];

  const finish = () => {
    report.finishedAt = new Date().toISOString();
    report.durationMs = Date.parse(report.finishedAt)-Date.parse(startedAt);
    report.pass = Object.values(report.checks).every(Boolean) &&
      report.results.errors.length === 0;
    const blob = new Blob([JSON.stringify(report,null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href=url;
    anchor.download="kepler-v0.6.133-route-diagnostics-acceptance.json";
    document.body.appendChild(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
    console.log("KEPLER v0.6.133 ROUTE DIAGNOSTICS ACCEPTANCE",report);
    return report;
  };

  try {
    check("apiAvailable",!!api);
    if(!api)throw new Error("Winged Space Semi public API unavailable.");

    const methods=["startTask","taskObserve","cancelTask","taskAcceptanceCheck",
      "previewRouteTarget","observe","setIntent","stop","describe"];
    check("publicMethodsAvailable",methods.every(name=>typeof api[name]==="function"),methods);

    const contract=api.taskAcceptanceCheck();
    check("taskContractPassed",!!(contract&&contract.pass),contract);
    const description=api.describe();
    const controllers=["human","npc","script","llm-agent"];
    check("allFourControllersAdvertised",Array.isArray(description.taskControllers)&&
      controllers.every(name=>description.taskControllers.includes(name)),description.taskControllers);

    const initialTask=api.taskObserve();
    const initialVehicle=api.observe();
    check("vehicleAvailable",!!(initialVehicle&&initialVehicle.available));
    check("vehicleOperational",!!(initialVehicle&&initialVehicle.operational));
    check("humanUnoccupied",contract&&contract.humanOccupied===false);
    check("noActiveTask",!!(initialTask&&!initialTask.active),initialTask);
    check("routeIdle",!!(initialTask&&initialTask.route&&!initialTask.route.active),initialTask&&initialTask.route);
    if(!report.checks.publicMethodsAvailable||!report.checks.taskContractPassed||
       !report.checks.vehicleAvailable||!report.checks.vehicleOperational||
       !report.checks.humanUnoccupied||!report.checks.noActiveTask||!report.checks.routeIdle)
      throw new Error("Preconditions failed; no acceptance tasks were started.");

    const telemetryStart=initialVehicle.stats||{};
    check("diagnosticCountersAvailable",
      ["blockedProbeCalls","partialBlockedFrames","fullyBlockedFrames","unblockedFrames",
       "requestedWorldUnits","resolvedWorldUnits","translationWorldUnits"].every(k=>
        Number.isFinite(telemetryStart[k])),telemetryStart);

    // Ownership isolation and a real owner-cancellation terminal state.
    const ownershipPreview=api.previewRouteTarget(4.5);
    check("ownershipTargetAvailable",!!(ownershipPreview&&ownershipPreview.available&&
      Array.isArray(ownershipPreview.target)),ownershipPreview);
    const ownershipStart=api.startTask({destination:ownershipPreview.target},{
      controller:"npc",by:"v0.6.133-ownership-probe",maxDurationMs:30000,waypointRadius:1.5
    });
    check("ownershipProbeAccepted",!!(ownershipStart&&ownershipStart.ok),ownershipStart);
    const competing=api.startTask({destination:ownershipPreview.target},{
      controller:"llm-agent",by:"v0.6.133-competing-controller",maxDurationMs:30000
    });
    check("competingRemoteRejected",!!(competing&&!competing.ok&&
      competing.error==="TASK_OWNERSHIP_MISMATCH"),competing);
    const cancelled=api.cancelTask({controller:"npc"});
    const cancelledTerminal=api.taskObserve();
    check("ownerCanCancel",!!(cancelled&&cancelled.ok&&cancelled.task&&
      cancelled.task.status==="interrupted"&&cancelled.task.error==="cancelled-by-npc"),
      {cancelled,terminal:cancelledTerminal});
    check("cancelClearsIntent",!api.observe().active,api.observe());

    // Ordered three-waypoint runtime regression for every requester identity.
    for(const controller of controllers){
      const preview=api.previewRouteTarget(4.5);
      const valid=!!(preview&&preview.available&&Array.isArray(preview.from)&&
        Array.isArray(preview.forward)&&Array.isArray(preview.right));
      if(!valid){check(controller+"WaypointPreviewAvailable",false,preview);break;}
      const p1=addScaled(preview.from,preview.forward,4.5);
      const p2=addScaled(p1,preview.right,4.5);
      const p3=addScaled(p2,preview.forward,4.5);
      const before=api.observe();
      const start=api.startTask({waypoints:[p1,p2,p3]},{
        controller,by:"v0.6.133-multi-waypoint-"+controller,
        maxDurationMs:60000,waypointRadius:1.5
      });
      const run={controller,accepted:!!(start&&start.ok),start,progress:[],terminal:null,displacement:0};
      if(run.accepted){
        let maxReached=0;const deadline=Date.now()+62000;
        while(Date.now()<deadline){
          const observed=api.taskObserve();
          const reached=Number(observed&&observed.route&&observed.route.waypointsReached||0);
          if(reached>maxReached){
            maxReached=reached;
            run.progress.push({waypointsReached:reached,waypointIndex:observed.route.waypointIndex,
              observedAt:new Date().toISOString()});
          }
          if(!observed.active){run.terminal=observed;break;}
          await sleep(150);
        }
        if(!run.terminal){
          const observed=api.taskObserve();
          if(!observed.active)run.terminal=observed;
          else{run.timeoutSnapshot=observed;api.cancelTask({controller});run.terminal=api.taskObserve();}
        }
        const after=api.observe();
        if(before.worldPosition&&after.worldPosition)
          run.displacement=distance3(before.worldPosition,after.worldPosition);
      }
      run.arrived=!!(run.terminal&&run.terminal.status==="arrived"&&
        run.terminal.controller===controller&&run.terminal.error===null);
      run.routeCompleted=!!(run.terminal&&run.terminal.route&&run.terminal.route.completed);
      run.allWaypointsReached=!!(run.terminal&&run.terminal.route&&
        run.terminal.route.waypointsReached===3&&run.terminal.route.waypointIndex===3);
      run.progressOrdered=JSON.stringify(run.progress.map(x=>x.waypointsReached))==="[1,2,3]";
      run.intentReleased=!api.observe().active;
      run.vehicleOperational=!!api.observe().operational;
      report.results.controllerRuns.push(run);
      check(controller+"MultiWaypointTaskAccepted",run.accepted,start);
      check(controller+"WaypointsReachedInOrder",run.allWaypointsReached&&run.progressOrdered,run.progress);
      check(controller+"FinalArrivalPublished",run.arrived,run.terminal);
      check(controller+"RouteCompleted",run.routeCompleted);
      check(controller+"IntentReleased",run.intentReleased);
      check(controller+"VehicleOperational",run.vehicleOperational);
      if(!run.accepted||!run.arrived||!run.allWaypointsReached){
        if(api.taskObserve().active)api.cancelTask({controller});
        break;
      }
    }

    // Real runtime failure: a deliberately unreachable far waypoint with a
    // one-second route deadline must publish failed/route-timeout and clear intent.
    const failurePreview=api.previewRouteTarget(4.5);
    const farTarget=addScaled(failurePreview.from,failurePreview.forward,1000);
    const failureStart=api.startTask({waypoints:[farTarget]},{
      controller:"script",by:"v0.6.133-runtime-timeout-probe",
      maxDurationMs:1000,waypointRadius:1.5
    });
    let failureTerminal=null;
    if(failureStart&&failureStart.ok){
      const deadline=Date.now()+5000;
      while(Date.now()<deadline){
        const observed=api.taskObserve();
        if(!observed.active){failureTerminal=observed;break;}
        await sleep(100);
      }
      if(!failureTerminal&&api.taskObserve().active){
        api.cancelTask({controller:"script"});
        failureTerminal=api.taskObserve();
      }
    }
    const failureVehicle=api.observe();
    const failurePassed=!!(failureStart&&failureStart.ok&&failureTerminal&&
      failureTerminal.status==="failed"&&failureTerminal.error==="route-timeout"&&
      failureTerminal.route&&failureTerminal.route.error==="route-timeout");
    report.results.runtimeFailureProbe={start:failureStart,terminal:failureTerminal,
      vehicle:failureVehicle,intentReleased:!failureVehicle.active};
    check("runtimeTimeoutTaskStarted",!!(failureStart&&failureStart.ok),failureStart);
    check("runtimeTimeoutPublishesFailure",failurePassed,failureTerminal);
    check("runtimeFailureClearsIntent",!failureVehicle.active,failureVehicle);
    check("runtimeFailureLeavesVehicleOperational",!!failureVehicle.operational,failureVehicle);

    // Human priority still interrupts a live remote multi-waypoint task.
    const priorityPreview=api.previewRouteTarget(4.5);
    const priorityWaypoints=[
      priorityPreview.target,
      addScaled(priorityPreview.target,priorityPreview.right,4.5),
      addScaled(addScaled(priorityPreview.target,priorityPreview.right,4.5),priorityPreview.forward,4.5)
    ];
    const priorityStart=api.startTask({waypoints:priorityWaypoints},{
      controller:"script",by:"v0.6.133-human-priority-probe",
      maxDurationMs:30000,waypointRadius:1.5
    });
    let humanIntentResult=null,interrupted=null,humanStop=null;
    if(priorityStart&&priorityStart.ok){
      humanIntentResult=api.setIntent({forward:0,turn:0,strafe:0},{
        controller:"human",by:"v0.6.133-human-priority-probe",ttlMs:1000
      });
      interrupted=api.taskObserve();
      humanStop=api.stop({controller:"human"});
    }
    const finalVehicle=api.observe();
    const priorityPassed=!!(priorityStart&&priorityStart.ok&&humanIntentResult&&
      humanIntentResult.ok&&interrupted&&interrupted.status==="interrupted"&&
      interrupted.error==="manual-controller-took-control");
    report.results.humanPriorityProbe={start:priorityStart,humanIntent:humanIntentResult,
      interrupted,stop:humanStop,finalVehicle};
    check("humanPriorityTaskStarted",!!(priorityStart&&priorityStart.ok),priorityStart);
    check("humanIntentInterruptsTask",priorityPassed,interrupted);
    check("humanStopAccepted",!!(humanStop&&humanStop.ok),humanStop);
    check("finalIntentReleased",!!(finalVehicle&&!finalVehicle.active&&
      finalVehicle.controller===null&&finalVehicle.intent&&
      finalVehicle.intent.forward===0&&finalVehicle.intent.turn===0&&finalVehicle.intent.strafe===0),
      finalVehicle);
    check("finalVehicleOperational",!!(finalVehicle&&finalVehicle.operational),finalVehicle);

    // Validate the new counter relationships without requiring blocked frames
    // to be zero: a blocked probe is a hull sample, not necessarily a fully
    // blocked vehicle movement frame.
    const telemetryEnd=api.observe().stats||{};
    const delta={};
    for(const key of ["resolverFrames","resolverCalls","blockedFrames","blockedProbeCalls",
      "partialBlockedFrames","fullyBlockedFrames","unblockedFrames","boundaryFrames",
      "requestedWorldUnits","resolvedWorldUnits","translationWorldUnits","translationMeters"]){
      delta[key]=Number(telemetryEnd[key]||0)-Number(telemetryStart[key]||0);
    }
    const telemetryConsistent=
      delta.resolverCalls>=delta.resolverFrames*5&&
      delta.blockedProbeCalls>=delta.blockedFrames&&
      delta.blockedFrames===delta.partialBlockedFrames+delta.fullyBlockedFrames&&
      Math.abs(delta.translationWorldUnits-delta.resolvedWorldUnits)<1e-6&&
      Math.abs(delta.translationMeters-delta.translationWorldUnits)<1e-6&&
      delta.requestedWorldUnits>=0&&delta.resolvedWorldUnits>=0;
    report.results.telemetry={start:telemetryStart,end:telemetryEnd,delta,
      units:"world units; translationMeters is a retained legacy alias, not metres",
      blockedFrameMeaning:"at least one of five hull probes reported blocked; partial and fully blocked frames are distinguished"};
    check("telemetryCountersConsistent",telemetryConsistent,report.results.telemetry);
  } catch(error) {
    report.results.errors.push(String(error&&error.stack||error));
    try{
      const current=api&&api.taskObserve&&api.taskObserve();
      if(current&&current.active)api.cancelTask({controller:current.controller||"human"});
      if(api&&api.stop)api.stop({controller:"human"});
    }catch(cleanupError){
      report.results.errors.push("Cleanup: "+String(cleanupError&&cleanupError.stack||cleanupError));
    }
  }
  return finish();
})();