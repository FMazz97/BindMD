# Editor and preview

[← Back to the README](../../README.md) · [Italiano](../it/editor.md)

## File tree

The sidebar shows a section for each open project or file: a summary at the top (it stays visible while the tree scrolls) and the tree below. With more than one section, a blue bar marks the one of the active file.

**What opens.** `.md`, `.txt`, images that can go in a document (`.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.webp`) and YAML files (`.yaml`, `.yml`). Other files are hidden; **Settings › File tree** can show them in grey (they cannot be opened). Folders with nothing that BindMD opens are greyed out.

**What goes in the PDF.** Documents left out of the PDF have a crossed-out printer at the end of their row, always visible; documents in the PDF show the printer only on hover and on the selected row. It is only a sign: the files of the PDF are chosen in the print panel (see [PDF export](pdf-export.md#files-and-print-order)). `bindmd.yaml` and `.markdownlint.yaml` have a gear icon.

**Mouse and keyboard.**

| Action | Result |
| --- | --- |
| Click on a file | Opens it in a tab, keyboard stays in the tree |
| Double click or Enter | Opens it and moves the keyboard to the editor |
| Arrow keys | Move in the tree; Right/Left open and close folders |
| F2 | Renames the selected file or folder |
| Menu key or Shift+F10 | Opens the context menu of the selected row |
| Hover on a folder, or folder selected while the tree has the keyboard | Buttons **New file**, **New folder**, **Rename** (only **Rename** on a file) |
| Hover on the project summary | **New file in the root**, **New folder in the root**, **×** to close |
| Double click on the summary | Opens the print panel on the Document page |
| Right click | New file, New folder, Rename, Delete (to the recycle bin), Show in folder, Expand all, Collapse all |

A new file can only be `.md`, `.txt` or `.yaml`/`.yml`; without an extension `.md` is added. No operation can go outside the open folder. After a dialog closes (rename, confirmation, settings…), the keyboard goes back to where it was, so arrows and F2 keep working in the tree.

**Width of the tree.** The bar between tree and editor can be dragged, but not narrower than the **Open the folder as a project** button. Lines of the project summary that are too long (several settings sources, long file names) end with "…": hovering shows them in full.

The tree and the settings update by themselves when files change on disk; what happens to open files is described in [Files changed by other programs](#files-changed-by-other-programs).

## Tabs

- A dot on the tab (and in the window title) marks unsaved changes.
- **Ctrl+Tab** / **Ctrl+Shift+Tab**: next / previous tab. **Ctrl+W** or middle click: close.
- Tabs can be dragged to change their order; the mouse wheel over the tab bar scrolls it.
- Right click: **Close**, **Close the others**, **Close all**, **Open as single file** (for files of a project).
- Two tabs with the same name show, in grey, the project or folder they belong to.

**Images** open in a view-only tab. **SVG** files open as text in the editor, with the drawing in the preview, updated while typing, on a checkerboard that shows transparent parts. **YAML** files open full width, with colors and without preview.

## Saving

- **Ctrl+S** or **Save** saves the active tab.
- The small arrow next to **Save**, active when an open file has changes, saves several files at once: **Project “…”** (the changed files of the project of the active file; **Single file “…”** for a file opened on its own) or **All open files**, each with how many files would be saved. Moving down the menu also highlights the entries above; the last line says how many files will be saved.
- **Settings › Editor and preview › Save automatically** saves one second after the last change (off by default).
- Line endings (LF or CRLF) and the BOM of each file are kept as they were.

## Undo and redo

Each file has its own history: **Ctrl+Z** or **Undo** undoes, **Ctrl+Y**, **Ctrl+Shift+Z** or **Redo** redoes.

The small arrows next to **Undo** and **Redo** list the actions with a name, the next one at the top: "Typing “…”" with the text written, "New line", "Paste “…”", "Cut", "Delete", "Indent", "Replace", "Warning fixed", "Box ticked in the preview", "Format document", the name of the formatting button used ("Bold", "Table", "Column alignment"…), and "Loaded from disk", "Merge with the disk" or "Print settings" for changes that come from outside the editor. Moving down the menu highlights the entry under the mouse and all those above it, which are undone together; the last line says how many ("Undo 3 actions").

Typing without pauses counts as one action. The history keeps about the last 100 actions of each file and is lost when the tab is closed.

## Files changed by other programs

BindMD watches the open folders, so changes made by other programs (another editor, a synchronized folder, Git) are noticed at once.

**File without unsaved changes.** It is reloaded without questions, but not silently: an orange message says that the file was changed by another program and lists the lines that arrived, with **Show** to jump to the first one. Those lines stay highlighted in yellow until something is typed in the file; hovering them says when they changed. Only the different lines are replaced, so cursor and scrolling stay where they were, and **Ctrl+Z** returns to the previous text ("Loaded from disk").

**File with unsaved changes.** A message asks what to do; it is orange when the two versions can be merged, red when the merge would leave conflicts:

| Choice | Result |
| --- | --- |
| **Merge** | The changes on disk and those in the editor touch different lines: both are kept, as Git does. The file stays to be saved; **Ctrl+Z** undoes the merge |
| **Merge marking the conflicts (N)** | Like **Merge**, but where both changed the same lines it writes both versions between conflict markers (see below) |
| **Load from disk** | The version on disk wins: the changes in the editor are lost |
| **Keep my changes** | The editor wins: saving overwrites the version on disk |
| **Save as…** | Saves the text of the editor in another file (proposed: `name (my changes).md`, next to the original) and loads the version on disk here: both are kept |

Until a choice is made, that file is not saved automatically, so the version of the other program is never overwritten without a decision. With **Save automatically** on and changes that merge without conflicts, BindMD merges, saves and says so with an orange message, without asking.

**Conflict markers.** A conflict looks like this:

```text
<<<<<<< My changes
the lines as written in BindMD
=======
the lines as written by the other program
>>>>>>> Version on disk
```

In the editor the lines of the markers are grey, the editor's lines green and the disk's lines blue. Keep the right lines and delete the markers. Every conflict left is a red warning; **Save** and **Ctrl+S** ask for confirmation (**Save anyway**) while markers remain, and **Generate PDF…** does the same if a file of the project still has some, because both versions would end up in the print.

A file deleted from outside stays open and marked as modified, so it can be saved again. Settings written by BindMD itself (**Save settings**, **Move to…**, **Align**) are not treated as outside changes: open files take the new text as a normal change, which **Ctrl+Z** undoes.

## Messages

Messages appear at the bottom right; the color tells how important they are. Blue (information) and green (done: PDF made, settings saved) disappear by themselves after a few seconds. Orange (warnings, such as a file changed by another program) and red (errors, conflicts to solve) stay until **Close** or another button is clicked. A new message on the same subject replaces the old one.

## Formatting bar

The buttons write Markdown in the editor; they do not take the keyboard focus, so the selection stays. All buttons have the same width. When the editor gets narrow, indentation and **Format** move to a second row, then the list buttons too; the second row starts under **B**. The first row, from **B** to **Collapsible section**, never wraps and sets the minimum width of the editor.

The arrow at the far left of the bar hides the editor (see [Hiding a side](#live-preview)).

| Button | What it does |
| --- | --- |
| **B** / _I_ / ~~S~~ | Bold `**…**` / italic `_…_` / strikethrough `~~…~~` around the selection; without a selection, the pair with the cursor in the middle; removes them if already there |
| Code | `` `…` `` around the selection, or the pair with the cursor in the middle |
| Code block | A fenced block with a language chosen from a menu (`~~~` if the selection already contains ` ``` `); inside an existing block, changes its language |
| Aa | all lower case, ALL UPPER CASE, First letter upper case, Each Word Capitalized; on the selection or on the word at the cursor |
| Quote or alert | `>` quote, or Note / Tip / Important / Warning / Caution alert; inside an alert, changes its type |
| Table | Menu: **New table** (two columns, see below) and the alignment of the column at the cursor |
| Image… | Opens the image dialog (see below) |
| Collapsible section | Puts the selected lines inside `<details>` with a title |
| Bulleted / Numbered list | Converts the list to that kind (see below) |
| Task list | Menu: **Bulleted** (`- [ ]`) or **Numbered** (`1. [ ]`); converts the list like the other list buttons |
| Outdent / Indent | Like Shift+Tab / Tab, on all the selected lines |
| Format | Tidies the whole document (Alt+Shift+F, see [Warnings and formatting](warnings.md#automatic-formatting)) |

**List buttons.** They work on the selected lines or, with just the cursor on an item, on the whole list it belongs to. Every item, at every level, takes the new marker; numbering restarts from 1 at each level; task boxes keep their state between bulleted and numbered tasks; sub-items move with their parent so they stay nested; plain lines become items. If the block is already all of that kind, the markers are removed and the lines stay where they are.

**Typing around a selection.** With text selected, `*` `_` `` ` `` `~` `[` `(` `{` `"` `'` `<` are written before and after it instead of replacing it; the selection stays, so `*` twice gives bold.

**Pairs while typing.** Without a selection the signs are written in pairs, with the cursor in the middle:

- `(` `[` `{` `<` always; `"` `'` `` ` `` only where they can open, that is after a space, a punctuation mark or at the start of a line, never right after a letter, so the apostrophe of "don't" stays alone;
- `*` and `_` too: `*` gives `*|*`, a second `*` gives `**|**` (bold); the same with `_`;
- `~` gives `~~|~~` at once (strikethrough), because Markdown strikes only `~~text~~`.

Typing the closing sign after the text steps over the one already written, so `**Note:**` can be typed straight through. In an empty pair, Backspace removes it and a space removes the closing sign, so `*` followed by a space stays a list item and `2 * 3` stays as it is. Three backticks or tildes at the start of a line still give a code block. No pair is made right after or before a letter or digit (`file_name`, `2*3`), nor inside code.

On Windows, with a keyboard without the `~` or `` ` `` keys (such as the Italian one), the tips of **Strikethrough** and **Code** also show the Alt code to type them on the numeric keypad.

### Tables

**Table › New table** inserts a header row, the separator row and one row, with the cursor in the first title. Empty cells show a grey hint ("Title 1", "Text") that disappears with the first character.

| Key | Inside a table |
| --- | --- |
| Tab / Shift+Tab | Next / previous cell, text selected so it can be overwritten; Tab in the last cell adds a row |
| Enter | New empty row below |
| Enter on an empty row | Leaves the table |
| Space after the last `\|` of the title row | Adds a column to every row |

The other entries of the **Table** menu set the alignment of the column where the cursor is, in the separator row: **Column without alignment** `---`, **Column aligned left** `:---`, **Column centered** `:---:`, **Column aligned right** `---:`. Outside a table they are disabled.

### Images

The **Image…** button opens a dialog; with the cursor on an existing image it edits it, with the values already filled in.

| Field | Meaning |
| --- | --- |
| File | **Browse…** starts from the folder of the document and writes a relative path; a web address (`https://…`) works too |
| Alternative text (alt) | Describes the image; shown in its place if it is missing |
| Caption | Small grey text under the image, in preview and PDF |
| Position | Left, Center, Right |
| Width / Height | In px, or width in % of the text; empty = original size, reduced if wider than the page; with one value only the proportions stay |

The dialog shows the original size of the image and the exact text it will write. Without size, caption and alignment it writes plain Markdown (`![alt](file)`, with the path in `<…>` when it contains spaces or brackets: `![alt](<my image.png>)`); otherwise the HTML that GitHub understands too.

An image outside the project folder cannot be shown in the preview and would not travel with the documents: the dialog says so and offers to copy it next to the document (never over an existing file).

## Live preview

The preview converts the active file with the same converter and stylesheet as the PDF, 300 ms after the last key, even before saving. Its text column is as wide as the text of the PDF page, so lines wrap on the same words.

- **Zoom**: automatic by default (50–125%, adapted to the room). Buttons −/+ go from 50% to 200%; a click on the percentage returns to automatic. Ctrl+wheel, Ctrl++ / Ctrl+- and Ctrl+0 work too.
- **Synchronized scrolling**: the line a quarter from the top of the editor matches the same point of the preview, and the other way round. It can be turned off in the settings.
- **Task boxes** can be clicked and change the text.
- **Links** to other files of the project open them in a tab, at the heading given after `#`.
- **Collapsible sections** open and close.
- Right click on selected text in the preview: **Copy**.

The preview follows the light or dark theme; the PDF is always light. Zones excluded from the PDF are not shown.

**Hiding a side.** The arrow at the far left of the formatting bar hides the editor; the arrow at the top right of the preview, after the zoom, hides the preview. Dragging the dividing bar beyond the minimum width does the same. The hidden side becomes a thin bar: one click brings it back. The reading position is kept: both sides come back on the same point of the document, and scrolling the preview while the editor is hidden moves the point where the editor will reopen. `.txt` files start with the preview hidden.

## Search and replace

**Ctrl+F** opens the search panel, **Ctrl+H** opens it with the cursor in the replace field. Options: match case, whole word, regular expression; buttons for replace and replace all.

## Links in the editor

Hovering on a link shows "Follow link (Ctrl + click)". **Ctrl+click** opens files of the project in a tab (at the heading after `#`) and web addresses in the browser. Long lines wrap under their own text, keeping indentation, `>` and list markers.

## Editor font size

Ctrl+wheel, Ctrl++ / Ctrl+- in the editor change the font size from 10 to 24 px; Ctrl+0 returns to 13 px. The size is remembered and can also be set in **Settings › General**.

---

Previous: [Markdown basics](markdown-basics.md) · Next: [PDF export](pdf-export.md)
