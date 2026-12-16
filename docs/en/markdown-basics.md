# Markdown basics

[← Back to the README](../../README.md) · [Italiano](../it/markdown-base.md)

Markdown is a way of writing formatted documents with plain text: a few symbols (`#`, `*`, `-`, `>`, …) mark headings, bold text, lists and so on. The file stays readable as it is and can be opened by any program; tools like BindMD, GitHub or VS Code show it formatted.

BindMD follows **GitHub Flavored Markdown** (GFM), the most common dialect. Everything on this page can also be written with the formatting bar above the editor: the button is shown next to each element. Writing by hand and pressing buttons give the same result.

## Paragraphs and line breaks

A paragraph is a block of text. To start a new paragraph, leave **one empty line**.

```markdown
This is the first paragraph.
It continues here: a single line break does not start a new paragraph.

This is the second paragraph.
```

A long line does not need to be broken by hand: editor, preview and PDF wrap it automatically.

## Headings

Lines starting with `#` are headings; the number of `#` gives the level (1 to 6). A space after the `#` is required.

```markdown
# Chapter title
## Section
### Subsection
```

Headings are the backbone of the PDF: they make the table of contents, the PDF bookmarks and the chapter name in the header. A level-1 heading (`#`) starts a chapter on a new page.

## Bold, italic, code

| Written | Result | Button / shortcut |
| --- | --- | --- |
| `**bold**` | **bold** | **B**, Ctrl+B |
| `_italic_` | _italic_ | _I_, Ctrl+I |
| `**_both_**` | **_both_** | B then I |
| `` `code` `` | `code` | Code |
| `~~struck~~` | ~~struck~~ | ~~S~~ |

