// EMBERWING v2 — config.js
// Every tunable number for the 3D valley firebomber lives in this one file:
// flight model, valley layout, missions, and the dusk palette.
(function (global) {
  "use strict";

  var CFG = {
    canvas: { width: 1280, height: 720 },
    fovDeg: 68,

    // --- flight model (metres, seconds, m/s) ---
    flight: {
      gravity: 9.81,
      maxSpeed: 95,            // ~185 kt
      stallSpeed: 24,          // ~47 kt clean
      stallSpeedFlaps: 19,     // flaps buy a slower stall
      climbRate: 9.0,          // m/s at full power, level
      sinkRate: 6.0,
      pitchRate: 0.55,         // rad/s at full elevator
      bankRate: 1.15,          // rad/s
      turnFactor: 0.55,        // turn rate per radian of bank
      rudderFactor: 0.22,
      dragBase: 0.012,
      dragFlaps: 0.030,
      dragWater: 0.010,        // extra drag while the tank is loaded
      throttleAccel: 9.0,      // m/s^2 at full throttle
      fuelBurn: 0.0011,        // fraction per second at full throttle
      fuelBurnIdle: 0.00025,
      windX: 1.6,              // light crosswind from the west
      windZ: -0.8,
      crashVspeed: -7.0,       // vertical speed that breaks her on touchdown
      crashSpeedMax: 62,       // too fast to land
      landSpeedMin: 20,
      landSpeedMax: 58
    },

    // --- valley layout (metres) ---
    valley: {
      halfWidth: 700,          // valley floor half-width
      length: 4200,            // valley length (z from 0 to 4200)
      wallTop: 240,            // ridge crest height
      wallStart: 560,          // |x| where the walls start climbing
      lake: { x: 150, z: 1450, rx: 280, rz: 420 },
      mainStrip: { x: 0, z0: 3500, z1: 4080, halfW: 22 },
      shortStrip: { x: 300, z0: 3600, z1: 3920, halfW: 16 }
    },

    // --- mission 1: thread the rings, then land ---
    rings: [
      { x: -160, y: 95, z: 620, r: 30 },
      { x: 170, y: 110, z: 1150, r: 30 },
      { x: -110, y: 90, z: 1680, r: 30 },
      { x: 210, y: 120, z: 2200, r: 30 },
      { x: -60, y: 100, z: 2720, r: 30 },
      { x: 0, y: 105, z: 3220, r: 30 }
    ],

    // --- mission 2: three fire fronts on the valley floor ---
    fires: [
      { x: -260, z: 950, r: 55, intensity: 1.0 },
      { x: 310, z: 1900, r: 60, intensity: 1.0 },
      { x: -120, z: 2550, r: 50, intensity: 1.0 }
    ],
    fire: {
      scoopAltMax: 14,         // must be below this to scoop
      scoopSpeedMax: 42,
      dropAltMax: 130,         // must be below this for a drop to land on a fire
      dropRadius: 75,
      dropWaterNeeded: 0.45,   // fraction of tank per effective drop
      intensityPerDrop: 0.62
    },

    // --- mission 3: two supply drop zones on the east ridge ---
    dropZones: [
      { x: 640, z: 1250, r: 42 },
      { x: 625, z: 2450, r: 42 }
    ],
    rescue: {
      dropAltMax: 210,
      dropSpeedMax: 55,
      dropRadius: 55
    },

    // --- dusk palette (0..1 RGB triples for the shaders, hex for the HUD) ---
    colors: {
      skyTop: [0.13, 0.10, 0.28],
      skyMid: [0.42, 0.24, 0.38],
      skyLow: [0.93, 0.52, 0.24],
      sunCore: [1.0, 0.87, 0.55],
      sunGlow: [1.0, 0.62, 0.28],
      fog: [0.42, 0.29, 0.43],
      sunDir: [0.06, 0.22, 0.97],   // toward the low sun, dead ahead (north)
      sunColor: [1.0, 0.78, 0.50],
      ambient: [0.46, 0.39, 0.53],
      grassA: [0.32, 0.36, 0.16],
      grassB: [0.42, 0.33, 0.18],
      rock: [0.42, 0.39, 0.35],
      snow: [0.92, 0.90, 0.86],
      lake: [0.10, 0.32, 0.52],
      lakeDeep: [0.05, 0.16, 0.30],
      treeDark: [0.13, 0.20, 0.11],
      treeMid: [0.18, 0.26, 0.13],
      trunk: [0.25, 0.17, 0.10],
      road: [0.55, 0.42, 0.26],
      strip: [0.14, 0.14, 0.17],
      stripMark: [0.95, 0.90, 0.79],
      ringGold: [1.0, 0.78, 0.24],
      ringDone: [0.35, 0.45, 0.45],
      flameOut: [1.0, 0.48, 0.10],
      flameIn: [1.0, 0.82, 0.24],
      smoke: [0.42, 0.38, 0.42],
      planeRed: [0.84, 0.24, 0.16],
      planeWhite: [0.95, 0.93, 0.88],
      planeDark: [0.15, 0.14, 0.18],
      canopy: [0.12, 0.16, 0.22],
      propDark: [0.10, 0.10, 0.12],
      waterDrop: [0.55, 0.80, 1.0],
      crate: [0.55, 0.38, 0.20],
      hud: "#ffe9b8",
      hudDim: "#c9a86a",
      warn: "#ff453a",
      ok: "#7ee081"
    },

    missions: [
      {
        id: 1,
        name: "RING RUN",
        tag: "TRAINING",
        brief: "Thread six gold rings down the valley, then land on the main strip. Smooth throttle wins: too slow and she stalls, too fast and the turns bite.",
        goals: ["Pass rings 1-6 in order", "Land on the main strip"]
      },
      {
        id: 2,
        name: "FIRE LINE",
        tag: "WATER BOMBER",
        brief: "Three fire fronts are eating the valley. Scoop from the lake — low and slow over the water, Space to fill — then drop on the flames. Mind the fuel gauge.",
        goals: ["Scoop water from the lake", "Douse all 3 fire fronts", "Land on the main strip"]
      },
      {
        id: 3,
        name: "RIDGE RESCUE",
        tag: "SUPPLY DROP",
        brief: "Two crews are cut off on the east ridge. Drop a crate inside each marked circle — low, slow and steady — then put her down on the short strip.",
        goals: ["Drop crate in zone A", "Drop crate in zone B", "Land on the short strip"]
      }
    ]
  };

  global.EMBER_CONFIG = CFG;
})(typeof window !== "undefined" ? window : globalThis);
