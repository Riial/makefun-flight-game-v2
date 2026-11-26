// EMBERWING v2 — missions.js
// The three sorties: what counts as done, what the score is, and how a
// flight ends — success on the right runway, a crash, or a landing in
// the wrong place. The mission layer reads the plane, never steers it.
(function (global) {
  "use strict";

  var CFG = null, W = null;
  function cfg() { if (!CFG) CFG = global.EMBER_CONFIG; return CFG; }
  function world() { if (!W) W = global.EMBER_WORLD; return W; }

  function freshMission(id) {
    var def = cfg().missions[id - 1];
    var m = {
      id: id,
      def: def,
      objectives: [],
      ringsPassed: 0,
      ringStates: null,
      fires: null,
      firesOut: 0,
      scooped: false,
      dropZones: null,
      cratesDropped: 0,
      cratesScored: 0,
      landedOk: false,
      result: null,       // "success" | "crashed" | "failed"
      debriefLines: [],
      score: 0
    };
    if (id === 1) {
      m.objectives = [
        { text: "Pass rings 1-6 in order", done: false },
        { text: "Land on the main strip", done: false }
      ];
      m.ringStates = cfg().rings.map(function () { return "todo"; });
    } else if (id === 2) {
      m.objectives = [
        { text: "Scoop water from the lake", done: false },
        { text: "Douse all 3 fire fronts", done: false },
        { text: "Land on the main strip", done: false }
      ];
      m.fires = cfg().fires.map(function (f) {
        return { x: f.x, z: f.z, r: f.r, intensity: f.intensity };
      });
    } else {
      m.objectives = [
        { text: "Drop crate in zone A", done: false },
        { text: "Drop crate in zone B", done: false },
        { text: "Land on the short strip", done: false }
      ];
      m.dropZones = cfg().dropZones.map(function (z) {
        return { x: z.x, z: z.z, r: z.r, done: false };
      });
    }
    return m;
  }

  // Called every frame while flying.
  function updateMission(G, dt) {
    var m = G.mission, p = G.plane;
    if (!m || G.state !== "flying" || !p) return;

    if (m.id === 1) updateRings(G, dt);
    else if (m.id === 2) updateFire(G, dt);
    else updateRescue(G, dt);

    if (p.landed) {
      var want = m.id === 3 ? "short" : "main";
      var got = world().onStrip(p.x, p.z);
      if (got === want) {
        m.landedOk = true;
        m.objectives[m.objectives.length - 1].done = true;
        endMission(G, "success");
      } else if (got) {
        endMission(G, "failed", "You put her down on the wrong strip.");
      } else {
        endMission(G, "failed", "That was not a runway — she stopped in the rough.");
      }
    }
    if (p.crashed) endMission(G, "crashed");
    if (p.fuel <= 0 && !p.landed && !p.crashed && p.y < 30) {
      endMission(G, "failed", "Out of fuel, short of the strip.");
    }
  }

  // --- mission 1: rings in order ---
  function updateRings(G, dt) {
    var m = G.mission, p = G.plane;
    var idx = m.ringsPassed;
    if (idx >= cfg().rings.length) return;
    var ring = cfg().rings[idx];
    var prevZ = p.z - Math.cos(p.heading) * p.speed * dt;
    if (prevZ < ring.z && p.z >= ring.z) {
      var dx = p.x - ring.x, dy = p.y - ring.y;
      if (Math.sqrt(dx * dx + dy * dy) <= ring.r) {
        m.ringStates[idx] = "done";
        m.ringsPassed++;
        G.score += 150;
        G.audio.chime();
        G.flash = "RING " + m.ringsPassed + " / 6";
        G.flashT = 1.2;
        if (m.ringsPassed >= cfg().rings.length) {
          m.objectives[0].done = true;
          G.flash = "ALL RINGS — LAND ON THE STRIP";
          G.flashT = 2.0;
        }
      } else {
        G.flash = "MISSED THE RING — FLY BACK THROUGH IT";
        G.flashT = 1.4;
        G.audio.buzz();
      }
    }
  }

  // --- mission 2: scoop, then douse ---
  function updateFire(G, dt) {
    var m = G.mission, p = G.plane;
    var F = cfg().fire;
    // Scoop: low and slow over the lake, holding Space.
    if (world().inLake(p.x, p.z) && p.y <= F.scoopAltMax && p.speed <= F.scoopSpeedMax) {
      if (G.input.down("Space") && p.water < 1) {
        p.water = Math.min(1, p.water + 0.55 * dt);
        if (Math.random() < 0.35) spawnSplash(G, p);
        if (!m.scooped && p.water > 0.95) {
          m.scooped = true;
          m.objectives[0].done = true;
          G.score += 100;
          G.audio.splash();
          G.flash = "TANK FULL — HIT THE FIRES";
          G.flashT = 1.6;
        }
      }
    }
    // Drop: Space with a loaded tank.
    if (G.input.wasPressed("Space") && p.water >= F.dropWaterNeeded) {
      var hit = null;
      for (var i = 0; i < m.fires.length; i++) {
        var f = m.fires[i];
        if (f.intensity > 0.02
          && world().dist2D(p.x, p.z, f.x, f.z) <= F.dropRadius
          && p.y <= F.dropAltMax) {
          hit = f;
          break;
        }
      }
      spawnWater(G, p);
      G.audio.whoosh();
      p.water = Math.max(0, p.water - F.dropWaterNeeded);
      if (hit) {
        hit.intensity = Math.max(0, hit.intensity - F.intensityPerDrop);
        G.score += 200;
        if (hit.intensity <= 0.02) {
          m.firesOut++;
          G.flash = "FIRE OUT — " + m.firesOut + " / 3";
          G.flashT = 1.6;
          if (m.firesOut >= 3) {
            m.objectives[1].done = true;
            G.score += 250;
            G.flash = "ALL FIRES OUT — LAND ON THE STRIP";
            G.flashT = 2.0;
          }
        } else {
          G.flash = "HIT — THAT FRONT IS WEAKER, DROP AGAIN";
          G.flashT = 1.4;
        }
      } else {
        G.flash = "WATER AWAY — NO FIRE UNDER YOU";
        G.flashT = 1.2;
      }
    }
  }

  // --- mission 3: crate drops on the ridge ---
  function updateRescue(G, dt) {
    var m = G.mission, p = G.plane;
    if (G.input.wasPressed("Space") && m.cratesDropped < 2) {
      var R = cfg().rescue;
      var zone = null, zi = -1;
      for (var i = 0; i < m.dropZones.length; i++) {
        var z = m.dropZones[i];
        if (!z.done
          && world().dist2D(p.x, p.z, z.x, z.z) <= R.dropRadius
          && p.y <= R.dropAltMax && p.speed <= R.dropSpeedMax) {
          zone = z; zi = i;
          break;
        }
      }
      m.cratesDropped++;
      spawnCrate(G, p);
      if (zone) {
        m.cratesScored++;
        zone.done = true;
        m.objectives[zi].done = true;
        G.score += 250;
        G.audio.chime();
        G.flash = "CRATE IN THE ZONE — " + m.cratesScored + " / 2";
        G.flashT = 1.6;
        if (m.cratesScored >= 2) {
          G.score += 200;
          G.flash = "BOTH CREWS SUPPLIED — LAND ON THE SHORT STRIP";
          G.flashT = 2.0;
        }
      } else {
        G.audio.whoosh();
        G.flash = "CRATE AWAY — OFF TARGET, TOO HIGH OR TOO FAST";
        G.flashT = 1.6;
      }
    }
  }

  // --- particles ---
  function spawnWater(G, p) {
    for (var i = 0; i < 26; i++) {
      G.particles.push({
        type: "water",
        x: p.x + (Math.random() - 0.5) * 6,
        y: p.y - 2,
        z: p.z + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 4,
        vy: -14 - Math.random() * 6,
        vz: (Math.random() - 0.5) * 4,
        life: 2.2, maxLife: 2.2, size: 3.5
      });
    }
  }

  function spawnSplash(G, p) {
    for (var i = 0; i < 6; i++) {
      G.particles.push({
        type: "splash",
        x: p.x + (Math.random() - 0.5) * 10,
        y: 1,
        z: p.z + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 8,
        vy: 6 + Math.random() * 8,
        vz: (Math.random() - 0.5) * 8,
        life: 0.7, maxLife: 0.7, size: 2
      });
    }
  }

  function spawnCrate(G, p) {
    G.particles.push({
      type: "crate",
      x: p.x, y: p.y - 3, z: p.z,
      vx: Math.sin(p.heading) * p.speed * 0.6,
      vy: -2,
      vz: Math.cos(p.heading) * p.speed * 0.6,
      life: 6, maxLife: 6, size: 4
    });
  }

  function updateParticles(G, dt) {
    var arr = G.particles;
    for (var i = arr.length - 1; i >= 0; i--) {
      var pt = arr[i];
      pt.life -= dt;
      if (pt.life <= 0) { arr.splice(i, 1); continue; }
      if (pt.type === "water" || pt.type === "crate") pt.vy -= 9.8 * dt * 0.6;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      var g = world().groundHeight(pt.x, pt.z);
      if (pt.y < g + 0.5) {
        pt.y = g + 0.5;
        pt.vy = 0; pt.vx = 0; pt.vz = 0;
        if (pt.type === "water") pt.life = Math.min(pt.life, 0.2);
      }
    }
  }

  // --- debrief ---
  function landingBonus(p) {
    var s = 0;
    var vs = Math.abs(p.vspeed);
    if (vs < 2) s += 200;
    else if (vs < 4) s += 120;
    else s += 40;
    if (p.speed >= 24 && p.speed <= 48) s += 100;
    else s += 30;
    return s;
  }

  function endMission(G, result, note) {
    var m = G.mission, p = G.plane;
    if (m.result) return;
    m.result = result;
    G.result = result;
    var lines = [];
    if (result === "success") {
      var timeBonus = Math.max(0, Math.round(600 - p.time));
      var landBonus = landingBonus(p);
      G.score += landBonus + timeBonus;
      lines.push("Time in the air: " + global.EMBER_RENDER.fmtTime(p.time));
      if (m.id === 1) lines.push("Rings: " + m.ringsPassed + " / 6");
      if (m.id === 2) lines.push("Fires out: " + m.firesOut + " / 3    ·    Tank: " + Math.round(p.water * 100) + "% left");
      if (m.id === 3) lines.push("Crates in the zone: " + m.cratesScored + " / 2");
      lines.push("Landing: " + (Math.abs(p.vspeed) < 2 ? "a greaser"
        : Math.abs(p.vspeed) < 4 ? "firm but fair" : "a thumper"));
      lines.push("Fuel left: " + Math.round(p.fuel * 100) + "%");
      lines.push("Time bonus: +" + timeBonus + "   ·   Landing: +" + landBonus);
    } else if (result === "crashed") {
      lines.push("The Emberwing came down in the valley.");
      if (m.id === 1) lines.push("Rings passed: " + m.ringsPassed + " / 6");
      if (m.id === 2) lines.push("Fires out: " + m.firesOut + " / 3");
      if (m.id === 3) lines.push("Crates in the zone: " + m.cratesScored + " / 2");
      lines.push("Watch the stall speed — slow flight near the ridges bites.");
    } else {
      lines.push(note || "The sortie did not end on a runway.");
      lines.push("Time in the air: " + global.EMBER_RENDER.fmtTime(p.time));
    }
    G.debriefLines = lines;
    G.score = Math.max(0, Math.round(G.score));
    G.state = "debrief";
    G.audio.alarm(result === "success" ? "win" : "lose");
  }

  global.EMBER_MISSIONS = {
    freshMission: freshMission,
    updateMission: updateMission,
    updateParticles: updateParticles,
    spawnWater: spawnWater,
    spawnSplash: spawnSplash,
    spawnCrate: spawnCrate
  };
})(typeof window !== "undefined" ? window : globalThis);
