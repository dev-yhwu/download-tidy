# download-tidy

A tiny CLI that sorts the loose files in a folder — your Downloads, usually —
into subfolders by type. Node.js, zero dependencies, no install step.

## Usage

```sh
node tidy.js <folder> [--dry-run] [--by-date] [--undo]
```

```sh
# see what would happen first
node tidy.js ~/Downloads --dry-run

# actually tidy it
node tidy.js ~/Downloads

# group by month first, then by type: 2026-12/Images/photo.jpg
node tidy.js ~/Downloads --by-date

# changed your mind — put everything back
node tidy.js ~/Downloads --undo
```

Only top-level files are moved; subfolders are left alone. Hidden files
(dotfiles), folders and symlinks are skipped.

## Categories

| Folder | Extensions |
| --- | --- |
| Images | jpg, jpeg, png, gif, webp, bmp, svg, heic, avif, ico, tif |
| Videos | mp4, mkv, mov, webm, avi, wmv, flv, m4v, 3gp |
| Audio | mp3, wav, flac, ogg, m4a, aac, opus, wma |
| Documents | pdf, doc, docx, txt, md, rtf, odt, epub, xls, xlsx, ppt, pptx, csv |
| Archives | zip, tar, gz, rar, 7z, bz2, xz, iso, dmg |
| Code | js, ts, py, java, kt, html, css, json, xml, sh, c, cpp, h, rs, go, rb, php, sql, yaml |
| Apps | exe, msi, apk, deb, rpm, appimage |
| Other | anything else |

## Safety

- Files are only **moved**, never deleted.
- A name clash never overwrites: the incoming file becomes
  `photo (2).jpg`, `photo (3).jpg`, and so on.
- Every real run writes a `.tidy-log.json` in the folder, recording each
  move. `--undo` reverses the last run from that log and removes the
  category folders it created, if they are empty.
- It refuses to run on your home folder or the filesystem root.

## Tests

```sh
node test.js   # 29 checks, no dependencies
```

## License

MIT — see [LICENSE](LICENSE).
