// new_shot_project.jsx - build the standard shot project in an EMPTY After Effects project (ExtendScript, ES3).
//
// Run through the AE MCP, after `project.new` (the project must be empty and not saved yet); the code body is:
//   $.evalFile(new File("D:/_SCRIPTS_/_system/new_shot_project.jsx"));
//   return newShotProject("D:/Biedr/_tmp/new_shot/<shot>_project.json");
// The json is written by D:\Biedr\_tools\new_shot_project.py from the shot record (plate, TC, frames, edit range).
// Then save with the MCP (ae_save_project) to json.aep. Nothing is saved, opened or rendered here.
//
// What it builds (rules: D:\Biedr\_tools\cards\shot_tech.md, "Project"):
//   * project: 16 bpc, working space "Rec.709 Gamma 2.4";
//   * folders __MASTER (two underscores, Artem 2026-12-22; older projects have _MASTER), OUT, FOOTAGE\ORIGINAL, FOOTAGE\AI, REFS, TECH (TECH label Purple 10);
//   * the plate in FOOTAGE\ORIGINAL (25 fps), refs in REFS;
//   * __MASTER\<shot>: plate size, 25 fps, length = plate frames, start TC = plate TC (nudged 0.1 frame later against
//     the float trap), plate layer "<shot>_plate" from 0, comp markers "EDIT IN <date>" / "EDIT OUT", work area = edit
//     range, label Yellow 2, comment "IN PROGRESS";
//   * OUT\OUT_<shot>: same size, length and start TC, the shot comp nested at 0.
// Returns a JSON string {ok, comp, out, startTc, frames, markers, workArea, bpc, workingSpace, warnings}.
// Throws before anything is changed when a guard fails (project not empty, plate missing, bad json).

