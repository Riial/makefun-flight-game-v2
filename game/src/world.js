// EMBERWING v2 — world.js
// The valley itself: terrain height, the lake, the strips, and where the
// trees, road and fires sit. Everything here is deterministic — the same
// numbers come out on every run, in the browser and in the Node sim.
// groundHeight(x, z) is the single source of truth: the renderer builds
// its mesh from it and physics lands on it.
(function (global) {
  "use strict";

  var CFG = null;
  function cfg() {
    if (!CFG) CFG = global.EMBER_CONFIG;
    return CFG;
  }

  // Small deterministic hash -> [0, 1). No Math.random anywhere in here.
  function hash2(ix, iz) {
    var h = (ix * 374761393 + iz * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 100000) / 100000;
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  // Value noise: bilinear interpolation of hashed lattice corners.
  function valueNoise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var a = hash2(ix, iz), b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    var u = smooth(fx), v = smooth(fz);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }

  // Seeded RNG for placements (trees, smoke drift). Mulberry32.
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Distance helpers.
  function dist2D(x1, z1, x2, z2) {
    var dx = x1 - x2, dz = z1 - z2;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function inLake(x, z) {
    var L = cfg().valley.lake;
    var dx = (x - L.x) / L.rx, dz = (z - L.z) / L.rz;
    return dx * dx + dz * dz <= 1;
  }

  function inLakeMargin(x, z, m) {
    var L = cfg().valley.lake;
    var dx = (x - L.x) / (L.rx + m), dz = (z - L.z) / (L.rz + m);
    return dx * dx + dz * dz <= 1;
  }

  // Which strip (if any) covers (x, z)? "main", "short", or null.
  function onStrip(x, z) {
    var V = cfg().valley;
    var s = V.mainStrip;
    if (Math.abs(x - s.x) <= s.halfW && z >= s.z0 && z <= s.z1) return "main";
    var t = V.shortStrip;
    if (Math.abs(x - t.x) <= t.halfW && z >= t.z0 && z <= t.z1) return "short";
    return null;
  }

  function nearStrip(x, z, margin) {
    var V = cfg().valley;
    var s = V.mainStrip;
    if (Math.abs(x - s.x) <= s.halfW + margin && z >= s.z0 - margin && z <= s.z1 + margin) return true;
    var t = V.shortStrip;
    if (Math.abs(x - t.x) <= t.halfW + margin && z >= t.z0 - margin && z <= t.z1 + margin) return true;
    return false;
  }

  // --- the terrain ---
  function groundHeight(x, z) {
    var V = cfg().valley;
    var ax = Math.abs(x);

    // Ridge walls: smooth climb past |x| = wallStart, crest at wallTop.
    var wall = 0;
    if (ax > V.wallStart) {
      var t = Math.min(1, (ax - V.wallStart) / (V.halfWidth - V.wallStart));
      wall = Math.pow(t, 1.6) * V.wallTop;
    }

    // Rolling floor: two octaves of value noise, a few metres of relief.
    var floor = valueNoise(x * 0.004, z * 0.004) * 5.0
      + valueNoise(x * 0.013 + 7.3, z * 0.013 + 2.1) * 2.0;

    // Ridge roughness grows with the wall height.
    var ridge = valueNoise(x * 0.01 + 3.7, z * 0.008) * 26 * (wall / V.wallTop);

    var h = wall + floor + ridge;

    // Flatten the strips (and a margin around them) to runway level.
    if (nearStrip(x, z, 55)) {
      var d = stripDistance(x, z);
      var blend = clamp(d / 55, 0, 1);
      h = h * smooth(blend);
    }

    // Sink the lake bed below the water plane.
    if (inLakeMargin(x, z, 40)) {
      var ld = lakeDistance(x, z);
      var lb = clamp(ld / 40, 0, 1);
      h = -1.2 + (h + 1.2) * smooth(lb);
    }

    return h;
  }

  // Distance (m) from (x,z) to the nearest strip rectangle, 0 inside.
  function stripDistance(x, z) {
    var V = cfg().valley;
    var best = Infinity;
    var strips = [V.mainStrip, V.shortStrip];
    for (var i = 0; i < strips.length; i++) {
      var s = strips[i];
      var dx = Math.max(Math.abs(x - s.x) - s.halfW, 0);
      var dz = 0;
      if (z < s.z0) dz = s.z0 - z;
      else if (z > s.z1) dz = z - s.z1;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < best) best = d;
    }
    return best;
  }

  // Normalised distance from the lake edge: 0 inside, growing outside.
  function lakeDistance(x, z) {
    var L = cfg().valley.lake;
    var dx = (x - L.x) / L.rx, dz = (z - L.z) / L.rz;
    var q = Math.sqrt(dx * dx + dz * dz);
    if (q <= 1) return 0;
    return (q - 1) * Math.min(L.rx, L.rz);
  }

  // --- placements (seeded, deterministic) ---
  function treeSpots() {
    var rng = makeRng(11);
    var spots = [];
    var tries = 0;
    while (spots.length < 26 && tries < 400) {
      tries++;
      var side = rng() < 0.5 ? -1 : 1;
      var x = side * (380 + rng() * 280);
      var z = 100 + rng() * 4000;
      if (inLakeMargin(x, z, 60)) continue;
      if (nearStrip(x, z, 45)) continue;
      var ok = true;
      for (var i = 0; i < cfg().fires.length; i++) {
        if (dist2D(x, z, cfg().fires[i].x, cfg().fires[i].z) < 90) { ok = false; break; }
      }
      if (!ok) continue;
      spots.push({ x: x, z: z, s: 0.8 + rng() * 0.7, y: groundHeight(x, z) });
    }
    return spots;
  }

  // The winding dirt road down the west side of the valley.
  function roadPath() {
    var pts = [];
    for (var z = 300; z <= 3400; z += 50) {
      var x = -400 + 60 * Math.sin(z * 0.0016) + 25 * Math.sin(z * 0.004 + 1.7);
      pts.push({ x: x, z: z, y: groundHeight(x, z) });
    }
    return pts;
  }

  global.EMBER_WORLD = {
    groundHeight: groundHeight,
    valueNoise: valueNoise,
    makeRng: makeRng,
    dist2D: dist2D,
    inLake: inLake,
    onStrip: onStrip,
    nearStrip: nearStrip,
    treeSpots: treeSpots,
    roadPath: roadPath,
    clamp: clamp
  };
})(typeof window !== "undefined" ? window : globalThis);
