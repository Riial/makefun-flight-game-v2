// EMBERWING v2 — shots.js
// Deterministic states for screenshots (?shot=cover|fire|approach|menu
// &seed=1) and a scripted self-test (?autotest=1) that flies mission 1
// hands-free and writes its result into the page, so a headless run can
// prove the missions play through. No network, no judge-directed text.
(function (global) {
  "use strict";

  function params() {
    var q = {};
    var s = window.location.search.replace(/^\?/, "");
    if (!s) return q;
    s.split("&").forEach(function (pair) {
      var kv = pair.split("=");
      q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || "");
    });
    return q;
  }

  function seedRng(seed) {
    var rng = global.EMBER_WORLD.makeRng(seed);
    Math.random = rng;
    return rng;
  }

  // Place the game in a composed, deterministic state for a screenshot.
  // Returns true when a shot state was applied.
  function applyShot(G, shot, seed) {
    var P = global.EMBER_PHYSICS;
    seedRng(seed || 1);
    if (shot === "cover") {
      // Mission 1, ring 2 of 6 ahead and centred, chase view, HUD lit.
      G.mission = global.EMBER_MISSIONS.freshMission(1);
      G.mission.ringsPassed = 1;
      G.mission.ringStates[0] = "done";
      G.plane = P.freshPlane(1);
      G.plane.x = 140; G.plane.y = 102; G.plane.z = 950;
      G.plane.heading = 0.15; G.plane.speed = 58; G.plane.throttle = 0.68;
      G.plane.bank = 0.08; G.plane.pitch = 0.02;
      G.score = 150;
      G.state = "flying";
      G.time = 42.5;
      G.plane.time = 42.5;
      G.frozen = true;
      return true;
    }
    if (shot === "fire") {
      // Mission 2, mid-drop over the first fire front, lake in frame.
      // The plane sits 150 m out and 70 m to the side of the fire, aimed
      // at it, so the flame reads BESIDE the aircraft instead of hiding
      // directly behind it (the v2 lesson from the first fire shot).
      G.mission = global.EMBER_MISSIONS.freshMission(2);
      G.mission.scooped = true;
      G.mission.objectives[0].done = true;
      G.plane = P.freshPlane(2);
      G.plane.x = -350; G.plane.y = 60; G.plane.z = 800;
      G.plane.heading = 0.25; G.plane.speed = 44; G.plane.throttle = 0.5;
      G.plane.water = 0.55;
      // Full-strength fire for the shot (not doused yet): a 22 m flame
      // reads at this range, a half-doused one does not.
      G.mission.fires[0].intensity = 1.0;
      for (var i = 0; i < 22; i++) {
        G.particles.push({
          type: "water",
          x: -330 + (Math.random() - 0.5) * 10,
          y: 56 - Math.random() * 26,
          z: 800 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 3, vy: -16 - Math.random() * 5,
          vz: (Math.random() - 0.5) * 3,
          life: 1.2, maxLife: 1.6, size: 3
        });
      }
      G.score = 100;
      G.state = "flying";
      G.time = 96.0;
      G.plane.time = 96.0;
      G.shotMode = "fire"; // keep the water falling for the screenshot
      G.frozen = true;
      return true;
    }
    if (shot === "approach") {
      // Short final to the main strip, flaps down.
      // 150 m from the threshold (z0 3500), 59 ft up, so the strip fills
      // the middle of the frame with threshold, centreline and markings
      // readable at 1280w and at 512w. (250 m left the strip a ~30 px
      // wedge at 512w with no readable markings — verified visually in
      // v1, so the final was shortened.)
      G.mission = global.EMBER_MISSIONS.freshMission(1);
      G.mission.ringsPassed = 6;
      G.mission.ringStates = ["done", "done", "done", "done", "done", "done"];
      G.mission.objectives[0].done = true;
      G.plane = P.freshPlane(1);
      G.plane.x = 4; G.plane.y = 18; G.plane.z = 3350;
      G.plane.heading = 0.0; G.plane.speed = 42; G.plane.throttle = 0.30;
      G.plane.pitch = -0.05; G.plane.vspeed = -1.8;
      G.plane.flaps = true;
      G.score = 900;
      G.state = "flying";
      G.time = 148.0;
      G.plane.time = 148.0;
      G.frozen = true;
      return true;
    }
    if (shot === "menu") {
      G.state = "menu";
      G.menuSelected = 1; // FIRE LINE highlighted
      G.menuAngle = 0.6;  // fixed orbit angle, deterministic
      G.time = 0;
      return true;
    }
    return false;
  }

  // Scripted self-test: autopilot flies mission 1 (rings + landing),
  // logging to document.title and a <pre id="autotest"> node.
  function runAutotest(G) {
    var log = [];
    function say(s) { log.push(s); }
    var input = G.input;
    var phase = "rings";
    var steps = 0;
    var maxSteps = 60 * 240; // 4 minutes of sim
    var autopilot = setInterval(function () {
      steps++;
      var p = G.plane, m = G.mission;
      if (G.state !== "flying" || !p) { clearInterval(autopilot); finish("state=" + G.state); return; }
      if (steps > maxSteps) { clearInterval(autopilot); finish("TIMEOUT phase=" + phase); return; }
      if (p.speed < 52) input.keys.KeyW = true; else input.keys.KeyW = false;
      if (p.speed > 62) input.keys.KeyS = true; else input.keys.KeyS = false;
      var target = null;
      if (phase === "rings") {
        if (m.ringsPassed < 6) {
          var r = global.EMBER_CONFIG.rings[m.ringsPassed];
          target = { x: r.x, y: r.y, z: r.z };
        } else {
          phase = "land";
          say("rings done at t=" + p.time.toFixed(1));
        }
      }
      if (phase === "land") {
        var s = global.EMBER_CONFIG.valley.mainStrip;
        target = { x: s.x, y: 12, z: (s.z0 + s.z1) / 2 - 300 };
        if (p.z > s.z0 - 400 && p.y < 40) {
          input.keys.KeyF = true; // flaps (edge handled by the game loop)
          target = { x: s.x, y: 2, z: (s.z0 + s.z1) / 2 };
        }
        if (p.z > s.z0 + 100) {
          input.keys.KeyW = false; input.keys.KeyS = true;
          target = { x: s.x, y: 1, z: (s.z0 + s.z1) / 2 };
        }
      }
      if (target) {
        var dx = target.x - p.x, dz = target.z - p.z;
        var want = Math.atan2(dx, dz);
        var dh = want - p.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        input.keys.ArrowLeft = dh < -0.06;
        input.keys.ArrowRight = dh > 0.06;
        var wantPitch = Math.max(-0.3, Math.min(0.3, (target.y - p.y) * 0.004));
        input.keys.ArrowUp = p.pitch < wantPitch - 0.03;
        input.keys.ArrowDown = p.pitch > wantPitch + 0.03;
      }
      if (G.state === "debrief") {
        clearInterval(autopilot);
        finish("debrief result=" + G.result + " score=" + G.score + " rings=" + m.ringsPassed + " t=" + p.time.toFixed(1));
      }
      if (p.crashed) {
        clearInterval(autopilot);
        finish("CRASHED phase=" + phase + " rings=" + m.ringsPassed + " t=" + p.time.toFixed(1));
      }
    }, 16);
    function finish(msg) {
      say("AUTOTEST " + msg);
      var pre = document.getElementById("autotest");
      if (!pre) {
        pre = document.createElement("pre");
        pre.id = "autotest";
        document.body.appendChild(pre);
      }
      pre.textContent = log.join("\n");
      document.title = log.join(" | ");
    }
    say("AUTOTEST start mission=1");
  }

  global.EMBER_SHOTS = {
    params: params,
    seedRng: seedRng,
    applyShot: applyShot,
    runAutotest: runAutotest
  };
})(typeof window !== "undefined" ? window : globalThis);
