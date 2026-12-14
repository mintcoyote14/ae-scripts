' Runs policy_watch.ps1 (same folder) hidden. Used by the "Claude policy watch" scheduled task.
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & dir & "\policy_watch.ps1""", 0, False
