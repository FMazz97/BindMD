# Command line

[← Back to the README](../../README.md) · [Italiano](../it/riga-di-comando.md)

With the installer option **Add BindMD to the PATH** (on by default), the `bindmd` command works in any **new** terminal window (Command Prompt, PowerShell, Windows Terminal).

## Opening files and folders

```text
bindmd <folder|file>
```

Opens the folder or the file in BindMD, in the window already open if there is one. The terminal is not blocked.

## Exporting a PDF without a window

```text
bindmd --export [<folder|file>] [-o <file.pdf>] [--config <file.yaml>] [--as-project] [--keep] [--open]
```

| Option | Meaning |
| --- | --- |
| `<folder\|file>` | What to export. Omitted = the current folder |
| `-o`, `--output <file.pdf>` | Where to write the PDF. Omitted = PDF folder of the project, with the default name |
| `--config <file.yaml>` | Use this configuration instead of those of the project (they are ignored, nothing is written) |
| `--as-project` | With a `.md` file, export its whole folder as a project |
| `--keep` | Keep the intermediate HTML and print its folder (useful for debugging the layout) |
| `--open` | Open the PDF when done |

The command waits until the PDF is ready and prints the progress with timings, the project title, version and number of files, any warnings and the final path with the number of pages.

The language of the document follows `lang` of the configuration; if empty, the language of the app settings (or of the system).

### Exit code

- `0`: PDF created;
- `1`: error. Footer overlaps are listed one per line on the error output.

This makes `bindmd --export` usable in scripts and scheduled tasks.

### Examples

```text
:: PDF of the project in the current folder
bindmd --export

:: PDF of a folder into a given file, then open it
bindmd --export "D:\Docs\Manual" -o "D:\Out\Manual.pdf" --open

:: A note exported with a shared company configuration
bindmd --export note.md --config "\\server\templates\letterhead.yaml"
```

PowerShell example that exports every subfolder of `Docs`:

```powershell
Get-ChildItem D:\Docs -Directory | ForEach-Object {
  bindmd --export $_.FullName
  if ($LASTEXITCODE -ne 0) { Write-Warning "Failed: $($_.Name)" }
}
```

## Notes

- The PATH change applies to terminals opened **after** the installation.
- Export can run while the BindMD window is open: it uses its own temporary browser profile.
- Without the installer (from source), the same options work with `npx electron packages/app --export …` (see [Development](development.md)).

---

Previous: [Keyboard shortcuts](shortcuts.md) · Next: [Troubleshooting](troubleshooting.md)
