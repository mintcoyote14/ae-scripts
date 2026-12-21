# Patch @kumoproductions/mcp-aftereffects so read-only calls stop marking the AE project dirty.
#
# Found 2026-12-18 (main session 2027): the MCP wraps EVERY request in app.beginUndoGroup(),
# and beginUndoGroup alone flips app.project.dirty to true in AE 2027, even when the call only
# reads (ae_project_info, ae_version_info). ae_render_frame also adds a temporary OCIO layer.
# Result: a project saved by Artem shows as "unsaved" as soon as a branch looks at it.
#
# Patches (idempotent, each marked "ORKA PATCH"):
#  1. FileIpcTransport: read-only tool requests (labels below) and save_project run without undo group.
#  2. ae_do: operations flagged readOnly run without undo group.
#  3. ae_render_frame: in "Rec.709 Gamma 2.4" projects skip the OCIO layer + calibration
#     (raw capture == viewer there: mean diff 0.2/255, tested on home0200) and just tag sRGB.
#
# Usage: python patch_ae_mcp.py <package dir>   (the folder holding dist/ and jsx/)
import pathlib, sys

pkg = pathlib.Path(sys.argv[1])
MARK = "ORKA PATCH"

def patch(rel, old, new):
    p = pkg / rel
    s = p.read_text(encoding="utf-8")
    if new in s:
        print(f"already patched: {rel}")
        return
    if s.count(old) != 1:
        sys.exit(f"pattern not found exactly once in {rel}: {old[:60]!r}")
    p.write_text(s.replace(old, new), encoding="utf-8")
    print(f"patched: {rel}")

NO_GROUP = '["comp_info","layer_info","context","project_info","version_info","save_project","project_export_json","render_frame"]'
patch("dist/transport/FileIpcTransport.js",
      "undoGroup: req.undoGroup !== false,",
      f"undoGroup: req.undoGroup !== false && !{NO_GROUP}.includes(req.label), // {MARK}: read-only calls ungrouped")

patch("dist/tools/do.js",
      "undoGroup: wantsUndoGroup(op, validated.value),",
      f"undoGroup: wantsUndoGroup(op, validated.value) && !op.readOnly, // {MARK}")

patch("dist/tools/render-frame.js",
      'var _useOcio = ${jsxVal(tryOcio)} && _ws !== "None" && _ws !== "";',
      'var _useOcio = ${jsxVal(tryOcio)} && _ws !== "None" && _ws !== "" && !/rec\\.?709 gamma 2\\.4/i.test(_ws); // ' + MARK)

patch("dist/tools/render-frame.js",
      'if (workingSpace === "None" || workingSpace === "") {',
      f'if (workingSpace === "None" || workingSpace === "" || /rec\\.?709 gamma 2\\.4/i.test(workingSpace)) {{ // {MARK}: display-referred, raw == viewer')
# 4. ae_version_info built and removed a "__probe__" comp on every call, which marks the
#    project dirty (found after restart 12-18: undo groups alone do NOT dirty). Probe the
#    first existing comp instead, or assume true (AE 2027 has saveFrameToPng).
patch("dist/tools/version-info.js",
      '''                var tc = app.project.items.addComp("__probe__", 4, 4, 1, 1, 1);
                var has = typeof tc.saveFrameToPng === "function";
                tc.remove();
                return has;''',
      f'''                // {MARK}: no scratch comp (it dirtied the project)
                for (var _pi = 1; _pi <= app.project.numItems; _pi++) {{
                    var _it = app.project.item(_pi);
                    if (_it instanceof CompItem) return typeof _it.saveFrameToPng === "function";
                }}
                return true;''')
# 5. No push fallback (Artem 2026-12-20: «щоб більше не вискакувало»). With no live resident agent the server
#    started AfterFX.exe -r for every call, which brings After Effects to the front each time. Now such a call
#    fails with a clear message instead; the AE hook (mcp_status_hook.js) restarts the agent before the call.
#    Escape hatch: AE_MCP_ALLOW_PUSH=1 in the server env restores the old launch path.
patch("dist/transport/instances.js",
      '''        if (live.length === 0)
            return { mode: "push" };''',
      f'''        if (live.length === 0) {{ // {MARK}: no push launch (it raises the AE window on every call)
            if (process.env.AE_MCP_ALLOW_PUSH === "1")
                return {{ mode: "push" }};
            return {{
                mode: "error",
                message: "the After Effects agent is not running, and the launch path that raises the AE window is switched off on this PC",
                hint: "The AE hook restarts the agent by itself before a call: wait 5 seconds and call again. Still failing: " +
                    "After Effects is not running, or it shows a dialog (ask Artem to look), or start the agent by hand: " +
                    "AfterFX.exe -r D:/_SCRIPTS_/_system/mcp_agent_start.jsx",
            }};
        }}''')
print("done")
