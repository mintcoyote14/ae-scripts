// mcp_status_hook.js
// Claude Code hook: feeds the "MCP Status" After Effects panel and keeps the AE slot.
//
//   PreToolUse  mcp__aftereffects__*   -> take / check the AE slot (LOCK_FILE),
//                                         <sid>.txt  state=busy, phase=running ; log "run"
//   PostToolUse mcp__aftereffects__*   -> <sid>.txt  phase=done                ; log "done"
//   PreToolUse  mcp__ccd_turn__update_plan / wrap_up, TodoWrite -> <sid>.plan (agent task list)
//   Stop / SessionEnd / UserPromptSubmit -> <sid>.txt, <sid>.plan and own AE slot removed ; log "free"
//
// Files live in STATUS_DIR. The panel is red while any <sid>.txt exists.
// AE queue (2026-12-16): a PreToolUse on mcp__aftereffects__* is DENIED while
// another session holds AE (fresh <sid>.txt, see otherHolder). Otherwise the
// hook never blocks: always exits 0 and prints nothing.
//
// AE slot lock (2026-12-19): the hook keeps D:\Biedr\_tools\ae_slot.txt itself.
// One line, four fields separated by " | ":
//   auto  | <session id> | <ISO local time> | <note>   written by this hook
//   Artem | manual       | <ISO local time> | <project> written by AE_Slot_Toggle.jsx
// Any other line (hand-made by an old-protocol session or Synchro) is ignored here.
// Env overrides for tests: MCP_STATUS_DIR, AE_SLOT_FILE.

var fs = require("fs");
var path = require("path");

// State lives next to this script; the AE MCP tool prefix can be passed as the
// first argument (e.g. node mcp_status_hook.js mcp__aftereffects__).
var STATUS_DIR = process.env.MCP_STATUS_DIR || path.join(__dirname, "mcp_status");
var LOCK_FILE = process.env.AE_SLOT_FILE || "D:\\Biedr\\_tools\\ae_slot.txt";
var LOG_FILE = path.join(STATUS_DIR, "events.log");
var LOG_MAX_BYTES = 64 * 1024;
var LOG_KEEP_LINES = 300;
var AE_PREFIX = process.argv[2] || "mcp__aftereffects__";

// ---- AE resident agent watchdog (2026-12-20)
// The agent (mcp-aftereffects, pull mode) keeps After Effects in the background. Its polling task can die while
// After Effects keeps running: then every MCP call starts AfterFX.exe -r and AE jumps to the front on each call.
// Before an AE call: no live heartbeat and AE is running -> start the agent again (one start, rate-limited) and give
// it a few seconds, so this call already goes through the agent. Never blocks a call; any error is swallowed.
// Env overrides for tests: AE_AGENT_INSTANCES (heartbeat folder), AE_AGENT_DRYRUN=1 (no process check, no start).
var AGENT_INSTANCES = process.env.AE_AGENT_INSTANCES ||
    path.join(require("os").tmpdir(), "mcp-aftereffects", "runtime", "instances");
var AGENT_START_JSX = "D:\\_SCRIPTS_\\_system\\mcp_agent_start.jsx";
var AGENT_EXE = process.env.AE_MCP_EXE || "C:\\Program Files\\Adobe\\Adobe After Effects 2027\\Support Files\\AfterFX.exe";
var AGENT_LIVE_MS = 20 * 1000;
var AGENT_BUSY_MS = 90 * 60 * 1000;
var AGENT_RETRY_MS = 30 * 1000;   // 2026-12-23: was 3 min; without an agent every call pops AE up anyway
var AGENT_WAIT_MS = 5000;

function agentAlive(now) {
    var dirs;
    try { dirs = fs.readdirSync(AGENT_INSTANCES); } catch (e) { return false; }
    for (var i = 0; i < dirs.length; i++) {
        var hb = path.join(AGENT_INSTANCES, dirs[i], "heartbeat.json");
        try {
            var age = now - fs.statSync(hb).mtimeMs;
            if (age < AGENT_LIVE_MS) return true;
            if (age < AGENT_BUSY_MS && JSON.parse(fs.readFileSync(hb, "utf8")).busy === true) return true;
        } catch (e) { /* no heartbeat in this folder */ }
    }
    return false;
}