Typing `*` or `_` writes the pair with the cursor in the middle (`*|*`), a second one turns it into bold (`**|**`); `~` gives `~~|~~` straight away. With some text selected, the same signs wrap the selection instead of replacing it. Details in [Editor and preview](editor.md#formatting-bar).

## Lists

```markdown
- Bulleted item
- Another item
  - Sub-item (indented by two spaces, or Tab)

1. First step
2. Second step
3. Third step
```

Buttons: **Bulleted list**, **Numbered list**. They work on the selected lines or, with just the cursor on an item, on the whole list, at every level, and turn one kind of list into the other (see [Editor and preview](editor.md#formatting-bar)). **Tab** and **Shift+Tab** indent and outdent.

### Task lists

```markdown
- [ ] To do
- [x] Done
- [-] Partly done

1. [ ] Numbered tasks work too
2. [x] With the same boxes
```

Button: **Task list**, with a menu for bulleted or numbered tasks. In the preview the boxes can be clicked: the text changes by itself. When an item has sub-items, ticking it ticks them all; the parent item becomes `[x]` when all sub-items are done, `[ ]` when none is and `[-]` otherwise.

The same rule applies while typing in the editor: adding, removing, ticking or indenting an item (Enter, paste, Tab, Shift+Tab) updates the items above it, so a done item that gets an unfinished sub-item becomes `[-]`. **Ctrl+Z** undoes the change and the update together. Enter in a task item, bulleted or numbered, starts the next item with an empty box; on an empty item it leaves the list.

> [!NOTE]
> `[-]` is a BindMD extension: GitHub and other viewers show it as plain text.

## Links

```markdown
[BindMD on GitHub](https://github.com/FMazz97/BindMD)
[Installation chapter](02-installation.md)
[A section of this file](#lists)
[A section of another file](02-installation.md#requirements)
```

The text in square brackets is what is shown, the address in round brackets is where it leads. Links to other files of the project and to their headings also work in the PDF, where they jump to the right page.

The address after `#` is the heading in lower case, with spaces turned into `-` and punctuation removed: `## Daily use` becomes `#daily-use`. BindMD warns when a link points to a file or a heading that does not exist.

In the editor, **Ctrl+click** on a link opens it.

## Images

```markdown
![Description of the image](images/diagram.png)
```

The text in square brackets is the **alternative text**: it describes the image to those who cannot see it and appears if the image is missing. The path is relative to the document. A path with spaces goes between `<` and `>`: `![Diagram](<images/my diagram.png>)` (the **Image…** dialog writes it this way).

For size, alignment and caption, use the **Image…** button: it opens a dialog and writes the right code, including the HTML when needed. See [Editor and preview](editor.md#images).

## Tables

```markdown
| Name    | Role      | Office |
| ------- | --------- | :----: |
| Anna    | Designer  | Milan  |
| Marco   | Developer | Rome   |
```

The second line separates the titles from the rows; `:` sets the alignment (`:---` left, `:---:` center, `---:` right). Columns do not need to be aligned by hand: **Format** (Alt+Shift+F) tidies them up.

The **Table** button opens a menu: **New table** inserts a ready table, the other entries set the alignment of the column at the cursor. Filling it is easy too: **Tab** moves to the next cell, **Enter** adds a row, a space after the last `|` of the titles adds a column. See [Editor and preview](editor.md#tables).

## Quotes and alerts

Written like this:

```markdown
> A quoted sentence.

> [!NOTE]
> Useful information.

> [!TIP]
> A suggestion.

> [!IMPORTANT]
> Something not to miss.

> [!WARNING]
> Attention needed.

> [!CAUTION]
> Risk of damage or data loss.
```

Result:

<!-- markdownlint-disable MD028 -->

> A quoted sentence.

> [!NOTE]
> Useful information.

> [!TIP]
> A suggestion.

> [!IMPORTANT]
> Something not to miss.

> [!WARNING]
> Attention needed.

> [!CAUTION]
> Risk of damage or data loss.

<!-- markdownlint-enable MD028 -->

Alerts are shown as colored boxes, in BindMD as on GitHub. An empty line separates two consecutive quotes or alerts; without it they would merge into one block. In BindMD the default title follows the language of the document (Note / Nota, Tip / Suggerimento, …), while GitHub always shows it in English.

A custom title can follow the marker and replaces the default one:

```markdown
> [!TIP] Shortcut
> Ctrl+P opens the print panel.
```

The custom title is a BindMD extension: other viewers, GitHub included, may not show it as an alert.

Button: **Quote or alert**. With the cursor inside an existing alert, choosing another type changes it.

> [!NOTE]
> The `markdownlint-disable MD028` / `markdownlint-enable MD028` comments around the result turn off markdownlint rule MD028, which flags consecutive quotes separated by an empty line. In other documents the warning appears only with markdownlint on, and the **Turn off** button writes these same comments.

## Code blocks

````markdown
```python
def hello():
    print("Hello")
```
````

Three backticks open and close the block; the word after the opening ones is the language and gives the colors. Pandoc recognizes about 200 languages; common aliases such as `shell`, `ps1`, `jsonc`, `tsx` or `arduino` are understood too. Use `text` for plain text without colors.

Button: **Code block**, with a menu of languages. With the cursor inside an existing block it changes the language.

## Horizontal line

```markdown
---
```

Three hyphens on a line of their own, with an empty line above.

## Collapsible sections

```markdown
<details>
<summary>Click to open</summary>

Hidden content, with **Markdown** inside.

</details>
```

In the preview the section opens and closes; in the PDF it is always printed open. The empty lines around the content are required; BindMD warns when they are missing and adds them with **Fix**. Button: **Collapsible section**.

## Comments and text left out of the PDF

```markdown
<!-- A comment: visible only in the editor -->

<!--START_no_print_zone-->
Notes for the authors: in the file, not in the PDF.
<!--STOP_no_print_zone-->
```

HTML comments never appear in the preview or in the PDF. The text between the two markers above is kept in the file but left out of the preview and of the PDF; the marker names can be changed in the print panel.

## Emoji and special characters

Emoji can be typed or pasted directly (🙂 ✅ ⚠️) and are printed in color. To show a character that Markdown would otherwise interpret, put a backslash before it: `\*not italic\*`.

## BindMD extras

BindMD adds a few things to standard Markdown and to the usual editor behavior. The files stay valid Markdown: other viewers show the extras as plain text or ignore them.

### Beyond standard Markdown

| Extra | How to write it | Notes |
| --- | --- | --- |
| Custom alert title | `> [!TIP] Shortcut` | The title replaces "Tip"; without it, the default title follows the document language |
| Partly done task | `- [-] Item` | Shown as a box with a dash; other viewers show `[-]` as text |
| Numbered task list | `1. [ ] Item` | Shown with number and box in preview and PDF, as on GitHub |
| Task tree | Sub-items under a task | Ticking a parent ticks its sub-items; the parent becomes `[x]`, `[ ]` or `[-]` according to them |
| Clickable boxes | Click in the preview | The text in the editor changes by itself |
| Zones left out of the PDF | `<!--START_no_print_zone-->` … `<!--STOP_no_print_zone-->` | Marker names can be changed per project |
| Image with size, alignment and caption | **Image…** button | Written as HTML that GitHub understands too; the caption is printed under the image |
| Collapsible sections in print | `<details>` | Always printed open in the PDF |
| Links between files | `[text](other.md#heading)` | In the PDF they jump to the right page |
| Code language aliases | ` ```shell `, ` ```ps1 `, ` ```arduino ` … | Mapped to the language Pandoc knows, for the colors |
| Print settings inside a file | `<!--bindmd … -->` block | Invisible in preview, PDF and on GitHub (see [Configuration](configuration.md)) |

### Typing shortcuts

| What | How it works |
| --- | --- |
| **B**, _I_, ~~S~~, Code buttons (Ctrl+B, Ctrl+I) | With a selection: wrap it. Without: insert the pair (`****`, `__`, ` `` `) with the cursor in the middle. Pressed again on formatted text: remove the formatting |
| Typing `*` `_` `` ` `` `~` `[` `(` `{` `"` `'` `<` on a selection | Wraps the selection instead of replacing it; `*` twice gives bold, `[` then `(` prepares a link |
| Typing `*` `_` `~` `(` `[` `{` `<` without a selection | Writes the pair, cursor in the middle: `*\|*`, then `**\|**` for bold; `~` gives `~~\|~~`. Backspace in an empty pair removes it |
| Typing `"` `'` `` ` `` without a selection | Writes the pair only after a space or punctuation, never right after a letter: the apostrophe of "don't" stays alone |
| Task lists while typing | Parent items follow their sub-items (`[x]`, `[ ]`, `[-]`); Enter continues the boxes, in numbered lists too |
| Code block button | Language chosen from a menu; uses `~~~` when the selection already contains ` ``` `; inside an existing block, changes its language |
| Quote or alert | Inside an existing alert, changes its type on the spot |
| Lists | Buttons convert the whole list at the cursor, at every level, between bulleted, numbered and task lists (bulleted or numbered), keeping the ticks; pressed again they return to plain lines |
| Table alignment | **Table** menu: column at the cursor without alignment, left, centered or right |
| Aa (case) | Respects apostrophes: "l'anno" becomes "L'anno", not "L'Anno" |
| Tables | Tab / Shift+Tab between cells, Enter for a new row, a space after the last `\|` for a new column |
| Ctrl+click | Opens links: files of the project at the given heading, web addresses in the browser |
| Format (Alt+Shift+F) | Tidies blank lines, spaces, tables and list markers in one go |

## Where to go next

- [Editor and preview](editor.md): everything the editor does to help.
- [Warnings and formatting](warnings.md): how BindMD points out mistakes and fixes them.
- [GitHub's guide to Markdown](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax), for more details on the syntax.

---

Previous: [Getting started](getting-started.md) · Next: [Editor and preview](editor.md)
