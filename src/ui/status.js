  // STATUS / ERROR DISPLAY
  // ============================================================

  const statusPanel = document.createElement("div");

  Object.assign(statusPanel.style, {
    display: "none",
    position: "absolute",
    bottom: "178px",
    left: "50%",
    transform: "translateX(-50%)",
    width: "min(560px, calc(100% - 32px))",
    boxSizing: "border-box",
    padding: "6px 10px",
    border: "1px solid rgba(126,164,177,.38)",
    borderRadius: "5px",
    background: "rgba(5,14,24,.68)",
    textAlign: "center",
    zIndex: "70",
    color: "#a9c5d9",
    fontSize: "10px",
    lineHeight: "1.35",
    pointerEvents: "none",
    textShadow: "0 2px 5px #000"
  });

  statusPanel.textContent = "INITIALIZING KEPLER REACH";

  root.appendChild(statusPanel);

  let statusTimer = 0;
  // v0.4.06: bounded event log + de-duplication. HUD messages that repeat every frame
  // (e.g. "WALK OUT TO THE SPACE DOCK TO LAUNCH") are logged once and no longer spam the console.
  const statusLog = [];
  let lastStatusMessage = "", lastStatusAt = 0;
  const frameFaults = [];
  function landingBodyName(body) {
    return body === "port" ? "L'ASTROLABE" : body === "moon" ? "LUNA" : body === "solar" ? "SOLAR COMMONS" : body === "last" ? "THE LAST STOP" : "HAVEN";
  }
  function setStatus(message, error = false) {
    const nowMs = performance.now();
    const repeat = message === lastStatusMessage && nowMs - lastStatusAt < 2500;
    lastStatusAt = nowMs;
    if (!repeat) {
      lastStatusMessage = message;
      statusLog.push({ t: Math.round(nowMs / 100) / 10, message: String(message), error: !!error });
      if (statusLog.length > 40) statusLog.shift();
    }
    if (statusPanel.textContent !== message) statusPanel.textContent = message;
    statusPanel.style.color = error ? "#ff7777" : "#a9c5d9";
    statusPanel.style.display = "block";
    if (statusTimer) clearTimeout(statusTimer);
    if (!error) {
      statusTimer = setTimeout(() => { statusPanel.style.display = "none"; }, 4200);
    }
    const hudStatus = document.getElementById("kr-status");
    if (hudStatus && hudStatus.textContent !== message) hudStatus.textContent = message;
    if (!repeat) console[error ? "error" : "log"]("[Kepler Reach]", message);
  }

