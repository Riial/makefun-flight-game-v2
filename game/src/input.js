// EMBERWING v2 — input.js
// Keyboard state with edge detection. The game reads only through this
// object, so the autopilot and the Node sim can drive the same code path.
(function (global) {
  "use strict";

  function makeInput() {
    var input = {
      keys: {},        // code -> true while held
      pressed: {},     // code -> true only on the frame it went down
      anyKey: false,

      attach: function () {
        var self = this;
        window.addEventListener("keydown", function (e) {
          if (e.code === "Space" || e.code.indexOf("Arrow") === 0) e.preventDefault();
          if (!self.keys[e.code]) self.pressed[e.code] = true;
          self.keys[e.code] = true;
          self.anyKey = true;
        });
        window.addEventListener("keyup", function (e) {
          self.keys[e.code] = false;
        });
        window.addEventListener("blur", function () {
          self.keys = {};
        });
      },

      // Call once per frame, after the game has read the edges.
      endFrame: function () {
        this.pressed = {};
        this.anyKey = false;
      },

      down: function (code) {
        return !!this.keys[code];
      },

      wasPressed: function (code) {
        return !!this.pressed[code];
      },

      // Throttle: W/S (or ArrowUp/Down when no pitch key is held — no,
      // arrows are pitch; throttle is W/S only, plus Shift for brake).
      throttleInput: function (dt) {
        var rate = 0.55 * dt;
        if (this.down("KeyW")) return rate;
        if (this.down("KeyS")) return -rate;
        return 0;
      },

      // Pitch: ArrowUp = pull (nose up), ArrowDown = push.
      // Returns -1 (pull) .. +1 (push).
      pitchInput: function () {
        if (this.down("ArrowUp")) return -1;
        if (this.down("ArrowDown")) return 1;
        return 0;
      },

      // Roll: ArrowLeft / ArrowRight. Returns -1 (left) .. +1 (right).
      rollInput: function () {
        if (this.down("ArrowLeft")) return -1;
        if (this.down("ArrowRight")) return 1;
        return 0;
      },

      // Rudder: Q/E. Returns -1 (left) .. +1 (right).
      rudderInput: function () {
        if (this.down("KeyQ")) return -1;
        if (this.down("KeyE")) return 1;
        return 0;
      }
    };
    return input;
  }

  global.EMBER_INPUT = { makeInput: makeInput };
})(typeof window !== "undefined" ? window : globalThis);
