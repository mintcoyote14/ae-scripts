// mcp_agent_start.jsx
// Starts the mcp-aftereffects resident agent in the running After Effects without a restart.
// With the agent alive, MCP calls no longer bring After Effects to the front.
// Run it from the launcher, or: AfterFX.exe -r D:\_SCRIPTS_\_system\mcp_agent_start.jsx
// (After Effects loads the same stub by itself at every start.)
(function () {
    var parts = app.version.split(".");
    var stub = new File(Folder.userData.fsName + "/Adobe/After Effects/" + parts[0] + "." + parseInt(parts[1], 10) +
        "/Scripts/Startup/mcp-aftereffects-agent.jsx");
    if (stub.exists) $.evalFile(stub);
})();
