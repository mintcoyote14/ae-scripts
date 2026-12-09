' Starts mcp_guard.ps1 (same folder) hidden and detached. Used by the MCP Status panel.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & dir & "\mcp_guard.ps1""", 0, False
