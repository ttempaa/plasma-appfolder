.pragma library

.import "Shell.js" as Shell

// Everything the widget family owns lives under one data dir:
// ~/.local/share/plasma-appfolder/ — appfolder.conf and auto-created launcher folders
var DATA_DIR = "plasma-appfolder";
var FILE = "appfolder.conf";
var GROUP = "General";
var MARGIN_KEYS = ["marginTop", "marginRight", "marginBottom", "marginLeft"];
var ANIMATION_GROUP = "Animation";
var DEFAULTS_GROUP = "Defaults";
var DEFAULTS_KEYS = ["iconSize", "gridMode", "gridMax", "sortMode", "showFrame", "openOnHover"];
// must mirror the <default> entries of these keys in contents/config/main.xml
var BASE_DEFAULTS = {
    iconSize: 0,
    gridMode: "auto",
    gridMax: 3,
    sortMode: "name",
    showFrame: true,
    openOnHover: false
};
// upper bound for a screen margin, shared by the spinboxes and the calibrator
var MAX_MARGIN = 500;

// returns null when a margin is unparsable
function normalize(raw) {
    var vals = {};
    for (var i = 0; i < MARGIN_KEYS.length; ++i) {
        var s = raw[MARGIN_KEYS[i]];
        if (s === undefined || s === "") {
            vals[MARGIN_KEYS[i]] = 0;
            continue;
        }
        var n = parseInt(s, 10);
        if (isNaN(n)) {
            return null;
        }
        vals[MARGIN_KEYS[i]] = Math.max(0, n);
    }
    vals.animationSpeed = raw.animationSpeed || "system";
    var gridModes = ["auto", "2", "3", "4"];
    var sortModes = ["name", "nameDesc", "file"];
    var bools = ["true", "false"];
    vals.defaults = {};
    for (var j = 0; j < DEFAULTS_KEYS.length; ++j) {
        vals.defaults[DEFAULTS_KEYS[j]] = null;
    }
    var size = parseInt(raw.iconSize, 10);
    vals.defaults.iconSize = (!isNaN(size) && size >= 8) ? size : 0;
    if (gridModes.indexOf(raw.gridMode) !== -1) {
        vals.defaults.gridMode = raw.gridMode;
    }
    var gridMax = parseInt(raw.gridMax, 10);
    if (!isNaN(gridMax) && gridMax >= 2 && gridMax <= 4) {
        vals.defaults.gridMax = gridMax;
    }
    if (sortModes.indexOf(raw.sortMode) !== -1) {
        vals.defaults.sortMode = raw.sortMode;
    }
    if (bools.indexOf(raw.showFrame) !== -1) {
        vals.defaults.showFrame = (raw.showFrame === "true");
    }
    if (bools.indexOf(raw.openOnHover) !== -1) {
        vals.defaults.openOnHover = (raw.openOnHover === "true");
    }
    return vals;
}

function quotedDataDir() {
    // shell expression, expanded when the command runs
    return "\"${XDG_DATA_HOME:-$HOME/.local/share}/" + DATA_DIR + "\"";
}

// one cat spawn reads the whole file, the INI is parsed in JS; writes
// shell out to kwriteconfig6
function readAllCmd() {
    return "cat " + quotedDataDir() + "/" + FILE;
}

// creates the data dir and a fresh "applications[-N]" folder and prints
// its path on stdout
function managedFolderCmd() {
    return "d=" + quotedDataDir() + "; mkdir -p \"$d\"; n=applications; i=1;"
        + " while [ -e \"$d/$n\" ]; do i=$((i+1)); n=applications-$i; done;"
        + " mkdir \"$d/$n\" && printf '%s\\n' \"$d/$n\"";
}

// raw: { marginTop: "25"|undefined, iconSize: "96"|undefined, ... };
// keys outside the known groups are ignored, comments included
function parseIni(text) {
    var raw = {};
    var group = "";
    var lines = text.split("\n");
    for (var i = 0; i < lines.length; ++i) {
        var line = lines[i].trim();
        if (line === "" || line.charAt(0) === "#" || line.charAt(0) === ";") {
            continue;
        }
        if (line.charAt(0) === "[") {
            var close = line.indexOf("]");
            group = close > 1 ? line.slice(1, close) : "";
            continue;
        }
        var eq = line.indexOf("=");
        if (eq < 1) {
            continue;
        }
        var k = line.slice(0, eq).trim();
        var v = line.slice(eq + 1).trim();
        if (group === GROUP && MARGIN_KEYS.indexOf(k) !== -1) {
            raw[k] = v;
        } else if (group === DEFAULTS_GROUP && DEFAULTS_KEYS.indexOf(k) !== -1) {
            raw[k] = v;
        } else if (group === ANIMATION_GROUP && k === "speed") {
            raw.animationSpeed = v;
        }
    }
    return raw;
}

function parseAll(stdout) {
    return normalize(parseIni(stdout));
}

// values = { key: plain scalar, ... } of one group
function writeGroupCmd(group, values) {
    var f = quotedDataDir() + "/" + FILE;
    var parts = [];
    for (var k in values) {
        parts.push("kwriteconfig6 --file " + f + " --group " + group
            + " --key " + k + " " + Shell.quote(String(values[k])));
    }
    return parts.join("; ");
}

// defaults = { iconSize, gridMode, gridMax, sortMode, showFrame, openOnHover } — all plain values
function writeDefaultsCmd(defaults) {
    var f = quotedDataDir() + "/" + FILE;
    // the file holds only intentional deviations: a key matching the built-in default is deleted, not written
    var parts = [];
    for (var i = 0; i < DEFAULTS_KEYS.length; ++i) {
        var k = DEFAULTS_KEYS[i];
        var val = defaults[k];
        if (typeof val === "boolean") {
            val = val ? "true" : "false";
        }
        if (String(val) === String(BASE_DEFAULTS[k])) {
            parts.push("kwriteconfig6 --file " + f + " --group " + DEFAULTS_GROUP
                + " --key " + k + " --delete");
        } else {
            parts.push("kwriteconfig6 --file " + f + " --group " + DEFAULTS_GROUP
                + " --key " + k + " " + Shell.quote(String(val)));
        }
    }
    return parts.join("; ");
}
