// AE_Slot_Toggle.jsx
// Artem's switch for the After Effects slot that the AE hook keeps (D:\Biedr\_tools\ae_slot.txt).
//   No lock          -> creates "Artem | manual | <time> | <project>"  (every Claude session is denied AE)
//   "Artem" lock     -> deletes it                                      (AE is free for the sessions again)
//   held by a session-> shows the line and asks whether to take the slot anyway
// Run it again to give the slot back. The hook never expires an "Artem" lock.

(function () {
    var TITLE = "AE slot";
    var LOCK_PATH = "D:/Biedr/_tools/ae_slot.txt";

    function pad2(n) { return (n < 10 ? "0" : "") + n; }

    function nowIso() {
        var d = new Date();
        return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" +
            pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
    }

    function projectName() {
        try {
            if (app.project && app.project.file) return String(app.project.file.displayName);
        } catch (e) {}
        return "(unsaved project)";
    }

    function readLine(f) {
        f.encoding = "UTF-8";
        if (!f.open("r")) return null;
        var text = f.read();
        f.close();
        text = String(text).replace(/^\uFEFF/, "");
        return text.split(/\r?\n/)[0];
    }

    function writeLine(f, line) {
        f.encoding = "UTF-8";
        if (!f.open("w")) return false;
        f.write(line + "\n");
        f.close();
        return true;
    }

    function takeSlot(f) {
        var line = "Artem | manual | " + nowIso() + " | " + projectName().replace(/[\r\n|]/g, " ");
        if (writeLine(f, line)) {
            alert("AE slot taken.\n\nClaude sessions are denied After Effects until you run this script again.", TITLE);
        } else {
            alert("Could not write the lock file:\n" + f.fsName + "\n" + f.error, TITLE);
        }
    }

    var lock = new File(LOCK_PATH);

    if (!lock.exists) {
        takeSlot(lock);
        return;
    }

    var line = readLine(lock);
    if (line === null) {
        alert("Could not read the lock file:\n" + lock.fsName + "\n" + lock.error, TITLE);
        return;
    }

    var first = line.split("|")[0].replace(/^\s+|\s+$/g, "").toLowerCase();
    if (first === "artem") {
        if (lock.remove()) {
            alert("AE slot released.", TITLE);
        } else {
            alert("Could not delete the lock file:\n" + lock.fsName + "\n" + lock.error, TITLE);
        }
        return;
    }

    if (confirm("The AE slot is held:\n\n" + line + "\n\nTake it anyway? The line above will be replaced.", true, TITLE)) {
        takeSlot(lock);
    }
})();