function aeRunning() {
    try {
        var out = require("child_process").execFileSync("tasklist", ["/FI", "IMAGENAME eq AfterFX.exe", "/NH"],
            { timeout: 4000, windowsHide: true, encoding: "utf8" });
        return /AfterFX\.exe/i.test(out);
    } catch (e) { return false; }
}

function ensureAgent(sid, label, shown, now) {
    if (agentAlive(now)) return;
    var stamp = path.join(STATUS_DIR, "agent_restart.stamp");
    try { if (now - fs.statSync(stamp).mtimeMs < AGENT_RETRY_MS) return; } catch (e) { /* no stamp yet */ }
    var dry = process.env.AE_AGENT_DRYRUN === "1";
    if (!dry && (!fs.existsSync(AGENT_START_JSX) || !fs.existsSync(AGENT_EXE) || !aeRunning())) return;
    try { fs.writeFileSync(stamp, String(now)); } catch (e) {}
    if (dry) { log("agent", sid, label, shown, "restart requested (dry run)"); return; }
    try {
        var child = require("child_process").spawn(AGENT_EXE, ["-r", AGENT_START_JSX],
            { detached: true, stdio: "ignore", windowsHide: true });
        child.unref();
    } catch (e) { log("agent", sid, label, shown, "restart failed: " + clean(String(e)).slice(0, 120)); return; }
    var until = Date.now() + AGENT_WAIT_MS, up = false;
    while (Date.now() < until) { sleepMs(250); if (agentAlive(Date.now())) { up = true; break; } }
    log("agent", sid, label, shown, up ? "no live heartbeat: agent restarted" : "no live heartbeat: restart sent, agent not up yet");
}

function readStdin() {
    try { return fs.readFileSync(0, "utf8"); } catch (e) { return ""; }
}

function readKv(file) {
    var out = {};
    try {
        fs.readFileSync(file, "utf8").split(/\r?\n/).forEach(function (line) {
            var i = line.indexOf("=");
            if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
        });
    } catch (e) {}
    return out;
}

function clean(s) {
    return String(s == null ? "" : s).replace(/[\r\n|=]/g, " ").slice(0, 200);
}

function writeAtomic(file, text) {
    var tmp = file + ".tmp";
    fs.writeFileSync(tmp, text, "utf8");
    fs.renameSync(tmp, file);
}

