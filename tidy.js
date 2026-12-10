#!/usr/bin/env node
// tidy.js — sort the loose files in a folder into category subfolders.
// Usage: node tidy.js <folder> [--dry-run] [--by-date] [--undo]
// Node.js, zero dependencies. Moves files only — never deletes, never
// overwrites. Every real run writes a .tidy-log.json so --undo can put
// everything back.

const fs = require("fs");
const path = require("path");
const os = require("os");

const LOG_NAME = ".tidy-log.json";

const CATEGORIES = {
  Images: ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "heic", "avif", "ico", "tif", "tiff"],
  Videos: ["mp4", "mkv", "mov", "webm", "avi", "wmv", "flv", "m4v", "3gp"],
  Audio: ["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus", "wma"],
  Documents: ["pdf", "doc", "docx", "txt", "md", "rtf", "odt", "epub", "xls", "xlsx", "ppt", "pptx", "csv"],
  Archives: ["zip", "tar", "gz", "rar", "7z", "bz2", "xz", "iso", "dmg"],
  Code: ["js", "ts", "py", "java", "kt", "html", "css", "json", "xml", "sh", "c", "cpp", "h", "rs", "go", "rb", "php", "sql", "yaml", "yml"],
  Apps: ["exe", "msi", "apk", "deb", "rpm", "appimage"],
};

function categorize(fileName) {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  for (const [folder, exts] of Object.entries(CATEGORIES)) {
    if (exts.includes(ext)) return folder;
  }
  return "Other";
}

