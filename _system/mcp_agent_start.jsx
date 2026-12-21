// mcp_agent_start.jsx
// (Re)starts the mcp-aftereffects resident agent in the running After Effects without a restart.
// With the agent alive, MCP calls no longer bring After Effects to the front.
// Run it from the launcher, or: AfterFX.exe -r D:\_SCRIPTS_\_system\mcp_agent_start.jsx
// (After Effects loads the same stub by itself at every start.)
//
// 2026-12-20: the agent object can stay in memory while its polling task is dead (heartbeat stops, every MCP call
// pops After Effects up again). The package's stub then does nothing, because it sees the old object. So: stop the
// old task, drop the old object, then load the stub again. Safe to run when the agent is healthy too (it just gets
// a new instance id).
(function () {
    try {
        if ($.global.AE_MCP_AGENT) {
            try { $.global.AE_MCP_AGENT.stop(); } catch (eStop) { /* task already gone */ }
            $.global.AE_MCP_AGENT = null;
        }
    } catch (eOld) { /* nothing to reset */ }
    var parts = app.version.split(".");
    var stub = new File(Folder.userData.fsName + "/Adobe/After Effects/" + parts[0] + "." + parseInt(parts[1], 10) +
        "/Scripts/Startup/mcp-aftereffects-agent.jsx");
    if (stub.exists) $.evalFile(stub);
})();
