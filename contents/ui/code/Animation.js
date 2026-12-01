.pragma library

var SPEEDS = ["system", "instant", "fast", "normal", "slow"];
var FIXED_MS = { instant: 0, fast: 100, normal: 200, slow: 400 };

function durationMs(speed, systemMs) {
    return FIXED_MS[speed] === undefined ? systemMs : FIXED_MS[speed];
}
