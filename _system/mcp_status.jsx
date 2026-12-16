// mcp_status.jsx
// Dockable panel: shows whether a Claude agent is working in After Effects
// through the MCP server right now, its task list and the latest AE calls.
//
//   red dot    Agent working in AE  - hands off
//   amber dot  Agent quiet?         - still flagged busy, no AE call for STALE_MIN minutes
//   green dot  Free                 - no agent in After Effects, you can edit
//
// State comes from files written by the Claude Code hook
// mcp_status_hook.js (same folder as this file). The loader
// makes this dockable (Window > MCP Status.jsx).

(function (thisObj) {

    var VERSION = "v0.2";
    // Folder with this panel's files: set by the loader, else where this file runs from.
    var ROOT = (function () {
        try { if ($.global.__mcpStatusRoot && Folder($.global.__mcpStatusRoot).exists) return String($.global.__mcpStatusRoot); } catch (e) {}
        try { var me = new File($.fileName); if (new File(me.parent.fsName + "/mcp_status_hook.js").exists) return me.parent.fsName.replace(/\\/g, "/"); } catch (e2) {}
        return "D:/_SCRIPTS_/_system";
    })();
    var STATUS_DIR = ROOT + "/mcp_status";
    var POLL_MS = 500;
    var STALE_MIN = 15;
    var TASK_ROWS = 8;
    var LOG_ROWS = 6;
    var G = $.global;

    // --- palette (bridge-panel look) -----------------------------------------
    var C = {
        bg:        [0.118, 0.118, 0.118],
        line:      [0.20, 0.20, 0.20],
        text:      [0.90, 0.90, 0.90],
        dim:       [0.55, 0.55, 0.55],
        faint:     [0.38, 0.38, 0.38],
        red:       [0.93, 0.33, 0.31],
        redBg:     [0.24, 0.12, 0.12],
        amber:     [0.95, 0.66, 0.20],
        amberBg:   [0.25, 0.19, 0.08],
        green:     [0.30, 0.78, 0.42],
        greenBg:   [0.10, 0.20, 0.13],
        accent:    [0.62, 0.55, 0.98]
    };

    var KIND = {
        busy:  { dot: C.red,   bg: C.redBg,   fg: C.red,   title: "Agent working in AE", banner: "Hands off \u00B7 the agent is editing this project" },
        stale: { dot: C.amber, bg: C.amberBg, fg: C.amber, title: "Agent quiet?",        banner: "No AE call for " + STALE_MIN + "+ min \u00B7 Clear if the agent is done" },
        free:  { dot: C.green, bg: C.greenBg, fg: C.green, title: "Free",                banner: "No agent in After Effects \u00B7 you can edit" }
    };

    function font(style, size, mono) {
        // only built-in families: named fonts break in some docked panels
        try { return ScriptUI.newFont(mono ? "monospace" : "dialog", style, size); }
        catch (e) { try { return ScriptUI.newFont("dialog", style, size); } catch (e2) { return null; } }
    }
    var F_TITLE = font("BOLD", 14), F_TEXT = font("REGULAR", 12), F_SMALL = font("REGULAR", 11),
        F_BOLD = font("BOLD", 12), F_MONO = font("REGULAR", 11, true);

    function fg(el, rgb) {
        try { el.graphics.foregroundColor = el.graphics.newPen(el.graphics.PenType.SOLID_COLOR, rgb, 1); } catch (e) {}
    }
    function setFont(el, f) {
        if (f) { try { el.graphics.font = f; } catch (e) {} }
    }
    function bg(el, rgb) {
        try { el.graphics.backgroundColor = el.graphics.newBrush(el.graphics.BrushType.SOLID_COLOR, rgb); } catch (e) {}
    }
    function txt(parent, s, f, color, props) {
        var t = props ? parent.add("statictext", undefined, s, props)
                      : parent.add("statictext", undefined, s);
        setFont(t, f);
        fg(t, color);
        t.alignment = ["fill", "center"];
        return t;
    }
    function divider(parent) {
        var d = parent.add("group");
        d.alignment = ["fill", "top"];
        d.preferredSize = [-1, 1];
        d.minimumSize = [10, 1];
        d.maximumSize = [10000, 1];
        bg(d, C.line);
        return d;
    }
    function collapse(el, hidden) {
        el.visible = !hidden;
        el.maximumSize.height = hidden ? 0 : 10000;
    }

    // --- UI ------------------------------------------------------------------
    var win = (thisObj instanceof Panel)
        ? thisObj
        : new Window("palette", "MCP Status", undefined, { resizeable: true });
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.margins = [12, 10, 12, 8];
    win.spacing = 8;
    bg(win, C.bg);

    // status row: dot + title + elapsed
    var head = win.add("group");
    head.orientation = "row";
    head.alignChildren = ["left", "center"];
    head.spacing = 8;
    var dot = head.add("group");
    dot.preferredSize = dot.minimumSize = dot.maximumSize = [10, 10];
    var dotColor = C.green;
    dot.onDraw = function () {
        var g = this.graphics;
        g.newPath();
        g.ellipsePath(0, 0, 10, 10);
        g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, dotColor));
    };
    var titleText = txt(head, "Free", F_TITLE, C.text);
    var elapsedText = head.add("statictext", undefined, "");
    setFont(elapsedText, F_SMALL);
    fg(elapsedText, C.dim);
    elapsedText.alignment = ["right", "center"];
    elapsedText.characters = 8;
    elapsedText.justify = "right";

    var subText = txt(win, "", F_TEXT, C.dim, { multiline: true });

    divider(win);

    // banner
    var banner = win.add("group");
    banner.orientation = "row";
    banner.alignment = ["fill", "top"];
    banner.margins = [10, 6, 10, 6];
    banner.spacing = 10;
    banner.alignChildren = ["left", "center"];

    // pixel mascot: dances while the agent works, idles/blinks when free, sleeps when quiet
    var ART_DIR = ROOT + "/mcp_status_art";   // frames from make_frames.ps1
    function loadImg(name) {
        var f = new File(ART_DIR + "/" + name + ".png");
        if (!f.exists) return null;
        try { return ScriptUI.newImage(f); } catch (e) {}
        try { return ScriptUI.newImage(f.fsName); } catch (e2) {}
        return null;
    }
    var FR = { dance: [], idle: [loadImg("idle_0"), loadImg("idle_1")], sleep: [loadImg("sleep_0"), loadImg("sleep_1")] };
    for (var di = 0; di < 8; di++) FR.dance.push(loadImg("dance_" + di));
    var haveArt = true;
    var allFrames = FR.dance.concat(FR.idle, FR.sleep);
    for (var ai = 0; ai < allFrames.length; ai++) if (!allFrames[ai]) haveArt = false;
    var mascot = haveArt ? banner.add("image", undefined, FR.idle[0]) : null;
    if (mascot) mascot.preferredSize = [72, 52];

    var bannerText = txt(banner, "", F_BOLD, C.green, { multiline: true });
    bannerText.preferredSize = [-1, 34];

    // tasks
    var taskBox = win.add("group");
    taskBox.orientation = "column";
    taskBox.alignChildren = ["fill", "top"];
    taskBox.spacing = 3;
    txt(taskBox, "TASKS", F_SMALL, C.faint);
    var taskRows = [];
    for (var i = 0; i < TASK_ROWS; i++) taskRows.push(txt(taskBox, "", F_TEXT, C.text));

    divider(win);

    // log
    var logBox = win.add("group");
    logBox.orientation = "column";
    logBox.alignChildren = ["fill", "top"];
    logBox.spacing = 3;
    var logRows = [];
    for (var j = 0; j < LOG_ROWS; j++) logRows.push(txt(logBox, "", F_MONO, C.dim));

    divider(win);

    // click guard toggle
    var GUARD_FLAG = STATUS_DIR + "/guard.on";
    var GUARD_START = ROOT + "/mcp_guard_start.vbs";   // runs mcp_guard.ps1 hidden, detached
    var guardChk = win.add("checkbox", undefined, "Block my clicks while the agent works");
    setFont(guardChk, F_TEXT);
    fg(guardChk, C.text);
    guardChk.helpTip = "Dims the After Effects window while an agent works in it (with a dancing mascot):\n" +
                       "clicks and keys don't reach AE, and focus goes back to the app you were typing in.\n" +
                       "Double-click the dimmed area to unlock until the agent turn ends.";

    function launchGuard() {
        // callSystem instead of File.execute(): execute() shows AE's "executing files"
        // prompt every time (Artem chose callSystem, 2026-12-09). wscript returns at once.
        try { system.callSystem('wscript.exe "' + new File(GUARD_START).fsName + '"'); } catch (e) {}
    }
    function setGuard(on) {
        var f = new File(GUARD_FLAG);
        if (on) {
            var dir = new Folder(STATUS_DIR);
            if (!dir.exists) dir.create();
            f.encoding = "UTF-8";
            if (f.open("w")) { f.write("on\n"); f.close(); }
            launchGuard();             // single instance: a second copy exits at once
        } else if (f.exists) {
            f.remove();                // the guard sees the flag gone and quits
        }
    }
    guardChk.onClick = function () { setGuard(this.value); };

    divider(win);

    // footer
    var foot = win.add("group");
    foot.orientation = "row";
    foot.alignChildren = ["left", "center"];
    foot.spacing = 6;
    var footText = txt(foot, "", F_SMALL, C.faint);
    var clearBtn = foot.add("button", undefined, "Clear");
    clearBtn.alignment = ["right", "center"];
    clearBtn.preferredSize = [48, 20];
    clearBtn.helpTip = "Force Free: removes stale busy flags (e.g. after an interrupted agent turn).\nThe next After Effects call of an agent turns it red again.";

    // --- file reading --------------------------------------------------------
    function readText(file) {
        try {
            file.encoding = "UTF-8";
            if (!file.open("r")) return "";
            var s = file.read();
            file.close();
            return s;
        } catch (e) { try { file.close(); } catch (e2) {} return ""; }
    }

    function readKv(file) {
        var out = {}, lines = readText(file).split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
            var k = lines[i].indexOf("=");
            if (k > 0) out[lines[i].substring(0, k)] = lines[i].substring(k + 1);
        }
        return out;
    }

    function readSessions() {
        var dir = new Folder(STATUS_DIR);
        if (!dir.exists) return [];
        var files = dir.getFiles("*.txt"), list = [];
        for (var i = 0; i < files.length; i++) {
            if (!(files[i] instanceof File)) continue;
            var kv = readKv(files[i]);
            if (kv.state === "busy") list.push(kv);
        }
        return list;
    }

    // re-read a file only when its modified time changes
    var cache = {};
    function cachedLines(path) {
        var f = new File(path);
        if (!f.exists) { cache[path] = null; return []; }
        var stamp = f.modified ? f.modified.getTime() + ":" + f.length : "";
        var c = cache[path];
        if (!c || c.stamp !== stamp) {
            var raw = readText(f).split(/\r?\n/), lines = [];
            for (var i = 0; i < raw.length; i++) if (raw[i] !== "") lines.push(raw[i]);
            cache[path] = c = { stamp: stamp, lines: lines };
        }
        return c.lines;
    }

    // --- helpers -------------------------------------------------------------
    function baseName(p) {
        var parts = String(p || "").split(/[\\\/]/);
        for (var i = parts.length - 1; i >= 0; i--) if (parts[i] !== "") return parts[i];
        return "";
    }
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    function clock(ms) { var d = new Date(ms); return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()); }
    function ago(ms) {
        var s = Math.max(0, Math.round(ms / 1000));
        if (s < 60) return s + " s";
        var m = Math.floor(s / 60);
        if (m < 60) return m + " min";
        return Math.floor(m / 60) + " h " + (m % 60) + " m";
    }
    function secs(ms) { var n = parseInt(ms, 10); return isNaN(n) ? "" : (n < 1000 ? n + " ms" : (n / 1000).toFixed(1) + " s"); }

    function projectLine() {
        try {
            var p = app.project, name = p && p.file ? p.file.name : "Untitled project";
            var comp = p && p.activeItem instanceof CompItem ? p.activeItem.name : "";
            return decodeURI(name) + (comp ? "  \u00B7  " + comp : "");
        } catch (e) { return ""; }
    }

    // --- render --------------------------------------------------------------
    var shownKind = null, shownLayout = "", pulse = false;
    var shownPlan = null, shownTasks = 0, shownLogSig = null, shownLogN = 0;

    function repaintDot() { try { dot.hide(); dot.show(); } catch (e) {} }

    function setKind(kind) {
        if (kind === shownKind) return;
        shownKind = kind;
        var k = KIND[kind];
        titleText.text = k.title;
        bannerText.text = k.banner;
        bg(banner, k.bg);
        fg(bannerText, k.fg);
        dotColor = k.dot;
        if (kind === "busy") startAnim();
        else { stopAnim(); setMascot(kind === "stale" ? FR.sleep[0] : FR.idle[0]); }
        try { banner.hide(); banner.show(); } catch (e) {}
        repaintDot();
    }

    // --- mascot animation ----------------------------------------------------
    var ANIM_MS = 110, animFrame = 0, shownImg = null, slowTick = 0;

    function setMascot(img) {
        if (!mascot || !img || img === shownImg) return;
        shownImg = img;
        try { mascot.image = img; } catch (e) {}
    }
    function stopAnim() {
        if (G.__mcpAnimTaskId) {
            try { app.cancelTask(G.__mcpAnimTaskId); } catch (e) {}
            G.__mcpAnimTaskId = 0;
        }
    }
    function startAnim() {
        if (!mascot || G.__mcpAnimTaskId) return;
        G.__mcpAnimTaskId = app.scheduleTask("$.global.__mcpAnimTick()", ANIM_MS, true);
    }
    G.__mcpAnimTick = function () {
        try {
            if (!win.visible) return;
            animFrame = (animFrame + 1) % FR.dance.length;
            setMascot(FR.dance[animFrame]);
        } catch (e) { stopAnim(); }
    };
    // idle blink / sleeping z, driven by the 500 ms status tick
    function slowMascot(kind) {
        slowTick++;
        if (kind === "free")  setMascot(FR.idle[slowTick % 10 === 0 ? 1 : 0]);
        if (kind === "stale") setMascot(FR.sleep[Math.floor(slowTick / 2) % 2]);
    }

    function renderTasks(planLines) {
        var n = Math.min(planLines.length, TASK_ROWS);
        for (var i = 0; i < TASK_ROWS; i++) {
            var row = taskRows[i];
            if (i >= n) { row.text = ""; continue; }
            var s = planLines[i], code = s.charAt(0), label = s.substring(2);
            if (code === "d")      { row.text = "\u2713  " + label; fg(row, C.faint); setFont(row, F_TEXT); }
            else if (code === "r") { row.text = "\u25B8  " + label; fg(row, C.accent); setFont(row, F_BOLD); }
            else                   { row.text = "\u25CB  " + label; fg(row, C.dim); setFont(row, F_TEXT); }
        }
        return n;
    }

    function renderLog(lines) {
        var start = Math.max(0, lines.length - LOG_ROWS), rows = lines.slice(start);
        for (var i = 0; i < LOG_ROWS; i++) {
            var row = logRows[i];
            var p = rows[rows.length - 1 - i];   // newest on top
            if (!p) { row.text = ""; continue; }
            var f = p.split("|");                // ts|sid|label|kind|tool|extra
            var t = clock(+f[0]), kind = f[3];
            if (kind === "run")       { row.text = t + "  \u25B8 " + f[4];                         fg(row, C.amber); }
            else if (kind === "done") { row.text = t + "  \u2713 " + f[4] + "  " + secs(f[5]);     fg(row, C.dim); }
            else if (kind === "fail") { row.text = t + "  ✗ " + f[4] + "  failed";              fg(row, C.red); }
            else if (kind === "free") { row.text = t + "  \u25CF " + f[2] + " finished \u00B7 free"; fg(row, C.green); }
            else                      { row.text = t + "  " + f[3] + " " + f[4];                    fg(row, C.dim); }
        }
        return rows.length;
    }

    function update() {
        var now = new Date().getTime();
        var sessions = readSessions();
        var kind = "free", newest = null, running = false;

        if (sessions.length) {
            newest = sessions[0];
            for (var i = 0; i < sessions.length; i++) {
                if ((+sessions[i].last || 0) > (+newest.last || 0)) newest = sessions[i];
                if (sessions[i].phase === "running") running = true;
            }
            var idle = now - (+newest.last || now);
            kind = (!running && idle > STALE_MIN * 60000) ? "stale" : "busy";
        }
        setKind(kind);
        slowMascot(kind);

        // pulsing dot while an AE call is running
        var wantPulse = running && !pulse;
        if (running || pulse) {
            pulse = wantPulse;
            dotColor = pulse ? [KIND.busy.dot[0] * 0.55, KIND.busy.dot[1] * 0.55, KIND.busy.dot[2] * 0.55] : KIND[kind].dot;
            repaintDot();
        }

        var sub = projectLine();
        if (newest) {
            var who = baseName(newest.cwd) || "agent";
            if (sessions.length > 1) who = sessions.length + " sessions";
            sub = who + "  \u00B7  " + (running ? newest.tool : "last: " + newest.tool) + (sub ? "\n" + sub : "");
            elapsedText.text = ago(now - (+newest.since || now));
        } else {
            elapsedText.text = "";
        }
        if (subText.text !== sub) subText.text = sub;

        // tasks and log are repainted only when their content changes
        var plan = newest ? cachedLines(STATUS_DIR + "/" + newest.session + ".plan") : [];
        var planSig = plan.join("\n");
        if (planSig !== shownPlan) { shownPlan = planSig; shownTasks = renderTasks(plan); }
        var logLines = cachedLines(STATUS_DIR + "/events.log");
        var logSig = logLines.slice(-LOG_ROWS).join("\n");
        if (logSig !== shownLogSig) { shownLogSig = logSig; shownLogN = renderLog(logLines); }
        var nTasks = shownTasks, nLog = shownLogN;

        // collapse empty rows; relayout only when the shape changes
        var shape = nTasks + ":" + nLog + ":" + (sub.indexOf("\n") >= 0 ? 2 : 1);
        if (shape !== shownLayout) {
            shownLayout = shape;
            collapse(taskBox, nTasks === 0);
            for (var t = 0; t < TASK_ROWS; t++) collapse(taskRows[t], t >= nTasks);
            for (var l = 0; l < LOG_ROWS; l++) collapse(logRows[l], l >= nLog);
            subText.preferredSize.height = (sub.indexOf("\n") >= 0 ? 32 : 16);
            try { win.layout.layout(true); win.layout.resize(); } catch (e) {}
        }

        footText.text = (newest ? (newest.calls || 0) + " calls" : "idle") + "  \u00B7  " + clock(now) + "  \u00B7  " + VERSION;
    }

    // --- polling -------------------------------------------------------------
    function stopPolling() {
        if (G.__mcpStatusTaskId) {
            try { app.cancelTask(G.__mcpStatusTaskId); } catch (e) {}
            G.__mcpStatusTaskId = 0;
        }
    }

    G.__mcpStatusTick = function () {
        try {
            if (!win.visible) return;   // hidden tab: skip, keep polling
            update();
        } catch (e) {
            stopPolling();              // panel is gone
            stopAnim();
        }
    };

    clearBtn.onClick = function () {
        var dir = new Folder(STATUS_DIR);
        if (dir.exists) {
            var files = dir.getFiles(function (f) { return f instanceof File && /\.(txt|plan|json)$/i.test(f.name); });
            for (var i = 0; i < files.length; i++) { try { files[i].remove(); } catch (e) {} }
        }
        update();
    };

    win.onClose = function () { stopPolling(); stopAnim(); };
    win.onResizing = win.onResize = function () { try { this.layout.resize(); } catch (e) {} };

    guardChk.value = new File(GUARD_FLAG).exists;

    stopPolling();   // panel reopened: drop the old timers first
    stopAnim();
    update();
    G.__mcpStatusTaskId = app.scheduleTask("$.global.__mcpStatusTick()", POLL_MS, true);

    if (win instanceof Window) {
        win.center();
        win.show();
    } else {
        win.layout.layout(true);
    }

    // restore the guard after an AE restart - last, so a Cancel in AE's
    // "executing files" prompt (which halts the script) can't stop the panel
    if (guardChk.value) launchGuard();

})(typeof thisObj !== "undefined" ? thisObj : this);
