// mcp_status_hook.js
// Claude Code hook: feeds the "MCP Status" After Effects panel.
//
//   PreToolUse  mcp__aftereffects__*   -> <sid>.txt  state=busy, phase=running ; log "run"
//   PostToolUse mcp__aftereffects__*   -> <sid>.txt  phase=done                ; log "done"
//   PreToolUse  mcp__ccd_turn__update_plan / wrap_up, TodoWrite -> <sid>.plan (agent task list)
//   Stop / SessionEnd / UserPromptSubmit -> <sid>.txt and <sid>.plan removed ; log "free"
//
// Files live in STATUS_DIR. The panel is red while any <sid>.txt exists.
// AE queue (2026-12-16): a PreToolUse on mcp__aftereffects__* is DENIED while
// another session holds AE (fresh <sid>.txt, see otherHolder). Otherwise the
// hook never blocks: always exits 0 and prints nothing.

var fs = require("fs");
var path = require("path");

// State lives next to this script; the AE MCP tool prefix can be passed as the
// first argument (e.g. node mcp_status_hook.js mcp__aftereffects__).
var STATUS_DIR = path.join(__dirname, "mcp_status");
var LOG_FILE = path.join(STATUS_DIR, "events.log");
var LOG_MAX_BYTES = 64 * 1024;
var LOG_KEEP_LINES = 300;
var AE_PREFIX = process.argv[2] || "mcp__aftereffects__";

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

function denyAe(h, now) {
    var ago = Math.round((now - (parseInt(h.last, 10) || now)) / 1000);
    var reason = "AE QUEUE: After Effects is in use by another Claude session (" +
        h.session.slice(0, 8) + ", folder " + baseName(h.cwd) + ", " +
        (h.phase === "running" ? "call running now: " : "last call " + ago + " s ago: ") + clean(h.tool) +
        "). Only one session drives AE at a time. Do not retry in a loop and do not close or touch its project. " +
        "Wait until it is free (it frees when that session ends its turn, or after 10 min without AE calls), " +
        "or ask the main session (2027) for the AE slot. Status: " + STATUS_DIR.replace(/\\/g, "/") + "/*.txt";
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: reason
        }
    }));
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
        if (wasBusy) log("free", sid, label, "", "");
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
        var holder = otherHolder(sid, now);
        if (holder) {
            log("wait", sid, label, shown, "held by " + holder.session.slice(0, 8));
            denyAe(holder, now);
            return;
        }
    }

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
