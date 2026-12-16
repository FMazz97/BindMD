# Troubleshooting

[← Back to the README](../../README.md) · [Italiano](../it/risoluzione-problemi.md)

## Installation and start

**Windows shows "Windows protected your PC".**
The installer is not signed yet. Click **More info**, then **Run anyway**.

**`bindmd` is not recognized in the terminal.**
Open a new terminal: the PATH is read when the terminal starts. If it still fails, reinstall with **Add BindMD to the PATH** ticked.

**BindMD does not appear as the default app for `.md` files.**
Windows requires choosing it once by hand: right-click a `.md` file › **Open with** › **BindMD** › **Always**. The page is also reachable from **Settings › PDF and system › Default apps of Windows**.

**"Open with BindMD" is missing from the right-click menu.**
On Windows 11 it is under **Show more options** (or Shift+right click). Otherwise reinstall with the option ticked.

## PDF

**"Cannot write … the file is open in another program".**
The PDF with the same name is open in a reader. Close it and generate again.

**Preview and PDF buttons are disabled, with red messages.**
The footer has an overlap (page number, image and a text in the same position). Fix it on the **Header and footer** page of the print panel.

**A file is missing from the PDF.**
Check the **Files and print order** page: it may be unticked, or excluded by an `exclude` pattern. `.txt` files and files in hidden folders are not included by default. In the tree, documents not in the PDF have a crossed-out printer at the end of their row.

**Title, version, author or date are not the expected ones.**
Under each empty field, the print panel says where the automatic value comes from (first heading, folder name, Git tag…). Write the value in the field to override it. The version comes from the latest Git tag **reachable from the current commit**: a tag on another branch is not seen.

**The logo or footer image does not appear.**
Check that the file exists (a warning appears if it does not) and that the path is relative to the configuration file. The automatic files must be in a folder named exactly `bindmd` in the project root.

**Some text appears as raw asterisks or symbols inside a collapsible section.**
An empty line is missing after `<summary>…</summary>` or after `</details>`. BindMD warns about it; click **Fix**.

**An image with size or caption shows as code on GitHub.**
GitHub accepts the HTML written by the image dialog, but only on lines of their own with an empty line before and after: let the dialog write it, or press **Format**.

## Editor and preview

**"Preview not available" or Pandoc not found.**
In the installed app it should never happen: reinstall. From source, run `npm run fetch-resources`.

**An image is shown in the editor but not in the preview.**
The preview only shows files inside the open folder. Use the image dialog: it offers to copy the image next to the document.

**A file changed on disk while open.**
Without unsaved changes it is reloaded and the new lines are highlighted in yellow. With unsaved changes, **Merge** keeps both versions when they touch different lines; the other choices are explained in [Files changed by other programs](editor.md#files-changed-by-other-programs).

**Lines with `<<<<<<<`, `=======` and `>>>>>>>` in a file.**
They are conflict markers left by a merge: between `<<<<<<<` and `=======` is the text written in BindMD, between `=======` and `>>>>>>>` the text written by the other program. Keep the right lines and delete the three markers; the red warning disappears.

**Something changed by mistake.**
The small arrow next to **Undo** lists the last actions by name: choose the point to go back to and all the actions above it are undone together.

**Too many warnings.**
markdownlint is optional: turn it off in **Settings › Checks**, or turn off single rules with **Rules…**. To remove most of them at once, use **Format** (Alt+Shift+F) or **Fix all…**.

## Settings and data

**Starting again with clean settings.**
Close BindMD and delete `%APPDATA%\BindMD\settings.json`. When uninstalling, the box **Also delete the BindMD preferences** does the same.

**Something else.**
Open an issue on [GitHub](https://github.com/FMazz97/BindMD/issues), with the BindMD version (shown at the bottom of the Settings dialog), what was done and what happened.

---

Previous: [Command line](command-line.md) · Next: [Development](development.md)
