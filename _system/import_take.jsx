// import_take.jsx - bring one Flow take into the open shot project (ExtendScript, ES3).
//
// Run through the AE MCP (ae_do, operation eval.run); the code body is:
//   $.evalFile(new File("D:/_SCRIPTS_/_system/import_take.jsx"));
//   return importTake("D:/Biedr/_tmp/take_in/<take name>.json");
// The json is written by D:\Biedr\_tools\take_in.py (copy to genai, X squeeze, label, start time...).
//
// What it does:
//   * guard: the open project file name must equal json.project and comp json.comp must exist,
//     the take file must exist, no layer with the take's name may already be in the comp;
//   * imports the take into FOOTAGE\AI (an existing item for the same file is reused), interprets it at 25 fps,
//     names the footage item and the layer after json.layerName (= the Flow node name);
//   * json.replaces missing: the new layer is added on top of the stack;
//   * json.replaces given: the replaced layer is DUPLICATED and the copy gets the new footage through
//     replaceSource, so the new layer keeps its masks, track matte setting and effects (and the rest of that layer's
//     attributes: blend mode, opacity, parent...). The copy sits directly above the old layer. The old layer then
//     gets label 12 (Brown) and is switched off. Label 15 (Sandstone) is never used.
//   * start time, X/Y scale and label come from the json (scaleMode "multiply_replaces" = chained pass: the
//     measured relative scale (percent, 100 = none) is multiplied by the replaced layer's current scale, corrected for the pixel sizes; startMode "replaces" = the new
//     layer starts where the replaced one starts).
//
// Not done here, on purpose: no save, no open, no render, no purge. The code runs inside the undo group that
// eval.run already opens (do not open another one: opts.ownUndoGroup = true only when running outside eval.run).
// Returns a JSON string: {ok, added:[], switchedOff:[], skipped:[], warnings:[], ...}. Throws on a failed guard
// (before anything is changed).

