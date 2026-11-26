// EMBERWING v2 — physics.js
// The flight model: throttle, lift, stall, banked turns, wind, fuel,
// water weight, and what happens when the wheels (or the belly) meet
// the ground. Deliberately simple — throttle and turn discipline decide
// whether a sortie ends on a runway or in the rough.
(function (global) {
  "use strict";

  var CFG = null;
  function cfg() {
    if (!CFG) CFG = global.EMBER_CONFIG;
    return CFG;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Fresh aircraft state for a mission. Heading 0 = north (+z).
  function freshPlane(missionId) {
    var starts = {
      1: { x: 0, y: 85, z: 180, heading: 0, speed: 52 },
      2: { x: 0, y: 105, z: 260, heading: 0, speed: 55 },
      3: { x: -120, y: 120, z: 300, heading: 0, speed: 55 }
    };
    var s = starts[missionId] || starts[1];
    return {
      x: s.x, y: s.y, z: s.z,
      heading: s.heading,   // radians, 0 = north
      pitch: 0,             // radians, + = nose up
      bank: 0,              // radians, + = right wing down
      speed: s.speed,       // m/s
      vspeed: 0,            // m/s, + = climbing
      throttle: 0.62,       // 0..1
      flaps: false,
      brake: false,
      water: 0,             // tank 0..1
      fuel: 1,              // 0..1
      damage: 0,            // 0..1
      stalled: false,
      onGround: false,
      crashed: false,
      landed: false,
      time: 0
    };
  }

  // One fixed step. Returns small events the mission layer can react to.
  function stepPlane(p, input, dt) {
    var F = cfg().flight;
    var W = global.EMBER_WORLD;
    var ev = { stalledNow: false, recovered: false, lowFuel: false };
    if (p.crashed || p.landed) return ev;

    // --- throttle + brake + flaps ---
    p.throttle = clamp(p.throttle + input.throttleInput(dt), 0, 1);
    p.brake = input.down("ShiftLeft") || input.down("ShiftRight");
    if (input.wasPressed("KeyF")) p.flaps = !p.flaps;

    // --- control deflections ---
    var pitchIn = input.pitchInput();   // -1 pull, +1 push
    var rollIn = input.rollInput();     // -1 left, +1 right
    var rudderIn = input.rudderInput();

    // --- stall ---
    var stallAt = p.flaps ? F.stallSpeedFlaps : F.stallSpeed;
    var wasStalled = p.stalled;
    p.stalled = p.speed < stallAt && p.y > 2;
    if (p.stalled && !wasStalled) ev.stalledNow = true;
    if (!p.stalled && wasStalled) ev.recovered = true;

    // --- pitch: authority fades near the stall, a stalled wing drops ---
    var pitchAuthority = p.stalled ? 0.25 : 1.0;
    var wantPitch = clamp(-pitchIn * 0.32, -0.35, 0.35);
    if (p.stalled) wantPitch = -0.18;
    p.pitch += (wantPitch - p.pitch) * Math.min(1, 2.2 * dt) * pitchAuthority;
    if (p.stalled) p.pitch -= 0.25 * dt;

    // --- bank: roll toward the target, auto-level when hands off ---
    var wantBank = clamp(rollIn * 0.85, -0.85, 0.85);
    p.bank += (wantBank - p.bank) * Math.min(1, 2.6 * dt);
    if (rollIn === 0) p.bank *= Math.max(0, 1 - 1.4 * dt);

    // --- turn: banked lift turns the nose, rudder helps a little ---
    var speedFactor = clamp(p.speed / 45, 0.2, 1.4);
    var turn = Math.sin(p.bank) * F.turnFactor * speedFactor;
    turn += rudderIn * F.rudderFactor * clamp(p.speed / 45, 0.2, 1);
    p.heading += turn * dt;

    // --- speed: thrust minus drag, minus the climb penalty ---
    var drag = F.dragBase
      + (p.flaps ? F.dragFlaps : 0)
      + (p.water > 0.05 ? F.dragWater : 0)
      + (p.brake ? 0.09 : 0)
      + Math.abs(p.bank) * 0.012;
    var accel = p.throttle * F.throttleAccel - drag * p.speed
      - Math.sin(p.pitch) * F.gravity * 0.9;
    p.speed = clamp(p.speed + accel * dt, 0, F.maxSpeed);

    // --- vertical speed follows pitch and lift; a slow wing sinks ---
    var lift = clamp(p.speed / 40, 0, 1.3);
    var wantVs = Math.sin(p.pitch) * p.speed * lift;
    if (p.speed < stallAt) wantVs = -F.sinkRate * 1.4;
    if (p.flaps) wantVs *= 0.85;
    p.vspeed += (wantVs - p.vspeed) * Math.min(1, 1.8 * dt);

    // --- position (plus a light crosswind) ---
    var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    p.x += fx * p.speed * dt + F.windX * dt * 0.35;
    p.z += fz * p.speed * dt + F.windZ * dt * 0.35;
    p.y += p.vspeed * dt;

    // --- fuel ---
    var burn = p.throttle > 0.05
      ? F.fuelBurn * (0.35 + p.throttle)
      : F.fuelBurnIdle;
    p.fuel = Math.max(0, p.fuel - burn * dt);
    if (p.fuel <= 0) { p.throttle = 0; ev.lowFuel = true; }
    if (p.fuel < 0.15) ev.lowFuel = true;

    // --- ground contact ---
    var g = W.groundHeight(p.x, p.z);
    if (p.y <= g) {
      p.y = g;
      p.onGround = true;
      var strip = W.onStrip(p.x, p.z);
      if (strip) {
        if (p.vspeed < F.crashVspeed || p.speed > F.crashSpeedMax) {
          p.crashed = true;
          p.damage = 1;
        } else if (p.speed >= F.landSpeedMin && p.speed <= F.landSpeedMax) {
          p.landed = true;
          p.speed = Math.max(0, p.speed - 22 * dt);
        } else if (p.speed > F.landSpeedMax) {
          p.damage = Math.min(1, p.damage + 0.5);
          p.crashed = p.damage >= 1;
        } else {
          p.speed = Math.max(0, p.speed - 18 * dt);
          if (p.speed < 2) p.landed = true;
        }
      } else if (W.inLake(p.x, p.z)) {
        // Ditching in the lake only forgives a gentle touchdown.
        if (p.vspeed > F.crashVspeed && p.speed < 30) {
          p.speed = Math.max(0, p.speed - 18 * dt);
          if (p.speed < 2) p.landed = true;
        } else {
          p.crashed = true;
          p.damage = 1;
        }
      } else if (p.speed > 12 || p.vspeed < -3) {
        p.crashed = true;
        p.damage = 1;
      } else {
        p.speed = Math.max(0, p.speed - 18 * dt);
        if (p.speed < 2) p.landed = true;
      }
    } else {
      p.onGround = false;
    }

    // --- valley walls are solid where they rise above the plane ---
    if (Math.abs(p.x) > cfg().valley.halfWidth - 8
      && p.y < W.groundHeight(p.x, p.z) + 4) {
      p.crashed = true;
      p.damage = 1;
    }

    // --- soft turn-back at the valley ends ---
    if (p.z < -80 || p.z > cfg().valley.length + 120) {
      p.heading += Math.PI * dt * 0.6;
    }

    p.time += dt;
    return ev;
  }

  global.EMBER_PHYSICS = {
    freshPlane: freshPlane,
    stepPlane: stepPlane,
    // Read through the world at call time (world.js loads after this file).
    groundHeight: function (x, z) {
      return global.EMBER_WORLD.groundHeight(x, z);
    },
    clamp: clamp
  };
})(typeof window !== "undefined" ? window : globalThis);
