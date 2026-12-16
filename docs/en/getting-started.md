# Getting started

[← Back to the README](../../README.md) · [Italiano](../it/primi-passi.md)

This page explains the main window, the difference between a single file and a project, and how to get the first PDF.

## Opening or creating something

At start BindMD shows the welcome screen with **Open file**, **Open folder**, **New file**, **New project** and the last 10 files and folders opened.

- **New file** asks for name and place (proposed: `New document.md` in Documents), creates the file with the title `# name` and opens it as a single file.
- **New project** asks for name and place of a folder (proposed: `New project` in Documents), creates it with a `README.md` that holds `# name` and opens it as a project. The print settings are added later from the print panel.

An existing file or folder can be opened in several ways:

- **Open file** (Ctrl+O): a `.md` or `.txt` file; the small arrow next to the button lists the recent files;
- **Open folder** (Ctrl+Shift+O): a folder with Markdown files; its small arrow lists the recent folders;
- dragging files or folders onto the window;
- from Windows: double click (if BindMD is the default app), **Open with › BindMD**, or the right-click entry **Open with BindMD**;
- from a terminal: `bindmd <folder or file>`.

What is opened is **added** to what is already open: several projects and files can stay open together, each with its own section in the sidebar. Opening the same thing again only reloads it.

BindMD runs as a single instance: a file opened from Windows while BindMD is running goes to the window already open.

## The main window

![Main window of BindMD, with numbered areas](../images/main-window-en.svg)

| # | Area | Purpose |
| --- | --- | --- |
| 1 | Toolbar | **Open file** and **Open folder**, each with the list of recent ones; **Save** (active tab, like Ctrl+S) with a menu to save a whole project or all open files; **Undo** / **Redo** with the list of actions; on the right **Print…** (Ctrl+P) and **Settings** (Ctrl+,) |
| 2 | Sidebar: project summary | For each open project or file: type, title, version, files in the PDF, where the settings come from; with several open, a blue bar marks the one of the active file |
| 3 | File tree | The files and folders of the project; a crossed-out printer marks the documents left out of the PDF |
| 4 | Tabs | One per open file; a dot marks unsaved changes |
| 5 | Formatting bar | Buttons that write Markdown (see [Editor and preview](editor.md)) |
| 6 | Editor | The text of the file, with Markdown colors |
| 7 | Live preview | The document as it will look in the PDF, updated while typing |
| 8 | Warnings panel | Broken links, configuration problems, optional markdownlint rules (see [Warnings and formatting](warnings.md)) |

Editor and preview are separated by a bar that can be dragged; dragging it to the end hides one side, and so do the arrows at the far left of the formatting bar and at the top right of the preview. A double click on the bar splits them in half again.

## Single file or project

BindMD works in two ways.

| | Single file | Project |
| --- | --- | --- |
| What it is | One `.md` or `.txt` file | A folder with one or more `.md` files, also in subfolders |
| Tree | Only that file | All the folder |
| PDF | That file | All the `.md` files of the folder, in print order, as one document |
| Settings | A `<!--bindmd` block at the top of the file | `bindmd.yaml` in the folder, or blocks in the files |

A file opened on its own opens as a single file, with two exceptions that open the whole folder as a project:

- the folder contains `bindmd.yaml`;
- the file is a **main file** (`README.md`, `LEGGIMI.md`, `index.md` or `indice.md`) and starts with a `<!--bindmd` block.

The button **Open the folder as a project**, at the top of the tree of a single file, switches to the project at any time. The other way round, right-click a tab and choose **Open as single file**.

### Which files go in the PDF of a project

Unless the order is set by hand, BindMD takes:

1. the main file of the root first (`README.md`, then `LEGGIMI.md`, `index.md`, `indice.md`), then the other `.md` files of the root;
2. then every subfolder with the same rule: main files first, then files, then subfolders;
3. in natural order (`2-...` before `10-...`), ignoring upper and lower case;
4. leaving out hidden folders (such as `.git`) and `node_modules`.

`.txt` files are not included automatically but can be added by name. In the tree, documents left out of the PDF have a crossed-out printer at the end of their row.

Order and exclusions can be changed by dragging in the print panel (see [PDF export](pdf-export.md#files-and-print-order)).

## The first PDF

1. Open a file or a folder.
2. Press **Ctrl+P** (or click **Print…**). A double click on the project summary in the sidebar opens the same panel.
3. On the **Document** page, check the title. When empty, BindMD uses the first `# heading` of the main file (or of the file), otherwise the folder name.
4. Optionally adjust cover, table of contents, page size, header and footer.
5. Click **Print preview** to see the whole PDF, or **Generate PDF…** to save it directly.
6. Choose where to save it. The proposed name is `<Title>_<Version>.pdf`.

A progress window shows the five stages (converting the files, laying out the pages, table of contents page numbers, final print, header and footer). At the end the PDF opens in the default reader; this can be turned off in the settings.

The print settings are used even if not saved. To keep them for next time, click **Save settings** in the panel: the first time, BindMD asks whether to write them into `bindmd.yaml` or into a block at the top of the main file (see [Configuration](configuration.md)).

## Closing

- **Ctrl+W** closes the active tab, the middle click closes any tab.
- The **×** in the project summary (or **Ctrl+Q**) closes the project of the active file.
- When something has unsaved changes, a dialog lists the files, grouped by project and folder, each with a checkbox: **Save chosen**, **Don't save** or **Cancel**.

---

Previous: [Installation](installation.md) · Next: [Markdown basics](markdown-basics.md)