function newShotProject(jsonPath) {
    var REPORT = { ok: false, warnings: [], markers: [] };

    // ---------------------------------------------------------------- helpers (ES3: no JSON object)
    function jsonQuote(s) {
        s = String(s);
        var out = "";
        for (var i = 0; i < s.length; i++) {
            var c = s.charAt(i), code = s.charCodeAt(i);
            if (c === "\\") out += "\\\\";
            else if (c === "\"") out += "\\\"";
            else if (c === "\n") out += "\\n";
            else if (c === "\r") out += "\\r";
            else if (c === "\t") out += "\\t";
            else if (code < 32) out += "\\u" + ("0000" + code.toString(16)).slice(-4);
            else out += c;
        }
        return "\"" + out + "\"";
    }
    function toJson(v) {
        if (v === null || v === undefined) return "null";
        var t = typeof v;
        if (t === "number") return isFinite(v) ? String(v) : "null";
        if (t === "boolean") return v ? "true" : "false";
        if (t === "string") return jsonQuote(v);
        if (v instanceof Array) {
            var a = [];
            for (var i = 0; i < v.length; i++) a.push(toJson(v[i]));
            return "[" + a.join(",") + "]";
        }
        var p = [];
        for (var k in v) if (v.hasOwnProperty(k)) p.push(jsonQuote(k) + ":" + toJson(v[k]));
        return "{" + p.join(",") + "}";
    }
    function fail(msg) { throw new Error("newShotProject: " + msg); }
    function readJson(path) {
        var f = new File(path);
        if (!f.exists) fail("json not found: " + path);
        f.encoding = "UTF-8";
        if (!f.open("r")) fail("cannot open json: " + path);
        var txt = f.read();
        f.close();
        if (txt.charCodeAt(0) === 0xFEFF) txt = txt.substr(1);
        var cfg;
        try { cfg = eval("(" + txt + ")"); } catch (e) { fail("json does not parse: " + e); }
        return cfg;
    }
    function importFile(path, folder) {
        var io = new ImportOptions(new File(path));
        if (io.canImportAs(ImportAsType.FOOTAGE)) io.importAs = ImportAsType.FOOTAGE;
        var it = app.project.importFile(io);
        it.parentFolder = folder;
        return it;
    }

    // ---------------------------------------------------------------- guards (nothing changed yet)
    var cfg = readJson(jsonPath);
    var need = ["shot", "plate", "plateTcFrames", "plateFrames", "fps", "width", "height"];
    for (var n = 0; n < need.length; n++) {
        if (cfg[need[n]] === undefined || cfg[need[n]] === null || cfg[need[n]] === "") fail("json has no " + need[n]);
    }
    if (app.project.numItems !== 0) fail("the open project is not empty (" + app.project.numItems + " items): run project.new first");
    if (app.project.file !== null) fail("the open project is already saved as " + app.project.file.fsName + ": run project.new first");
    var plateFile = new File(cfg.plate);
    if (!plateFile.exists) fail("plate not found: " + cfg.plate);
    var fps = cfg.fps, frames = cfg.plateFrames, shot = String(cfg.shot);
    var edits = cfg.edits || [];
    for (var e0 = 0; e0 < edits.length; e0++) {
        if (edits[e0]["in"] < 0 || edits[e0].out > frames - 1 || edits[e0]["in"] > edits[e0].out) {
            fail("edit range " + edits[e0]["in"] + "-" + edits[e0].out + " is outside the plate (0-" + (frames - 1) + ")");
        }
    }

    // ---------------------------------------------------------------- project settings
    app.project.bitsPerChannel = 16;
    try { app.project.workingSpace = cfg.workingSpace || "Rec.709 Gamma 2.4"; } catch (eWs) { REPORT.warnings.push("working space not set: " + eWs); }
    REPORT.bpc = app.project.bitsPerChannel;
    REPORT.workingSpace = app.project.workingSpace;
    if (REPORT.workingSpace !== (cfg.workingSpace || "Rec.709 Gamma 2.4")) REPORT.warnings.push("working space is '" + REPORT.workingSpace + "'");

    // ---------------------------------------------------------------- folders
    var root = app.project.rootFolder;
    var fMaster = app.project.items.addFolder("__MASTER");
    var fOut = app.project.items.addFolder("OUT");
    var fFootage = app.project.items.addFolder("FOOTAGE");
    var fOrig = app.project.items.addFolder("ORIGINAL"); fOrig.parentFolder = fFootage;
    var fAi = app.project.items.addFolder("AI"); fAi.parentFolder = fFootage;
    var fRefs = app.project.items.addFolder("REFS");
    var fTech = app.project.items.addFolder("TECH"); fTech.label = 10;

    // ---------------------------------------------------------------- plate
    var plate = importFile(cfg.plate, fOrig);
    try {
        if (Math.abs(plate.mainSource.nativeFrameRate - fps) > 0.001) {
            plate.mainSource.conformFrameRate = fps;
            REPORT.warnings.push("plate is " + plate.mainSource.nativeFrameRate + " fps, conformed to " + fps);
        }
    } catch (eFr) { REPORT.warnings.push("plate frame rate not checked: " + eFr); }
    var plateFramesAe = Math.round(plate.duration * fps);
    if (plateFramesAe !== frames) REPORT.warnings.push("plate has " + plateFramesAe + " frames in AE, json says " + frames);
    if (plate.width !== cfg.width || plate.height !== cfg.height) {
        REPORT.warnings.push("plate is " + plate.width + "x" + plate.height + ", json says " + cfg.width + "x" + cfg.height);
    }

    // ---------------------------------------------------------------- shot comp
    var dur = frames / fps;
    var startTime = (cfg.plateTcFrames + 0.1) / fps;   // 0.1 frame later: an exact value can land one frame early
    var comp = app.project.items.addComp(shot, cfg.width, cfg.height, 1, dur, fps);
    comp.parentFolder = fMaster;
    comp.displayStartTime = startTime;
    var pl = comp.layers.add(plate);
    pl.name = shot + "_plate";
    pl.startTime = 0;
    comp.label = 2;
    comp.comment = "IN PROGRESS";
    var lo = null, hi = null;
    for (var e = 0; e < edits.length; e++) {
        var ed = edits[e];
        var tag = (ed.date ? " " + ed.date : "") + (ed.tag ? " " + ed.tag : "");
        comp.markerProperty.setValueAtTime(ed["in"] / fps, new MarkerValue("EDIT IN" + tag));
        comp.markerProperty.setValueAtTime(ed.out / fps, new MarkerValue("EDIT OUT" + (ed.tag ? " " + ed.tag : "")));
        REPORT.markers.push({ "in": ed["in"], out: ed.out, label: "EDIT IN" + tag });
        if (ed.workArea !== false) {
            if (lo === null || ed["in"] < lo) lo = ed["in"];
            if (hi === null || ed.out > hi) hi = ed.out;
        }
    }
    if (lo !== null) {
        comp.workAreaStart = lo / fps;
        comp.workAreaDuration = (hi - lo + 1) / fps;
        REPORT.workArea = [lo, hi];
    } else {
        REPORT.warnings.push("no edit range in the json: no EDIT markers, work area = whole comp");
    }

    // ---------------------------------------------------------------- release comp
    var outComp = app.project.items.addComp("OUT_" + shot, cfg.width, cfg.height, 1, dur, fps);
    outComp.parentFolder = fOut;
    outComp.displayStartTime = startTime;
    var nested = outComp.layers.add(comp);
    nested.startTime = 0;

    // ---------------------------------------------------------------- refs
    var refs = cfg.refs || [];
    REPORT.refs = 0;
    for (var r = 0; r < refs.length; r++) {
        try { importFile(refs[r], fRefs); REPORT.refs++; } catch (eRef) { REPORT.warnings.push("ref not imported: " + refs[r] + " (" + eRef + ")"); }
    }

    // ---------------------------------------------------------------- report
    REPORT.comp = "__MASTER\\" + comp.name;
    REPORT.out = "OUT\\" + outComp.name;
    REPORT.frames = Math.round(comp.duration * fps);
    REPORT.startTc = timeToCurrentFormat(comp.displayStartTime, fps);
    REPORT.outStartTc = timeToCurrentFormat(outComp.displayStartTime, fps);
    REPORT.expectTc = cfg.plateTc || "";
    if (cfg.plateTc && REPORT.startTc.replace(/;/g, ":") !== cfg.plateTc) {
        REPORT.warnings.push("comp start TC reads " + REPORT.startTc + ", plate TC is " + cfg.plateTc);
    }
    REPORT.saveAs = cfg.aep || "";
    REPORT.ok = true;
    return toJson(REPORT);
}
