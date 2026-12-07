(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const ui = {
    levelNav: $("level-nav"),
    levelKicker: $("level-kicker"),
    levelName: $("level-name"),
    objective: $("level-objective"),
    timer: $("timer-readout"),
    status: $("status-readout"),
    mechanic: $("mechanic-readout"),
    selection: $("selection-readout"),
    note: $("field-note"),
    intro: $("intro-overlay"),
    introTitle: $("intro-title"),
    introDescription: $("intro-description"),
    pause: $("pause-overlay"),
    result: $("result-overlay"),
    resultKicker: $("result-kicker"),
    resultTitle: $("result-title"),
    resultMessage: $("result-message"),
    resultPrimary: $("result-primary"),
    start: $("start-button"),
    resume: $("resume-button"),
    restart: $("restart-button"),
    pauseButton: $("pause-button"),
    resultRestart: $("result-restart")
  };
  const W = canvas.width;
  const H = canvas.height;

  let levelIndex = 0;
  let level;
  let state = "intro";
  let elapsed = 0;
  let lastFrame = 0;
  let current = null;
  let switches = {};
  let lockedSwitch = null;
  let lastUsedSwitch = null;
  let lockUntil = 0;
  let nextEmp = Infinity;
  let selectedIndex = 0;
  let selectedNodeId = null;
  let reachedTargets = new Set();
  let liveEdges = new Set();
  let activeEdgeId = null;
  let particles = [];
  let toast = "";
  let toastUntil = 0;

  const nodeById = (id) => level.nodes.find((node) => node.id === id);
  const edgeById = (id) => level.edges.find((edge) => edge.id === id);
  const activeSwitches = () => level.nodes.filter((node) => node.choices);
  const getEdgePoints = (edge) => {
    const from = nodeById(edge.from);
    const to = nodeById(edge.to);
    return edge.via ? [from, { x: edge.via[0], y: edge.via[1] }, to] : [from, to];
  };

  function gateIsOpen(gate) {
    const cycle = ((elapsed + gate.offset) % gate.period + gate.period) % gate.period;
    return cycle < gate.open;
  }

  function gateProgress(gate) {
    return ((elapsed + gate.offset) % gate.period + gate.period) % gate.period;
  }

  function buildLevelNav() {
    ui.levelNav.replaceChildren();
    LEVELS.forEach((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "level-button";
      button.textContent = String(index + 1).padStart(2, "0");
      button.setAttribute("aria-label", `Level ${index + 1}: ${item.name}`);
      button.addEventListener("click", () => loadLevel(index, true));
      ui.levelNav.appendChild(button);
    });
  }

  function updateLevelNav() {
    [...ui.levelNav.children].forEach((button, index) => {
      button.classList.toggle("active", index === levelIndex);
      button.setAttribute("aria-current", index === levelIndex ? "step" : "false");
    });
  }

  function loadLevel(index, showIntro) {
    levelIndex = (index + LEVELS.length) % LEVELS.length;
    level = LEVELS[levelIndex];
    elapsed = 0;
    switches = Object.fromEntries(activeSwitches().map((node) => [node.id, node.initial || 0]));
    lockedSwitch = null;
    lastUsedSwitch = null;
    lockUntil = 0;
    nextEmp = level.emp ? level.emp.first : Infinity;
    selectedIndex = 0;
    selectedNodeId = activeSwitches()[0]?.id || null;
    reachedTargets = new Set();
    liveEdges = new Set();
    activeEdgeId = null;
    particles = [];
    current = null;
    state = showIntro ? "intro" : "ready";
    ui.levelKicker.textContent = `DELTA TRANSMISSION / LEVEL ${String(levelIndex + 1).padStart(2, "0")}`;
    ui.levelName.textContent = level.name;
    ui.objective.textContent = level.objective;
    ui.introTitle.innerHTML = `${level.name}<br><em>${levelIndex === 4 ? "all routes converge." : "the line is yours."}</em>`;
    ui.introDescription.textContent = level.intro;
    ui.note.textContent = level.note;
    ui.intro.classList.toggle("hidden", !showIntro);
    ui.pause.classList.add("hidden");
    ui.result.classList.add("hidden");
    ui.start.textContent = levelIndex === 0 ? "Energize line" : "Begin transmission";
    updateLevelNav();
    updateHud();
  }

  function begin() {
    if (state !== "intro" && state !== "ready") return;
    state = "playing";
    current = { edgeId: "feed", progress: 0 };
    activeEdgeId = "feed";
    ui.intro.classList.add("hidden");
    ui.note.textContent = level.note;
    showToast("CURRENT RELEASED", 1.8);
    updateHud();
  }

  function restart() {
    loadLevel(levelIndex, false);
    begin();
  }

  function pauseGame() {
    if (state === "playing") {
      state = "paused";
      ui.pause.classList.remove("hidden");
      updateHud();
    } else if (state === "paused") {
      state = "playing";
      ui.pause.classList.add("hidden");
      updateHud();
    }
  }

  function showToast(message, duration = 1.35) {
    toast = message;
    toastUntil = elapsed + duration;
  }

  function currentRouteFor(node) {
    if (!node.choices) return null;
    const rotorStep = node.rotor ? Math.floor((elapsed + node.rotor.offset) / node.rotor.period) : 0;
    const choiceIndex = ((switches[node.id] || 0) + rotorStep) % node.choices.length;
    return node.choices[choiceIndex];
  }

  function flipSwitch(nodeId) {
    const node = nodeById(nodeId);
    if (!node || !node.choices || state !== "playing") return;
    if (lockedSwitch === node.id && elapsed < lockUntil) {
      showToast(`${node.label} LOCKED BY EMP`);
      return;
    }
    switches[node.id] = ((switches[node.id] || 0) + 1) % node.choices.length;
    lastUsedSwitch = node.id;
    selectedNodeId = node.id;
    selectedIndex = activeSwitches().findIndex((item) => item.id === node.id);
    updateSelection();
    showToast(`${node.label} CONTACT FLIPPED`);
    updateHud();
  }

  function selectSwitch(direction) {
    const list = activeSwitches();
    if (!list.length) return;
    selectedIndex = (selectedIndex + direction + list.length) % list.length;
    selectedNodeId = list[selectedIndex].id;
    updateSelection();
  }

  function updateSelection() {
    if (!level || !selectedNodeId) {
      ui.selection.innerHTML = "SWITCH FOCUS <b>—</b>";
      return;
    }
    const node = nodeById(selectedNodeId);
    ui.selection.innerHTML = `SWITCH FOCUS <b>${node.label} · ${Number(switches[node.id]) + 1}/${node.choices.length}</b>`;
  }

  function enterEdge(edgeId) {
    const edge = edgeById(edgeId);
    if (!edge) {
      lose("The circuit ends at an unconnected channel.");
      return;
    }
    if (edge.blocked) {
      lose("Current entered a permanently silted channel.");
      return;
    }
    if (edge.gate && !gateIsOpen(edge.gate)) {
      lose("The current reached a closed floodgate.");
      return;
    }
    current = { edgeId, progress: 0 };
    activeEdgeId = edgeId;
  }

  function arriveAtNode(nodeId) {
    const node = nodeById(nodeId);
    liveEdges.add(activeEdgeId);
    if (node.type === "silt") {
      lose("Current entered a dead-end channel.");
      return;
    }
    if (node.type === "target") {
      reachedTargets.add(node.target);
      showToast(`RECEIVER ${node.target + 1} ENERGIZED`, 1.7);
      if (reachedTargets.size >= level.targets) {
        win();
        return;
      }
    }
    if (!node.choices) {
      const outgoing = level.edges.find((edge) => edge.from === nodeId);
      if (!outgoing) {
        lose("The current stalled in a channel with no outlet.");
        return;
      }
      enterEdge(outgoing.id);
      return;
    }
    const route = currentRouteFor(node);
    enterEdge(route);
  }

  function updateEmp() {
    if (!level.emp || elapsed < nextEmp) return;
    lockedSwitch = lastUsedSwitch;
    lockUntil = elapsed + level.emp.lock;
    if (lockedSwitch) showToast(`${nodeById(lockedSwitch).label} LOCKED · EMP SURGE`, 2);
    else showToast("EMP SURGE · NO CONTACT LOCKED", 2);
    nextEmp += level.emp.period;
  }

  function lose(message) {
    if (state !== "playing") return;
    state = "lost";
    ui.resultKicker.textContent = "TRANSMISSION INTERRUPTED";
    ui.resultTitle.textContent = "The line went dark.";
    ui.resultMessage.textContent = message;
    ui.resultPrimary.textContent = "Retry level ↗";
    ui.resultRestart.classList.add("hidden");
    ui.result.classList.remove("hidden");
    updateHud();
  }

  function win() {
    state = "won";
    const isFinal = levelIndex === LEVELS.length - 1;
    ui.resultKicker.textContent = isFinal ? "ALL RECEIVERS ONLINE" : "TRANSMISSION COMPLETE";
    ui.resultTitle.textContent = isFinal ? "The delta is alive." : "A clear run.";
    ui.resultMessage.textContent = isFinal
      ? "Every target is receiving current. The braided aqueduct hums as one connected circuit."
      : `All required receivers are live. ${level.name} is back in the current.`;
    ui.resultPrimary.textContent = isFinal ? "Play level one ↗" : "Next level ↗";
    ui.resultRestart.classList.remove("hidden");
    ui.result.classList.remove("hidden");
    updateHud();
  }

  function updateHud() {
    const remain = Math.max(0, level.duration - elapsed);
    const minutes = Math.floor(remain / 60);
    const seconds = Math.floor(remain % 60);
    ui.timer.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    ui.timer.style.color = remain < 10 ? "var(--coral)" : "";
    const status = state === "playing" ? "CURRENT MOVING" : state === "paused" ? "ON HOLD" : state === "won" ? "ALL TARGETS LIVE" : state === "lost" ? "LINE INTERRUPTED" : "STANDBY";
    ui.status.innerHTML = `<i></i> ${status}`;
    ui.status.style.color = state === "lost" ? "var(--coral)" : state === "paused" ? "var(--amber)" : "";
    if (lockedSwitch && elapsed >= lockUntil) lockedSwitch = null;
    updateSelection();

    const activeRotors = level.nodes.filter((node) => node.rotor);
    const gates = level.edges.filter((edge) => edge.gate);
    const gateClosed = gates.some((edge) => !gateIsOpen(edge.gate));
    const nearRotor = activeRotors.some((node) => {
      const cycle = ((elapsed + node.rotor.offset) % node.rotor.period + node.rotor.period) % node.rotor.period;
      return node.rotor.period - cycle <= .9;
    });
    const empWarning = level.emp && nextEmp - elapsed < 2;
    const label = level.emp && lockedSwitch && elapsed < lockUntil ? `EMP LOCK · ${nodeById(lockedSwitch).label}` : empWarning ? "EMP PULSE IMMINENT" : nearRotor ? "ROTOR TURN IMMINENT" : gateClosed ? "GATE CLOSED" : "NOMINAL";
    const color = level.emp && lockedSwitch && elapsed < lockUntil ? "var(--coral)" : empWarning || nearRotor ? "var(--amber)" : gateClosed ? "var(--amber)" : "";
    ui.mechanic.innerHTML = `CANAL PRESSURE <b>${label}</b>`;
    ui.mechanic.style.color = color || "";
    if (state === "playing" && remain <= 0) lose("The flow window expired before all receivers were reached.");
  }

  function update(dt) {
    if (state !== "playing") return;
    elapsed += dt;
    updateEmp();
    if (elapsed >= level.duration) {
      lose("The flow window expired before all receivers were reached.");
      return;
    }
    if (current?.edgeId) {
      const edge = edgeById(current.edgeId);
      if (edge.gate && !gateIsOpen(edge.gate)) {
        lose("The timed floodgate closed on the moving current.");
        return;
      }
      const points = getEdgePoints(edge);
      const length = pathLength(points);
      current.progress += (level.speed * dt) / length;
      if (current.progress >= 1) {
        const destination = edge.to;
        const finishedEdge = edge.id;
        current = { nodeId: destination };
        activeEdgeId = finishedEdge;
        arriveAtNode(destination);
      }
    }
    particles = particles.filter((particle) => particle.life > 0);
    for (const particle of particles) particle.life -= dt;
    if (Math.random() < dt * 5 && current?.edgeId) {
      const edge = edgeById(current.edgeId);
      particles.push({ edgeId: edge.id, progress: Math.max(0, current.progress - Math.random() * .16), life: .42 });
    }
    updateHud();
  }

  function pathLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    return length;
  }

  function pointOnPath(points, progress) {
    const lengths = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const length = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      lengths.push(length);
      total += length;
    }
    let remaining = Math.max(0, Math.min(1, progress)) * total;
    for (let i = 0; i < lengths.length; i++) {
      if (remaining <= lengths[i] || i === lengths.length - 1) {
        const t = lengths[i] === 0 ? 0 : remaining / lengths[i];
        return { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t };
      }
      remaining -= lengths[i];
    }
    return points[points.length - 1];
  }

  function drawBackground() {
    ctx.fillStyle = "#0a1d17";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(500, 300, 20, 500, 300, 530);
    glow.addColorStop(0, "rgba(35, 83, 58, .12)");
    glow.addColorStop(1, "rgba(5, 17, 13, .03)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = "rgba(132, 175, 143, .055)";
    ctx.lineWidth = 1;
    for (let x = 20; x < W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 20; y < H; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = "rgba(140, 191, 151, .08)";
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.ellipse(500, 300, 438, 245, -.04, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawEdge(edge) {
    const points = getEdgePoints(edge);
    const isLive = liveEdges.has(edge.id) || edge.id === activeEdgeId;
    const blocked = edge.blocked;
    const gateOpen = edge.gate ? gateIsOpen(edge.gate) : true;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.strokeStyle = isLive ? "#52cbb5" : blocked ? "#4c3b35" : "#27463a";
    ctx.lineWidth = isLive ? 5 : 3;
    ctx.setLineDash(blocked ? [7, 7] : []);
    ctx.stroke();
    if (isLive) {
      ctx.strokeStyle = "rgba(121, 255, 215, .28)";
      ctx.lineWidth = 12;
      ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (!blocked) drawArrows(points, isLive ? "#a5f4dd" : "#6b8978");
    if (edge.blocked) drawBlockMark(pointOnPath(points, .57));
    if (edge.gate) drawGate(edge, pointOnPath(points, .57), gateOpen);
    ctx.restore();
  }

  function drawArrows(points, color) {
    const p = pointOnPath(points, .53);
    const ahead = pointOnPath(points, .56);
    const angle = Math.atan2(ahead.y - p.y, ahead.x - p.x);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBlockMark(point) {
    ctx.save();
    ctx.fillStyle = "#0a1d17";
    ctx.strokeStyle = "#cb7f67";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(point.x, point.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#cb7f67";
    ctx.beginPath(); ctx.moveTo(point.x - 4, point.y - 4); ctx.lineTo(point.x + 4, point.y + 4);
    ctx.moveTo(point.x + 4, point.y - 4); ctx.lineTo(point.x - 4, point.y + 4); ctx.stroke();
    ctx.restore();
  }

  function drawGate(edge, point, open) {
    const cycle = gateProgress(edge.gate);
    const warning = open ? edge.gate.open - cycle < .9 : edge.gate.period - cycle < .9;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#0a1d17";
    ctx.strokeStyle = open ? (warning ? "#e9c271" : "#a8efb6") : "#d38468";
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -10, 20, 20); ctx.strokeRect(-10, -10, 20, 20);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
    if (!open) { ctx.moveTo(0, -6); ctx.lineTo(0, 6); }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = open ? (warning ? "#e9c271" : "#a8efb6") : "#c77e67";
    ctx.font = "8px 'DM Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(open ? (warning ? "CLOSING" : "OPEN") : (warning ? "OPENING" : "CLOSED"), point.x, point.y + 24);
    ctx.restore();
  }

  function drawNode(node) {
    const isSelected = node.id === selectedNodeId && state !== "intro";
    const isLocked = node.id === lockedSwitch && elapsed < lockUntil;
    const radius = node.choices ? 24 : node.type === "target" || node.type === "inlet" ? 19 : node.type === "silt" ? 17 : 12;
    ctx.save();
    if (node.choices) {
      const rotorStep = node.rotor ? Math.floor((elapsed + node.rotor.offset) / node.rotor.period) : 0;
      const activeChoice = ((switches[node.id] || 0) + rotorStep) % node.choices.length;
      const rotorCycle = node.rotor ? ((elapsed + node.rotor.offset) % node.rotor.period + node.rotor.period) % node.rotor.period : 0;
      const warning = node.rotor && node.rotor.period - rotorCycle < .9;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? "#b9f4bd" : isLocked ? "#ff8875" : warning ? "#e9bd73" : "#4d725d";
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.setLineDash(isSelected ? [] : [2, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#112c21";
      ctx.strokeStyle = isLocked ? "#ff8875" : "#a8efb6";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.translate(node.x, node.y);
      ctx.rotate(-Math.PI / 2 + (node.rotor ? rotorCycle / node.rotor.period * Math.PI * 2 : 0));
      ctx.strokeStyle = warning ? "#f2cd84" : "#a8efb6";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke();
      ctx.fillStyle = activeChoice === 0 ? "#a8efb6" : "#4c6957";
      ctx.beginPath(); ctx.arc(14, 0, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = activeChoice === 1 ? "#a8efb6" : "#4c6957";
      ctx.beginPath(); ctx.arc(-14, 0, 3, 0, Math.PI * 2); ctx.fill();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (isLocked) {
        ctx.strokeStyle = "#ff8875"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(node.x, node.y, radius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, lockUntil - elapsed) / (level.emp?.lock || 1)); ctx.stroke();
      }
    } else if (node.type === "target") {
      const lit = reachedTargets.has(node.target);
      ctx.strokeStyle = lit ? "#a8efb6" : "#55745f";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(node.x, node.y, radius + 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = lit ? "#a8efb6" : "#11291f"; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(node.x, node.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = lit ? "#0a1d17" : "#75947d"; ctx.fill();
      if (lit) { ctx.shadowColor = "#a8efb6"; ctx.shadowBlur = 18; ctx.fill(); }
    } else if (node.type === "inlet") {
      ctx.fillStyle = "#14382b"; ctx.strokeStyle = "#69d5bc"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#a8efb6"; ctx.beginPath(); ctx.arc(node.x, node.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#a8efb6"; ctx.font = "bold 8px 'DM Mono', monospace"; ctx.textAlign = "center";
      ctx.fillText("IN", node.x, node.y + 3);
    } else if (node.type === "silt") {
      ctx.fillStyle = "#2b211b"; ctx.strokeStyle = "#855a49"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(node.x, node.y - radius); ctx.lineTo(node.x + radius, node.y); ctx.lineTo(node.x, node.y + radius); ctx.lineTo(node.x - radius, node.y); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#bd7863"; ctx.beginPath(); ctx.moveTo(node.x - 5, node.y - 5); ctx.lineTo(node.x + 5, node.y + 5); ctx.moveTo(node.x + 5, node.y - 5); ctx.lineTo(node.x - 5, node.y + 5); ctx.stroke();
    } else {
      ctx.fillStyle = "#12271f"; ctx.strokeStyle = node.type === "gate-node" ? "#a8efb6" : "#587363"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(node.x, node.y, 3, 0, Math.PI * 2); ctx.fillStyle = "#8baa91"; ctx.fill();
    }
    if (node.label && node.type !== "inlet") {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.textAlign = "center";
      ctx.font = `${node.choices ? "9" : "8"}px 'DM Mono', monospace`;
      ctx.fillStyle = node.type === "silt" ? "#a57966" : node.type === "target" && reachedTargets.has(node.target) ? "#c8f3c7" : "#809989";
      ctx.fillText(node.label, node.x, node.y + radius + (node.choices ? 20 : 19));
      if (node.choices && node.rotor) {
        const cycle = ((elapsed + node.rotor.offset) % node.rotor.period + node.rotor.period) % node.rotor.period;
        const warning = node.rotor.period - cycle < .9;
        ctx.fillStyle = warning ? "#edc476" : "#526e5d";
        ctx.fillText(warning ? "TURN SOON" : "ROTOR", node.x, node.y - radius - 12);
      }
      if (isLocked) {
        ctx.fillStyle = "#ff8875";
        ctx.fillText(`LOCK ${Math.ceil(lockUntil - elapsed)}s`, node.x, node.y - radius - 12);
      }
    }
    ctx.restore();
  }

  function drawCurrent() {
    for (const particle of particles) {
      const edge = edgeById(particle.edgeId);
      if (!edge) continue;
      const point = pointOnPath(getEdgePoints(edge), particle.progress);
      ctx.fillStyle = `rgba(152, 255, 218, ${Math.min(.6, particle.life * 1.5)})`;
      ctx.beginPath(); ctx.arc(point.x, point.y, 2, 0, Math.PI * 2); ctx.fill();
    }
    if (current?.edgeId) {
      const edge = edgeById(current.edgeId);
      const point = pointOnPath(getEdgePoints(edge), current.progress);
      ctx.save();
      ctx.shadowColor = "#7fffe2";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#d5ffe8";
      ctx.beginPath(); ctx.arc(point.x, point.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#65e4ca";
      ctx.beginPath(); ctx.arc(point.x, point.y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawOverlayInfo() {
    if (toast && elapsed < toastUntil && state === "playing") {
      ctx.save();
      ctx.font = "10px 'DM Mono', monospace";
      const width = ctx.measureText(toast).width + 30;
      ctx.fillStyle = "rgba(8, 25, 18, .92)";
      ctx.strokeStyle = "#557d61";
      ctx.fillRect(W / 2 - width / 2, 34, width, 31);
      ctx.strokeRect(W / 2 - width / 2, 34, width, 31);
      ctx.fillStyle = "#c5efc5";
      ctx.textAlign = "center";
      ctx.fillText(toast, W / 2, 54);
      ctx.restore();
    }
    if (level.emp && state === "playing") {
      const distance = Math.max(0, nextEmp - elapsed);
      const x = W - 44;
      const y = H - 55;
      ctx.save();
      ctx.fillStyle = "#789083";
      ctx.font = "8px 'DM Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText("NEXT EMP", x, y - 11);
      ctx.textAlign = "center";
      ctx.fillStyle = distance < 2 ? "#e9bd73" : "#bad1bd";
      ctx.font = "11px 'DM Mono', monospace";
      ctx.fillText(distance.toFixed(1) + "s", x, y + 5);
      ctx.restore();
    }
  }

  function draw() {
    drawBackground();
    if (!level) return;
    for (const edge of level.edges) drawEdge(edge);
    for (const node of level.nodes) drawNode(node);
    drawCurrent();
    drawOverlayInfo();
  }

  function frame(timestamp) {
    const dt = lastFrame ? Math.min((timestamp - lastFrame) / 1000, .05) : 0;
    lastFrame = timestamp;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
  }

  canvas.addEventListener("pointerdown", (event) => {
    const point = pointerPosition(event);
    const hit = activeSwitches().find((node) => Math.hypot(node.x - point.x, node.y - point.y) < 34);
    if (hit) {
      selectedNodeId = hit.id;
      selectedIndex = activeSwitches().findIndex((node) => node.id === hit.id);
      if (state === "intro" || state === "ready") begin();
      flipSwitch(hit.id);
    }
  });

  window.addEventListener("keydown", (event) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter", "Escape"].includes(event.key)) event.preventDefault();
    if (event.key === "r" || event.key === "R") {
      restart();
      return;
    }
    if (event.key === "Escape") {
      if (state === "intro" || state === "ready") return;
      if (state === "playing" || state === "paused") pauseGame();
      return;
    }
    if (state === "intro") {
      if (event.key === "Enter" || event.key === " ") begin();
      return;
    }
    if (state !== "playing") {
      if (state === "won" && (event.key === "Enter" || event.key === " ")) ui.resultPrimary.click();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowDown") selectSwitch(1);
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") selectSwitch(-1);
    if (event.key === "Enter" || event.key === " ") flipSwitch(selectedNodeId);
  });

  ui.start.addEventListener("click", begin);
  ui.resume.addEventListener("click", pauseGame);
  ui.restart.addEventListener("click", restart);
  ui.resultRestart.addEventListener("click", restart);
  ui.pauseButton.addEventListener("click", pauseGame);
  ui.resultPrimary.addEventListener("click", () => {
    if (state === "won") loadLevel((levelIndex + 1) % LEVELS.length, true);
    else restart();
  });

  buildLevelNav();
  loadLevel(0, true);
  updateSelection();
  requestAnimationFrame(frame);
})();