function baseName(p) {
    var parts = String(p || "").split(/[\\\/]/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : "agent";
}

function log(kind, sid, label, tool, extra) {
    try {
        fs.appendFileSync(LOG_FILE, [Date.now(), sid, clean(label), kind, clean(tool), clean(extra || "")].join("|") + "\n", "utf8");
        if (fs.statSync(LOG_FILE).size > LOG_MAX_BYTES) {
            var lines = fs.readFileSync(LOG_FILE, "utf8").split("\n").filter(Boolean);
            writeAtomic(LOG_FILE, lines.slice(-LOG_KEEP_LINES).join("\n") + "\n");
        }
    } catch (e) {}
}

function pad2(n) { return (n < 10 ? "0" : "") + n; }

// ISO local time without zone: 2026-12-19T17:05:01
function isoLocal(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" +
        pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
}

// --- agent task list ---------------------------------------------------------
function loadPlan(sid) {
    try { return JSON.parse(fs.readFileSync(path.join(STATUS_DIR, sid + ".plan.json"), "utf8")); }
    catch (e) { return []; }
}

function savePlan(sid, items) {
    writeAtomic(path.join(STATUS_DIR, sid + ".plan.json"), JSON.stringify(items));
    // Plain text copy for the panel (ExtendScript has no JSON): "<d|r|p>|<text>"
    var code = { completed: "d", in_progress: "r", pending: "p" };
    writeAtomic(path.join(STATUS_DIR, sid + ".plan"),
        items.map(function (it) { return (code[it.status] || "p") + "|" + clean(it.content); }).join("\n") + "\n");
}

function updatePlan(sid, tool, input) {
    var items = loadPlan(sid);
    input = input || {};

    if (tool === "TodoWrite" && Array.isArray(input.todos)) {
        items = input.todos.map(function (t) { return { content: t.content || t.activeForm || "", status: t.status || "pending" }; });
    } else if (/wrap_up$/.test(tool)) {
        items.forEach(function (it) { it.status = "completed"; });
    } else {
        if (Array.isArray(input.items)) {
            items = input.items.map(function (t) { return { content: t.content || "", status: t.status || "pending" }; });
        }
        if (input.advance) {
            var cur = -1;
            items.forEach(function (it, i) { if (cur < 0 && it.status === "in_progress") cur = i; });
            if (cur >= 0) items[cur].status = "completed";
            for (var i = Math.max(cur, 0); i < items.length; i++) {
                if (items[i].status === "pending") { items[i].status = "in_progress"; break; }
            }
        }
        if (Array.isArray(input.done)) {
            input.done.forEach(function (n) { if (items[n - 1]) items[n - 1].status = "completed"; });
        }
        if (typeof input.start === "number" && items[input.start - 1]) {
            items.forEach(function (it) { if (it.status === "in_progress") it.status = "pending"; });
            items[input.start - 1].status = "in_progress";
        }
    }
    if (items.length) savePlan(sid, items);
}

// --- AE queue: one session at a time ------------------------------------------
// Another session "holds" AE while its <sid>.txt exists (removed on its Stop /
// SessionEnd) and is fresh: a call still running counts for RUNNING_STALE_MS,
// a finished call for IDLE_STALE_MS (then a crashed or wandered-off holder no
// longer blocks).
var IDLE_STALE_MS = 3 * 60 * 1000;   // 12-17: was 10 min; branches report "AE free" before their turn ends, 3 min idle is enough
var RUNNING_STALE_MS = 90 * 60 * 1000;
// AE slot lock (12-19): an `auto` lock of another session is live this long after its last AE call.
var LOCK_IDLE_STALE_MS = 10 * 60 * 1000;
var LOCK_RUNNING_STALE_MS = 90 * 60 * 1000;
var LOCK_GRACE_MS = 15 * 1000;

function otherHolder(sid, now) {
    var best = null;
    var files;
    try { files = fs.readdirSync(STATUS_DIR); } catch (e) { return null; }
    files.forEach(function (f) {
        if (!/\.txt$/.test(f) || f === sid + ".txt") return;
        var kv = readKv(path.join(STATUS_DIR, f));
        var last = parseInt(kv.last, 10) || 0;
        var limit = kv.phase === "running" ? RUNNING_STALE_MS : IDLE_STALE_MS;
        if (!last || now - last > limit) return;
        kv.session = kv.session || f.replace(/\.txt$/, "");
        if (!best || last > (parseInt(best.last, 10) || 0)) best = kv;
    });
    return best;
}

// --- AE slot lock file --------------------------------------------------------
function sleepMs(ms) {
    try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (e) {}
}

// Returns { raw, f: [fields] } or null when the file does not exist / cannot be read.
// An empty file is a lock still being written by another hook: wait a moment for it.
function readLock() {
    for (var i = 0; i < 4; i++) {
        var raw;
        try { raw = fs.readFileSync(LOCK_FILE, "utf8"); }
        catch (e) { return null; }
        var line = raw.split(/\r?\n/)[0].replace(/^\uFEFF/, "");
        if (line.trim() !== "" || i === 3) {
            return { raw: raw, f: line.split("|").map(function (x) { return x.trim(); }) };
        }
        sleepMs(30);
    }
    return null;
}

function lockKind(lock) {
    var first = (lock.f[0] || "").toLowerCase();
    if (first === "artem") return "artem";
    if (first === "auto" && lock.f[1]) return "auto";
    return "other";
}

function lockLine(sid, now) {
    return "auto | " + sid + " | " + isoLocal(now) +
        " | held by the session whose AE call created this line (hook). If your own AE call just succeeded, the slot is yours: do not create or delete this file.";
}

// true = created; false = file exists (EEXIST); null = cannot write (fail open)
function createLock(sid, now) {
    var fd;
    try { fd = fs.openSync(LOCK_FILE, "wx"); }
    catch (e) { return e && e.code === "EEXIST" ? false : null; }
    try { fs.writeSync(fd, lockLine(sid, now) + "\n"); } catch (e) {}
    try { fs.closeSync(fd); } catch (e) {}
    return true;
}

function removeOwnLock(sid) {
    var lock = readLock();
    if (lock && lockKind(lock) === "auto" && lock.f[1] === sid) {
        try { fs.unlinkSync(LOCK_FILE); } catch (e) {}
        return true;
    }
    return false;
}

// Is the `auto` lock of another session still alive? Returns its status info or null (stale).
function liveAutoHolder(otherSid, lockTime, now) {
    var kv = readKv(path.join(STATUS_DIR, otherSid.replace(/[^A-Za-z0-9_-]/g, "") + ".txt"));
    var last = parseInt(kv.last, 10) || 0;
    if (!last) {
        // The holder creates its line first and writes <sid>.txt a few ms later: a line younger
        // than LOCK_GRACE_MS without a status file is a holder in the middle of its first call.
        var t = Date.parse(lockTime);
        return (t && now - t < LOCK_GRACE_MS && now - t > -LOCK_GRACE_MS) ? { tool: "", phase: "running" } : null;
    }
    var limit = kv.phase === "running" ? LOCK_RUNNING_STALE_MS : LOCK_IDLE_STALE_MS;
    return now - last > limit ? null : kv;
}

// Slot decision for an AE PreToolUse.
// Returns { deny: holderInfo } | { created: bool }  (created = this call made/took over the line).
function takeSlot(sid, now) {
    var lock = readLock();
    if (!lock) {
        var c = createLock(sid, now);
        if (c === true) return { created: true };
        if (c === null) return { created: false };           // unwritable: fail open
        lock = readLock();                                   // EEXIST: someone was faster
        if (!lock) return { created: false };
    }
    var kind = lockKind(lock);
    if (kind === "other") return { created: false };         // hand-made lock: not ours to judge
    if (kind === "artem") {
        return { deny: { who: "Artem", since: lock.f[2] || "", tool: "", artem: true } };
    }
    // auto line
    if (lock.f[1] === sid) return { created: false };
    var st = liveAutoHolder(lock.f[1], lock.f[2], now);
    if (st) {
        return { deny: { who: lock.f[1].slice(0, 8), since: lock.f[2] || "", tool: st.tool || "", running: st.phase === "running" } };
    }
    // stale: take over (re-check that it is still the same line, then unlink and create)
    var again = readLock();
    if (again && again.raw === lock.raw) { try { fs.unlinkSync(LOCK_FILE); } catch (e) {} }
    var c2 = createLock(sid, now);
    if (c2 === true) return { created: true };
    if (c2 === null) return { created: false };
    var cur = readLock();                                    // lost the race: whoever has it now decides
    if (cur && lockKind(cur) === "auto" && cur.f[1] !== sid) {
        return { deny: { who: cur.f[1].slice(0, 8), since: cur.f[2] || "", tool: "" } };
    }
    if (cur && lockKind(cur) === "artem") return { deny: { who: "Artem", since: cur.f[2] || "", tool: "", artem: true } };
    return { created: false };
}

function denyAe(info) {
    var reason;
    if (info.artem) {
        reason = "AE QUEUE: After Effects is held by Artem (he works in AE by hand" +
            (info.since ? ", since " + info.since : "") + "). Only he frees it. " +
            "Do not retry in a loop and do not touch the open project. " +
            "Do other work meanwhile; if you have waited more than 15 min, tell Artem. Never delete " + LOCK_FILE.replace(/\\/g, "/") + ".";
    } else {
        var waitCmd = (!info.statusFile || fs.existsSync(LOCK_FILE))
            ? "timeout 600 bash -c 'while [ -e /d/Biedr/_tools/ae_slot.txt ]; do sleep 15; done'"
            : "timeout 200 bash -c 'while [ -e " + info.statusFile + " ]; do sleep 15; done'";
        reason = "AE QUEUE: After Effects is held by session " + info.who +
            " (since " + (info.since || "unknown") + ", " +
            (info.running ? "call running now: " : "last tool: ") + (clean(info.tool) || "unknown") + "). " +
            "Only one session drives AE at a time. Do not retry in a loop and do not touch the open project. " +
            "Wait with: " + waitCmd + " and call again. " +
            "The slot frees itself when the holder ends its turn or after 10 min without AE calls. " +
            "If you have waited more than 15 min, tell Artem. Never delete the lock file.";
    }
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: reason
        }
    }));
}

