// mcp_agent_start.jsx
// (Re)starts the mcp-aftereffects resident agent in the running After Effects without a restart.
// With the agent alive, MCP calls no longer bring After Effects to the front.
// Run it from the launcher, or: AfterFX.exe -r D:\_SCRIPTS_\_system\mcp_agent_start.jsx
//
// 2026-12-20: the agent object can stay in memory while its polling task is dead (heartbeat stops, every MCP call
// pops After Effects up again). The package's stub then does nothing, because it sees the old object. So: stop the
// old task, drop the old object, then load the stub again. Safe to run when the agent is healthy too (it just gets
// a new instance id).
//
// 2026-12-23: why it dies: opening a project cancels the agent's REPEATING task. So the repeating task is replaced by
// a chain of one-shot tasks: every tick arms the next one when it ends, i.e. after a project opened by an MCP call.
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

    var agent = $.global.AE_MCP_AGENT;
    if (!agent) return;
    agent.arm = function () {
        try { if (agent.state.taskId !== null) app.cancelTask(agent.state.taskId); } catch (eCancel) { /* already gone */ }
        agent.state.taskId = app.scheduleTask("if ($.global.AE_MCP_AGENT && $.global.AE_MCP_AGENT.loop) $.global.AE_MCP_AGENT.loop();", 250, false);
    };
    agent.loop = function () {
        agent.state.taskId = null;
        try { agent.tick(); } catch (eTick) { /* tick reports its own errors */ }
        if ($.global.AE_MCP_AGENT === agent) agent.arm();
    };
    agent.arm();
})();
