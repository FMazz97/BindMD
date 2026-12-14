# Editor and preview

[← Back to the README](../../README.md) · [Italiano](../it/editor.md)

## File tree

The sidebar shows a section for each open project or file: a summary at the top (it stays visible while the tree scrolls) and the tree below. With more than one section, a blue bar marks the one of the active file.

**What opens.** `.md`, `.txt`, images that can go in a document (`.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.webp`) and YAML files (`.yaml`, `.yml`). Other files are hidden; **Settings › File tree** can show them in grey (they cannot be opened). Folders with nothing that BindMD opens are greyed out.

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

**Files changed outside BindMD.** The tree and the settings update by themselves. A file open without changes is reloaded; a file with unsaved changes shows a message with **Load from disk** or **Keep my changes**. A file deleted from outside stays open and marked as modified, so it can be saved again.

## Tabs

- A dot on the tab (and in the window title) marks unsaved changes.
- **Ctrl+Tab** / **Ctrl+Shift+Tab**: next / previous tab. **Ctrl+W** or middle click: close.
- Tabs can be dragged to change their order; the mouse wheel over the tab bar scrolls it.
- Right click: **Close**, **Close the others**, **Close all**, **Open as single file** (for files of a project).
- Two tabs with the same name show, in grey, the project or folder they belong to.

**Images** open in a view-only tab. **SVG** files open as text in the editor, with the drawing in the preview, updated while typing, on a checkerboard that shows transparent parts. **YAML** files open full width, with colors and without preview.

## Saving

- **Ctrl+S** or **Save** saves the active tab.
- **Settings › Editor and preview › Save automatically** saves one second after the last change (off by default).
- Line endings (LF or CRLF) and the BOM of each file are kept as they were.
- Each file has its own undo history: **Ctrl+Z** undoes, **Ctrl+Y** or **Ctrl+Shift+Z** redoes.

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

**Typing around a selection.** With text selected, `*` `_` `` ` `` `[` `(` `{` `"` `<` are written before and after it instead of replacing it. Without a selection, `(` `[` `{` `"` `<` also write the closing sign; Backspace right after removes both.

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