// Holder info for the status-file (otherHolder) path.
function holderInfo(h) {
    var since = parseInt(h.since, 10) || 0;
    return {
        who: h.session.slice(0, 8),
        since: since ? isoLocal(since) : "",
        tool: h.tool || "",
        running: h.phase === "running",
        statusFile: STATUS_DIR.replace(/\\/g, "/").replace(/^([A-Za-z]):/, function (m, d) { return "/" + d.toLowerCase(); }) + "/" + h.session + ".txt"
    };
}

// --- main ---------------------------------------------------------------------
function main() {
    var data;
    try { data = JSON.parse(readStdin() || "{}"); } catch (e) { return; }

    var event = data.hook_event_name || "";
    var sid = String(data.session_id || "unknown").replace(/[^A-Za-z0-9_-]/g, "");
    var stateFile = path.join(STATUS_DIR, sid + ".txt");
    var tool = String(data.tool_name || "");
    var label = baseName(data.cwd);

    try { fs.mkdirSync(STATUS_DIR, { recursive: true }); } catch (e) {}

    if (event === "Stop" || event === "SessionEnd" || event === "UserPromptSubmit") {
        var wasBusy = fs.existsSync(stateFile);
        [stateFile, path.join(STATUS_DIR, sid + ".plan"), path.join(STATUS_DIR, sid + ".plan.json")]
            .forEach(function (f) { try { fs.unlinkSync(f); } catch (e) {} });
        var freed = false;
        try { freed = removeOwnLock(sid); } catch (e) {}
        if (wasBusy || freed) log("free", sid, label, "", freed ? "slot released" : "");
        return;
    }

    if (event === "PreToolUse" && (/^mcp__ccd_turn__(update_plan|wrap_up)$/.test(tool) || tool === "TodoWrite")) {
        updatePlan(sid, tool, data.tool_input);
        return;
    }

    var failed = event === "PostToolUseFailure";
    if ((event !== "PreToolUse" && event !== "PostToolUse" && !failed) || tool.indexOf(AE_PREFIX) !== 0) return;

    var prev = readKv(stateFile);
    var now = Date.now();
    var short = tool.slice(AE_PREFIX.length);
    var op = data.tool_input && data.tool_input.operation ? String(data.tool_input.operation) : "";
    var shown = op ? short + " " + op : short;
    var pre = event === "PreToolUse";

    // AE queue (Artem 2026-12-16): only one session may drive AE at a time.
    if (pre) {
        var slot = { created: false };
        try { slot = takeSlot(sid, now); } catch (e) {}
        if (slot.deny) {
            log("wait", sid, label, shown, "held by " + slot.deny.who);
            slot.deny.statusFile = "";
            denyAe(slot.deny);
            return;
        }
        var holder = otherHolder(sid, now);
        if (holder) {
            // A line created in this very call must not outlive a denied call.
            if (slot.created) { try { removeOwnLock(sid); } catch (e) {} }
            log("wait", sid, label, shown, "held by " + holder.session.slice(0, 8));
            denyAe(holderInfo(holder));
            return;
        }
    }

    if (pre) { try { ensureAgent(sid, label, shown, now); } catch (e) {} }

    writeAtomic(stateFile, [
        "state=busy",
        "phase=" + (pre ? "running" : "done"),
        "tool=" + clean(shown),
        "since=" + (prev.since || now),
        "last=" + now,
        "calls=" + ((parseInt(prev.calls, 10) || 0) + (pre ? 1 : 0)),
        "cwd=" + clean(data.cwd),
        "session=" + sid
    ].join("\n") + "\n");

    var ms = prev.last ? String(now - parseInt(prev.last, 10)) : "";
    if (pre) log("run", sid, label, shown, "");
    else if (failed) log("fail", sid, label, shown, ms + " " + clean(String(data.error || "")).slice(0, 160));
    else log("done", sid, label, shown, ms);
}

try { main(); } catch (e) {}
process.exit(0);