// "2026-12" from a file's last-modified time, for --by-date.
function monthOf(filePath) {
  const d = fs.statSync(filePath).mtime;
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

// Pick a destination that does not clobber an existing file:
// photo.jpg -> photo (2).jpg -> photo (3).jpg ...
function nonClobberPath(dest) {
  if (!fs.existsSync(dest)) return dest;
  const dir = path.dirname(dest);
  const ext = path.extname(dest);
  const base = path.basename(dest, ext);
  let n = 2;
  while (fs.existsSync(path.join(dir, base + " (" + n + ")" + ext))) n++;
  return path.join(dir, base + " (" + n + ")" + ext);
}

function isSafeTarget(folder) {
  const resolved = path.resolve(folder);
  if (resolved === os.homedir() || resolved === path.parse(resolved).root) {
    return "refusing to tidy " + resolved + " — pass a downloads or project folder, not home or root";
  }
  return null;
}

// Scan the top level of a folder only. Returns the planned moves plus
// counts of what was deliberately left alone.
function planMoves(folder, opts) {
  const resolved = path.resolve(folder);
  if (!fs.existsSync(resolved)) throw new Error("no such folder: " + folder);
  if (!fs.statSync(resolved).isDirectory()) throw new Error("not a folder: " + folder);
  const unsafe = isSafeTarget(resolved);
  if (unsafe) throw new Error(unsafe);

  const moves = [];
  const skipped = { hidden: 0, dirs: 0, links: 0 };
  for (const name of fs.readdirSync(resolved)) {
    if (name === LOG_NAME || name.startsWith(".")) { skipped.hidden++; continue; }
    const from = path.join(resolved, name);
    const st = fs.lstatSync(from);
    if (st.isSymbolicLink()) { skipped.links++; continue; }
    if (!st.isFile()) { skipped.dirs++; continue; }
    const category = categorize(name);
    const sub = opts.byDate ? path.join(monthOf(from), category) : category;
    const destDir = path.join(resolved, sub);
    const to = nonClobberPath(path.join(destDir, name));
    moves.push({ from, to, destDir, name, category });
  }
  return { folder: resolved, moves, skipped };
}

function run(folder, opts) {
  const plan = planMoves(folder, opts);
  if (opts.dryRun) {
    for (const m of plan.moves) {
      console.log("would move: " + m.name + " -> " + path.relative(plan.folder, m.to));
    }
    return { moved: 0, planned: plan.moves.length, skipped: plan.skipped, dryRun: true };
  }
  const createdDirs = new Set();
  const done = [];
  for (const m of plan.moves) {
    if (!fs.existsSync(m.destDir)) {
      fs.mkdirSync(m.destDir, { recursive: true });
      createdDirs.add(m.destDir);
    }
    fs.renameSync(m.from, m.to);
    done.push({ from: m.from, to: m.to });
    console.log("moved: " + m.name + " -> " + path.relative(plan.folder, m.to));
  }
  const log = {
    version: 1,
    at: new Date().toISOString(),
    folder: plan.folder,
    byDate: !!opts.byDate,
    moves: done,
    createdDirs: Array.from(createdDirs),
  };
  fs.writeFileSync(path.join(plan.folder, LOG_NAME), JSON.stringify(log, null, 2) + "\n");
  return { moved: done.length, planned: plan.moves.length, skipped: plan.skipped, dryRun: false };
}

function undoLast(folder) {
  const resolved = path.resolve(folder);
  const logPath = path.join(resolved, LOG_NAME);
  if (!fs.existsSync(logPath)) throw new Error("nothing to undo: no " + LOG_NAME + " in " + folder);
  const log = JSON.parse(fs.readFileSync(logPath, "utf8"));
  if (!Array.isArray(log.moves)) throw new Error(LOG_NAME + " is not a tidy log — refusing to undo");
  let restored = 0;
  let missing = 0;
  for (const m of log.moves.slice().reverse()) {
    if (!fs.existsSync(m.to)) { missing++; continue; }
    fs.mkdirSync(path.dirname(m.from), { recursive: true });
    fs.renameSync(m.to, m.from);
    restored++;
    console.log("restored: " + path.basename(m.to) + " -> " + path.basename(m.from));
  }
  for (const dir of (log.createdDirs || []).slice().reverse()) {
    try { fs.rmdirSync(dir); } catch (e) { /* not empty — leave it */ }
  }
  fs.unlinkSync(logPath);
  return { restored, missing };
}

function usage() {
  console.log("download-tidy — sort the loose files in a folder into category subfolders.");
  console.log("");
  console.log("Usage: node tidy.js <folder> [--dry-run] [--by-date] [--undo]");
  console.log("");
  console.log("  <folder>    the folder to tidy (top-level files only; subfolders are left alone)");
  console.log("  --dry-run   show what would move, change nothing");
  console.log("  --by-date   group into YYYY-MM folders first, then by category");
  console.log("  --undo      reverse the last tidy run in this folder (uses .tidy-log.json)");
  console.log("");
  console.log("Files are only moved, never deleted or overwritten — a name clash gets");
  console.log("' (2)', ' (3)' and so on. Hidden files, folders and links are skipped.");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opts = { dryRun: args.includes("--dry-run"), byDate: args.includes("--by-date") };
  const folder = args.find((a) => !a.startsWith("--"));
  try {
    if (args.includes("--help") || args.includes("-h") || !folder) {
      usage();
      process.exit(folder ? 0 : 1);
    }
    if (args.includes("--undo")) {
      const r = undoLast(folder);
      console.log("Undid last tidy: " + r.restored + " file(s) restored" + (r.missing ? ", " + r.missing + " already gone" : "") + ".");
      process.exit(0);
    }
    const r = run(folder, opts);
    const s = r.skipped;
    const skippedTotal = s.hidden + s.dirs + s.links;
    if (r.dryRun) {
      console.log("Dry run — nothing moved. " + r.planned + " file(s) would move" + (skippedTotal ? ", " + skippedTotal + " skipped" : "") + ".");
    } else {
      console.log("Done: " + r.moved + " file(s) moved" + (skippedTotal ? ", " + skippedTotal + " skipped" : "") + ". Undo with: node tidy.js " + folder + " --undo");
    }
    process.exit(0);
  } catch (e) {
    console.error("Error: " + e.message);
    process.exit(1);
  }
}

module.exports = { categorize, planMoves, run, undoLast, CATEGORIES, LOG_NAME };
