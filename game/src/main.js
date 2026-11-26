// EMBERWING v2 — main.js
// The game loop: states (menu / flying / debrief), HUD updates, camera
// modes, pause/mute/reset, and the render clock. Everything the player
// sees on screen is driven from here.
(function (global) {
  "use strict";

  var CFG = global.EMBER_CONFIG;

  var G = {
    state: "menu",           // menu | flying | debrief
    plane: null,
    mission: null,
    input: null,
    audio: null,
    renderer: null,
    particles: [],
    score: 0,
    time: 0,
    flash: "",
    flashT: 0,
    cameraMode: "chase",    // chase | close | far
    menuSelected: 1,
    menuAngle: 0.6,
    propAngle: 0,
    frozen: false,          // shot mode: hold the composed state
    shotMode: null,
    result: null,
    debriefLines: [],
    paused: false
  };

  // ---- DOM helpers ----
  function el(id) { return document.getElementById(id); }
  function show(id, on) { el(id).style.display = on ? "" : "none"; }

  function buildMenuCards() {
    var wrap = el("menu-cards");
    wrap.innerHTML = "";
    CFG.missions.forEach(function (m) {
      var card = document.createElement("div");
      card.className = "card" + (m.id === G.menuSelected ? " sel" : "");
      card.id = "card-" + m.id;
      var goals = m.goals.map(function (g) { return "&cir; " + g; }).join("<br>");
      card.innerHTML = '<div class="cnum">MISSION ' + m.id + ' &middot; ' + m.tag + '</div>'
        + '<div class="cname">' + m.name + '</div>'
        + '<div class="cbrief">' + m.brief + '</div>'
        + '<div class="cgoals">' + goals + '</div>'
        + '<div class="ckey">' + (m.id === G.menuSelected ? "&#9654; PRESS ENTER OR CLICK TO FLY" : "PRESS " + m.id + " TO SELECT") + '</div>';
      card.addEventListener("click", function () {
        if (m.id === G.menuSelected) startMission(m.id);
        else { G.menuSelected = m.id; buildMenuCards(); }
      });
      wrap.appendChild(card);
    });
  }

  // ---- mission flow ----
  function startMission(id) {
    G.mission = global.EMBER_MISSIONS.freshMission(id);
    G.plane = global.EMBER_PHYSICS.freshPlane(id);
    G.particles = [];
    G.score = 0;
    G.time = 0;
    G.flash = "";
    G.flashT = 0;
    G.result = null;
    G.debriefLines = [];
    G.frozen = false;
    G.shotMode = null;
    G.paused = false;
    G.state = "flying";
    show("menu", false);
    show("debrief", false);
    show("hud-left", true);
    show("hud-mid", true);
    show("hud-right", true);
    buildMenuCards();
  }

  function toMenu() {
    G.state = "menu";
    G.plane = null;
    G.mission = null;
    G.particles = [];
    G.score = 0;
    G.time = 0;
    G.frozen = false;
    G.shotMode = null;
    G.paused = false;
    show("menu", true);
    show("debrief", false);
    show("hud-left", false);
    show("hud-mid", false);
    show("hud-right", false);
    show("paused", false);
    buildMenuCards();
  }

  function showDebrief() {
    var ok = G.result === "success";
    el("debrief-result").textContent = ok ? "SORTIE COMPLETE"
      : G.result === "crashed" ? "SHE WENT DOWN" : "SORTIE FAILED";
    el("debrief-result").style.color = ok ? "#7ee081" : "#ff453a";
    el("debrief-lines").innerHTML = G.debriefLines.join("<br>");
    el("debrief-score").textContent = "SCORE " + G.score;
    show("debrief", true);
  }

  // ---- HUD ----
  function fmtTime(t) {
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function pad3(n) {
    n = Math.round(n);
    return (n < 10 ? "00" : n < 100 ? "0" : "") + n;
  }

  function updateHud() {
    var p = G.plane;
    if (!p) return;
    var kt = p.speed * 1.944;
    var ft = p.y * 3.281;
    var hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    el("hud-spd").textContent = Math.round(kt);
    el("hud-alt").textContent = Math.round(ft);
    el("hud-hdg").textContent = pad3(hdg);
    var vsi = Math.round(p.vspeed * 196.85);
    el("hud-vsi").textContent = (vsi >= 0 ? "+" : "") + vsi + " fpm";
    el("hud-thr").textContent = Math.round(p.throttle * 100) + "%";
    el("hud-flaps").textContent = p.flaps ? "\u25BC" : "\u2014";
    el("hud-time").textContent = fmtTime(G.time);
    el("hud-score").textContent = G.score;
    if (G.mission) {
      el("hud-mission").textContent = G.mission.def.name + " \u00B7 " + G.mission.def.tag;
      var html = "";
      G.mission.objectives.forEach(function (o) {
        html += '<div class="' + (o.done ? "done" : "") + '">'
          + (o.done ? "\u2713 " : "\u25CB ") + o.text + "</div>";
      });
      el("hud-objectives").innerHTML = html;
    }
    var fuel = Math.max(0, Math.round(p.fuel * 100));
    var water = Math.round(p.water * 100);
    var frame = Math.max(0, Math.round((1 - p.damage) * 100));
    el("hud-fuel-pct").textContent = fuel + "%";
    el("hud-water-pct").textContent = water + "%";
    el("hud-frame-pct").textContent = frame + "%";
    el("bar-fuel").style.width = fuel + "%";
    el("bar-water").style.width = water + "%";
    el("bar-frame").style.width = frame + "%";
    el("bar-fuel").style.background = fuel < 20 ? "#ff453a" : "#7ee081";
    el("bar-frame").style.background = frame < 50 ? "#ff453a" : "#7ee081";
  }

  function updateWarnings() {
    var p = G.plane;
    var warn = el("warn");
    if (!p || G.state !== "flying") { warn.style.display = "none"; return; }
    if (p.stalled && !p.onGround) {
      warn.textContent = "STALL";
      warn.style.display = "";
      return;
    }
    var ground = global.EMBER_WORLD.groundHeight(p.x, p.z);
    var agl = p.y - ground;
    if (p.vspeed < -4 && agl < 50 && agl > 0.5) {
      // On final to a strip the descent is the plan, not a warning.
      var s = global.EMBER_CONFIG.valley.mainStrip;
      var onFinal = Math.abs(p.x - s.x) < 40 && p.z > s.z0 - 500 && p.z < s.z1
        && Math.abs(p.heading) < 0.3;
      var t = global.EMBER_CONFIG.valley.shortStrip;
      var onShort = Math.abs(p.x - t.x) < 40 && p.z > t.z0 - 500 && p.z < t.z1
        && Math.abs(p.heading) < 0.3;
      if (!onFinal && !onShort) {
        warn.textContent = "PULL UP";
        warn.style.display = "";
        return;
      }
    }
    warn.style.display = "none";
  }

  // ---- per-frame input (menus + global keys) ----
  function handleGlobalKeys() {
    var input = G.input;
    if (input.wasPressed("KeyM")) {
      var muted = G.audio.toggleMute();
      G.flash = muted ? "SOUND OFF" : "SOUND ON";
      G.flashT = 1.0;
    }
    if (input.wasPressed("KeyC") && G.state === "flying") {
      G.cameraMode = G.cameraMode === "chase" ? "close"
        : G.cameraMode === "close" ? "far" : "chase";
      G.flash = "CAMERA: " + G.cameraMode.toUpperCase();
      G.flashT = 1.0;
    }
    if (input.wasPressed("KeyP") && G.state === "flying") {
      G.paused = !G.paused;
      show("paused", G.paused);
    }
    if (input.wasPressed("KeyR")) {
      if (G.state === "flying" || G.state === "debrief") toMenu();
    }
    if (G.state === "menu") {
      if (input.wasPressed("Digit1")) { G.menuSelected = 1; buildMenuCards(); }
      if (input.wasPressed("Digit2")) { G.menuSelected = 2; buildMenuCards(); }
      if (input.wasPressed("Digit3")) { G.menuSelected = 3; buildMenuCards(); }
      if (input.wasPressed("Enter")) startMission(G.menuSelected);
    } else if (G.state === "debrief") {
      if (input.wasPressed("Digit1")) startMission(1);
      if (input.wasPressed("Digit2")) startMission(2);
      if (input.wasPressed("Digit3")) startMission(3);
      if (input.wasPressed("Enter")) startMission(G.mission ? G.mission.id : 1);
    }
  }

  // ---- main loop ----
  var lastT = 0;
  var renderClock = 0;

  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    renderClock += dt;

    if (G.input.anyKey) G.audio.unlock();
    handleGlobalKeys();

    if (G.state === "flying" && !G.paused) {
      if (!G.frozen) {
        var ev = global.EMBER_PHYSICS.stepPlane(G.plane, G.input, dt);
        if (ev.stalledNow) G.audio.buzz();
        G.time = G.plane.time;
        global.EMBER_MISSIONS.updateMission(G, dt);
        G.propAngle += (2 + G.plane.throttle * 28) * dt;
      } else {
        // Frozen shot: the plane holds its pose, but the water keeps
        // falling in the fire shot and the prop keeps turning.
        G.propAngle += 8 * dt;
        if (G.shotMode === "fire") {
          for (var i = 0; i < 2; i++) {
            G.particles.push({
              type: "water",
              x: G.plane.x + (Math.random() - 0.5) * 10,
              y: G.plane.y - 2,
              z: G.plane.z + (Math.random() - 0.5) * 10,
              vx: (Math.random() - 0.5) * 3, vy: -16 - Math.random() * 5,
              vz: (Math.random() - 0.5) * 3,
              life: 1.2, maxLife: 1.6, size: 3
            });
          }
        }
      }
      global.EMBER_MISSIONS.updateParticles(G, dt);
      if (G.state === "debrief") showDebrief();
    } else if (G.state === "menu") {
      G.menuAngle += dt * 0.03;
      G.propAngle += 2 * dt;
    }

    if (G.flashT > 0) {
      G.flashT -= dt;
      el("flash").style.display = "";
      el("flash").textContent = G.flash;
    } else {
      el("flash").style.display = "none";
    }

    G.audio.engine(G.plane ? G.plane.throttle : 0, G.state === "flying" && !G.paused);
    updateHud();
    updateWarnings();
    G.renderer.draw(G, renderClock);
    G.input.endFrame();
  }

  // ---- boot ----
  function boot() {
    G.input = global.EMBER_INPUT.makeInput();
    G.input.attach();
    G.audio = global.EMBER_AUDIO.makeAudio();
    buildMenuCards();
    var canvas = el("game");
    try {
      G.renderer = global.EMBER_RENDER.makeRenderer(canvas);
    } catch (e) {
      show("webgl-error", true);
      el("webgl-error").style.display = "flex";
      document.title = "WEBGL ERROR " + e.message;
      return;
    }
    function fit() {
      G.renderer.resize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener("resize", fit);
    fit();

    var q = global.EMBER_SHOTS.params();
    if (q.shot) {
      // A composed screenshot state: start the mission, then freeze it.
      if (q.shot !== "menu") {
        G.state = "flying";
        show("menu", false);
        show("hud-left", true);
        show("hud-mid", true);
        show("hud-right", true);
      }
      global.EMBER_SHOTS.applyShot(G, q.shot, parseInt(q.seed || "1", 10));
      G.shotMode = q.shot;
      updateHud();
    } else if (q.autotest) {
      startMission(1);
      global.EMBER_SHOTS.runAutotest(G);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  // Exposed for the headless play-test.
  global.EMBER_GAME = G;
})(typeof window !== "undefined" ? window : globalThis);
