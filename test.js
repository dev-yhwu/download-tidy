// test.js — checks for tidy.js (the organiser logic).
// Run: node test.js — no dependencies.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { categorize, planMoves, run, undoLast, LOG_NAME } = require("./tidy.js");

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
  } else {
    failed++;
    console.log("FAIL: " + name + " — got " + JSON.stringify(actual) + ", expected " + JSON.stringify(expected));
  }
}

function throws(name, fn) {
  try {
    fn();
    failed++;
    console.log("FAIL: " + name + " — expected an error, none thrown");
  } catch (e) {
    passed++;
  }
}

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "tidy-test-"));
}

function fixture(dir, name, mtime) {
  const p = path.join(dir, name);
  fs.writeFileSync(p, "x");
  if (mtime) fs.utimesSync(p, mtime, mtime);
  return p;
}

// categorize: extensions map to the right folder, case-insensitively
check("jpg -> Images", categorize("photo.jpg"), "Images");
check("JPG upper -> Images", categorize("photo.JPG"), "Images");
check("png -> Images", categorize("shot.png"), "Images");
check("mp4 -> Videos", categorize("clip.mp4"), "Videos");
check("mp3 -> Audio", categorize("song.mp3"), "Audio");
check("pdf -> Documents", categorize("cv.pdf"), "Documents");
check("md -> Documents", categorize("notes.md"), "Documents");
check("zip -> Archives", categorize("stuff.zip"), "Archives");
check("py -> Code", categorize("script.py"), "Code");
check("apk -> Apps", categorize("app.apk"), "Apps");
check("unknown ext -> Other", categorize("data.xyz"), "Other");
check("no ext -> Other", categorize("README"), "Other");

// planMoves: hidden files, folders and the log are skipped; files planned
const d1 = tmpdir();
fixture(d1, "a.jpg");
fixture(d1, "b.pdf");
fixture(d1, ".hidden");
fs.mkdirSync(path.join(d1, "sub"));
fs.symlinkSync(path.join(d1, "a.jpg"), path.join(d1, "link.jpg"));
const plan = planMoves(d1, {});
check("plan moves 2 files", plan.moves.length, 2);
check("plan skips hidden+log", plan.skipped.hidden, 1);
check("plan skips dirs", plan.skipped.dirs, 1);
check("plan skips links", plan.skipped.links, 1);
check("plan target folder", plan.moves.find((m) => m.name === "a.jpg").category, "Images");

// run: files land in their category folders, log is written
const r1 = run(d1, {});
check("run moved 2", r1.moved, 2);
check("jpg in Images", fs.existsSync(path.join(d1, "Images", "a.jpg")), true);
check("pdf in Documents", fs.existsSync(path.join(d1, "Documents", "b.pdf")), true);
check("log written", fs.existsSync(path.join(d1, LOG_NAME)), true);
check("top level clear of moved files", fs.existsSync(path.join(d1, "a.jpg")) || fs.existsSync(path.join(d1, "b.pdf")), false);
check("skipped symlink stays", fs.lstatSync(path.join(d1, "link.jpg")).isSymbolicLink(), true);

// undo: everything back, empty category folders removed, log gone
const u1 = undoLast(d1);
check("undo restored 2", u1.restored, 2);
check("jpg back", fs.existsSync(path.join(d1, "a.jpg")), true);
check("pdf back", fs.existsSync(path.join(d1, "b.pdf")), true);
check("Images dir removed", fs.existsSync(path.join(d1, "Images")), false);
check("log removed", fs.existsSync(path.join(d1, LOG_NAME)), false);

// dry run: plans but changes nothing
const d2 = tmpdir();
fixture(d2, "c.mp3");
const r2 = run(d2, { dryRun: true });
check("dry run moved 0", r2.moved, 0);
check("dry run planned 1", r2.planned, 1);
check("dry run file untouched", fs.existsSync(path.join(d2, "c.mp3")), true);
check("dry run no log", fs.existsSync(path.join(d2, LOG_NAME)), false);

// collision: an existing file in the target gets a (2) name, never overwritten
const d3 = tmpdir();
fs.mkdirSync(path.join(d3, "Images"));
fixture(path.join(d3, "Images"), "dup.jpg");
fixture(d3, "dup.jpg");
const r3 = run(d3, {});
check("collision run moved 1", r3.moved, 1);
check("original kept", fs.readFileSync(path.join(d3, "Images", "dup.jpg"), "utf8"), "x");
check("new file renamed (2)", fs.existsSync(path.join(d3, "Images", "dup (2).jpg")), true);

// --by-date: groups by modified month first
const d4 = tmpdir();
fixture(d4, "old.png", new Date("2026-11-05T10:00:00"));
fixture(d4, "new.png", new Date("2026-12-07T10:00:00"));
run(d4, { byDate: true });
check("nov file dated", fs.existsSync(path.join(d4, "2026-11", "Images", "old.png")), true);
check("dec file dated", fs.existsSync(path.join(d4, "2026-12", "Images", "new.png")), true);

// undo with no log errors
throws("undo with no log", () => undoLast(tmpdir()));

// run refuses a missing folder and home
throws("run missing folder", () => run(path.join(os.tmpdir(), "tidy-no-such-dir-xyz"), {}));
throws("run refuses home", () => run(os.homedir(), {}));

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