function importTake(jsonPath, opts) {
    opts = opts || {};
    var REPORT = { ok: false, added: [], switchedOff: [], skipped: [], warnings: [] };

    // ---------------------------------------------------------------- helpers (ES3: no JSON object, no forEach)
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
    function fail(msg) { throw new Error("importTake: " + msg); }
    function baseName(f) { try { return decodeURIComponent(f.name); } catch (e) { return String(f.name); } }
    function lc(s) { return String(s).toLowerCase(); }
    function r4(x) { return Math.round(x * 10000) / 10000; }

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
    function findChildFolder(parent, name) {
        for (var i = 1; i <= parent.numItems; i++) {
            var it = parent.item(i);
            if (it instanceof FolderItem && it.name === name) return it;
        }
        return null;
    }
    function findComp(name) {
        var hits = [];
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof CompItem && it.name === name) hits.push(it);
        }
        if (hits.length === 0) return null;
        for (var j = 0; j < hits.length; j++) { // prefer the one in __MASTER (projects made before 2026-12-22 have _MASTER)
            if (hits[j].parentFolder && (hits[j].parentFolder.name === "__MASTER" || hits[j].parentFolder.name === "_MASTER")) return hits[j];
        }
        return hits[0];
    }
    function findLayer(comp, name) {
        for (var i = 1; i <= comp.numLayers; i++) if (comp.layer(i).name === name) return comp.layer(i);
        return null;
    }
    function findFootageByPath(fsName) {
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof FootageItem && it.mainSource instanceof FileSource && it.mainSource.file &&
                lc(it.mainSource.file.fsName) === lc(fsName)) return it;
        }
        return null;
    }
    function findFootageByName(name) {
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof FootageItem && it.name === name) return it;
        }
        return null;
    }
    function scaleProp(layer) { return layer.property("ADBE Transform Group").property("ADBE Scale"); }
    function transformProp(layer, matchName) { return layer.property("ADBE Transform Group").property(matchName); }

    // ---------------------------------------------------------------- read + guard (nothing is changed yet)
    var cfg = readJson(jsonPath);
    if (cfg.dryRun) fail("the json was written by a --dry-run of take_in.py (take not copied); run take_in.py without --dry-run");
    if (!cfg.layerName || !cfg.take || !cfg.comp || !cfg.project) fail("json misses layerName / take / comp / project");
    if (cfg.label === 15) fail("label 15 (Sandstone) is reserved for precomps");
    if (!app.project || !app.project.file) fail("no saved project is open (project.file is null)");
    var openName = baseName(app.project.file);
    if (lc(openName) !== lc(cfg.project)) fail("open project is '" + openName + "', expected '" + cfg.project + "'");

    var comp = findComp(cfg.comp);
    if (!comp) fail("comp '" + cfg.comp + "' not found in " + openName);
    var takeFile = new File(cfg.take);
    if (!takeFile.exists) fail("take file not found: " + cfg.take);
    if (findLayer(comp, cfg.layerName)) fail("comp '" + comp.name + "' already has a layer named '" + cfg.layerName + "' (already imported?)");

    var oldLayer = null;
    if (cfg.replaces) {
        oldLayer = findLayer(comp, cfg.replaces);
        if (!oldLayer) fail("layer to replace '" + cfg.replaces + "' not found in comp '" + comp.name + "'");
        if (!(oldLayer instanceof AVLayer) || !oldLayer.source) fail("layer '" + cfg.replaces + "' has no footage source");
        if (cfg.scaleMode === "multiply_replaces" && scaleProp(oldLayer).numKeys > 0) {
            fail("layer '" + cfg.replaces + "' has scale keyframes: chained scale cannot be derived, set the scale by hand");
        }
    } else if (cfg.scaleMode === "multiply_replaces" || cfg.startMode === "replaces") {
        fail("json is a chained pass (scaleMode/startMode need the replaced layer) but 'replaces' is empty");
    }
    var existingByName = findFootageByName(cfg.layerName);
    var existingByFile = findFootageByPath(takeFile.fsName);
    if (existingByName && !existingByFile) fail("a footage item named '" + cfg.layerName + "' already exists for another file");
    if (existingByName && existingByFile && existingByName !== existingByFile) fail("footage item name/file mismatch for '" + cfg.layerName + "'");

    if (opts.ownUndoGroup) app.beginUndoGroup("Import take " + cfg.layerName);
    try {
        // ------------------------------------------------------------ footage item in FOOTAGE\AI, 25 fps
        var footageFolder = findChildFolder(app.project.rootFolder, "FOOTAGE");
        if (!footageFolder) {
            footageFolder = app.project.items.addFolder("FOOTAGE");
            REPORT.warnings.push("folder FOOTAGE did not exist: created");
        }
        var aiFolder = findChildFolder(footageFolder, "AI");
        if (!aiFolder) {
            aiFolder = app.project.items.addFolder("AI");
            aiFolder.parentFolder = footageFolder;
            REPORT.warnings.push("folder FOOTAGE\\AI did not exist: created");
        }
        var item = existingByFile;
        if (item) {
            REPORT.skipped.push("footage item for this file already in the project: reused '" + item.name + "'");
        } else {
            var io = new ImportOptions(takeFile);
            item = app.project.importFile(io);
            REPORT.added.push("footage item '" + cfg.layerName + "'");
        }
        item.parentFolder = aiFolder;
        item.name = cfg.layerName;
        item.mainSource.conformFrameRate = (cfg.fps ? cfg.fps : 25);
        if (Math.abs(item.frameRate - (cfg.fps ? cfg.fps : 25)) > 0.001) {
            REPORT.warnings.push("footage frame rate is " + item.frameRate + ", expected 25");
        }

        // ------------------------------------------------------------ the layer
        var layer, oldScale = null, oldStart = null, wasLocked = false;
        if (oldLayer) {
            wasLocked = oldLayer.locked;
            if (wasLocked) oldLayer.locked = false;
            oldScale = scaleProp(oldLayer).value; // [x, y] percent
            oldStart = oldLayer.startTime;
            if (oldLayer.timeRemapEnabled) REPORT.warnings.push("replaced layer had Time Remap: switched off on the new layer");
            if (oldLayer.inPoint > oldStart + 0.0001 || oldLayer.outPoint < oldStart + oldLayer.source.duration - 0.0001) {
                REPORT.warnings.push("replaced layer was trimmed; the new layer is full length (no trim)");
            }
            if (oldLayer.isTrackMatte) REPORT.warnings.push("replaced layer is itself used as a track matte: check the layer it matted");

            layer = oldLayer.duplicate(); // the copy sits directly above the old layer and keeps masks / matte / effects
            layer.replaceSource(item, true);
            try { if (layer.timeRemapEnabled) layer.timeRemapEnabled = false; } catch (eTr) { REPORT.warnings.push("could not switch Time Remap off: " + eTr); }
            if (wasLocked) layer.locked = false;
            layer.enabled = true;
            REPORT.added.push("layer '" + cfg.layerName + "' = copy of '" + oldLayer.name + "' with the new footage (masks, matte, effects kept)");
        } else {
            layer = comp.layers.add(item);
            REPORT.added.push("layer '" + cfg.layerName + "' on top of the stack");
        }
        layer.name = cfg.layerName;

        // start time, full length
        var start = (cfg.startMode === "replaces") ? oldStart : cfg.startTime;
        if (start === null || start === undefined || isNaN(start)) fail("no start time (json startTime empty and startMode is not 'replaces')");
        layer.startTime = start;
        layer.inPoint = start;
        layer.outPoint = start + item.duration;

        // scale / anchor / position
        var sx = cfg.scaleX, sy = cfg.scaleY;
        if (cfg.scaleMode === "multiply_replaces") {
            // chained pass: json scaleX/Y are the measured relative scale in percent (100 = no fix); the old layer's
            // scale is carried over, corrected for a different pixel size of the old and the new footage
            var oldSrc = oldLayer.source;
            sx = oldScale[0] * (oldSrc.width / item.width) * cfg.scaleX / 100;
            sy = oldScale[1] * (oldSrc.height / item.height) * cfg.scaleY / 100;
        }
        var sp = scaleProp(layer);
        if (sp.numKeys > 0) { while (sp.numKeys > 0) sp.removeKey(1); REPORT.warnings.push("scale keyframes of the copied layer removed"); }
        sp.expression = "";
        var curScale = sp.value;
        sp.setValue(curScale.length === 3 ? [sx, sy, curScale[2]] : [sx, sy]);
        if (oldLayer) {
            // the copy inherited the old anchor; the new footage may have another size -> centre the anchor, keep the position
            try {
                var ap = transformProp(layer, "ADBE Anchor Point");
                var pp = transformProp(layer, "ADBE Position");
                var oldAnchorCentred = true;
                if (ap.numKeys === 0) {
                    var oa = transformProp(oldLayer, "ADBE Anchor Point").value;
                    if (Math.abs(oa[0] - oldLayer.source.width / 2) > 1 || Math.abs(oa[1] - oldLayer.source.height / 2) > 1) oldAnchorCentred = false;
                    ap.setValue(layer.threeDLayer ? [item.width / 2, item.height / 2, 0] : [item.width / 2, item.height / 2]);
                } else {
                    REPORT.warnings.push("anchor point is animated on the copied layer: check the framing");
                }
                if (!oldAnchorCentred && pp.numKeys === 0) {
                    pp.setValue(layer.threeDLayer ? [comp.width / 2, comp.height / 2, 0] : [comp.width / 2, comp.height / 2]);
                    REPORT.warnings.push("replaced layer had an off-centre anchor: position reset to the comp centre, check the framing");
                }
                if (pp.numKeys > 0) REPORT.warnings.push("position is animated on the copied layer: check the framing");
            } catch (eAnchor) {
                REPORT.warnings.push("anchor/position not adjusted (" + eAnchor + "): check the framing");
            }
        }
        if (cfg.label !== null && cfg.label !== undefined) layer.label = cfg.label;
        else REPORT.warnings.push("json has no label (kind other): label left as it is");

        // ------------------------------------------------------------ old layer: Brown + off
        if (oldLayer) {
            oldLayer.label = 12; // Brown. Never 15 (Sandstone).
            oldLayer.enabled = false;
            if (wasLocked) oldLayer.locked = true;
            REPORT.switchedOff.push("layer '" + oldLayer.name + "' -> label 12 Brown, switched off");
            if (wasLocked) REPORT.warnings.push("old layer was locked: unlocked while editing, locked again");
        }

        // ------------------------------------------------------------ report
        REPORT.ok = true;
        REPORT.comp = comp.name;
        REPORT.layerIndex = layer.index;
        REPORT.layerName = layer.name;
        REPORT.startTime = r4(layer.startTime);
        REPORT.startFrame25 = Math.round(layer.startTime * 25);
        REPORT.scale = [r4(sx), r4(sy)];
        REPORT.label = layer.label;
        REPORT.footage = { name: item.name, frameRate: item.frameRate, frames: Math.round(item.duration * item.frameRate), size: [item.width, item.height] };
        if (oldLayer) {
            REPORT.masks = layer.property("ADBE Mask Parade") ? layer.property("ADBE Mask Parade").numProperties : 0;
            REPORT.effects = layer.property("ADBE Effect Parade") ? layer.property("ADBE Effect Parade").numProperties : 0;
            REPORT.trackMatte = layer.hasTrackMatte ? (layer.trackMatteLayer ? layer.trackMatteLayer.name : "yes") : "none";
            REPORT.oldScale = [r4(oldScale[0]), r4(oldScale[1])];
        }
    } catch (e) {
        REPORT.ok = false;
        REPORT.error = String(e);
        if (opts.ownUndoGroup) app.endUndoGroup();
        throw e; // eval.run reports it; its undo group can be reverted with project.undo
    }
    if (opts.ownUndoGroup) app.endUndoGroup();
    return toJson(REPORT);
}
