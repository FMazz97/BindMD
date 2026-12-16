# Warnings and formatting

[← Back to the README](../../README.md) · [Italiano](../it/avvisi.md)

BindMD checks the documents while they are being written and points out what would come out wrong in the PDF. Most warnings can be fixed with one click.

## Kinds of warning

| Source | Examples | On by default |
| --- | --- | --- |
| Links and images | Link to a file that does not exist, `#anchor` without a matching heading, missing image, link to a project file that is not in the PDF (information only) | Yes |
| Collapsible sections | Missing empty line after `<summary>` or after `</details>`, `<details>` never closed | Always |
| Configuration | Unknown key, invalid value, logo not found, `<!--bindmd` block not at the top of the file, sources that disagree, footer overlaps | Always |
| Conflicts | Conflict markers `<<<<<<<` `=======` `>>>>>>>` left after merging changes made by another program | Always |
| markdownlint | Style rules of Markdown: blank lines around headings and lists, list markers, spaces, and so on | No |

Web and mail addresses, code and comments are not checked for links. `.txt` files are never checked by markdownlint, because plain text does not follow its rules.

Footer overlaps are **errors**: they block the print preview and the PDF until they are fixed. Conflicts are shown in red too: they do not block, but saving the file or generating the PDF asks for confirmation (see [Editor and preview](editor.md#files-changed-by-other-programs)).

## Where warnings appear

- **Warnings panel** at the bottom of the window, for the project of the active file. Warnings are listed in print order: general ones first, then file by file, line by line. A click on file and line opens the file at that point.
- **In the editor**: a wavy underline and a dot in the margin. Hovering shows the message with the same buttons as the panel. The open file is checked 600 ms after the last change, even before saving.

## Fix and Turn off

| Button | What it does |
| --- | --- |
| **Fix** | Applies the fix suggested by the warning to that line. Shown only when an automatic fix exists |
| **Turn off** | Turns the markdownlint rule off **around that block only** (paragraph, list, table, collapsible section), writing a pair of markers before and after it |

The two marks of the same italic or bold text (rules MD049, MD050) are one warning and are fixed together: `*text*` becomes `_text_` with one click.

A collapsible section counts as one block, and so does a group of quotes or alerts separated only by empty lines: the markers go before the first and after the last (useful for MD028, the rule about empty lines between quotes).

**Turn off** never disables a rule for the whole project. If markers are already around the block, the rule is added to them.

Example of what **Turn off** writes for rule MD033:

```markdown
<!-- markdownlint-disable MD033 -->
<p align="center"><img src="logo.png" width="200"></p>
<!-- markdownlint-enable MD033 -->
```

## Fix all

**Fix all…**, next to the warning count, opens a summary of the kinds of fixable warning found in the files, each with the number of warnings and files. Choose the kinds and click **Fix**: they are fixed in every file.

- Files on disk are saved; open files with unsaved changes are changed in the editor only (Ctrl+Z undoes).
- Fixes that change words, links or code (rules MD026, MD038, MD044, MD051, MD053) are marked **changes the text** and are not selected by default: check them before choosing them.

## Automatic formatting

**Format** in the formatting bar, or **Alt+Shift+F**, tidies up the whole document:

- empty lines around headings, lists, code blocks and tables, no double empty lines, one empty line at the end;
- no spaces at the end of lines; one space after `#` and after list markers;
- tables in the form `| a | b |` / `| --- | --- |`;
- lists with `-`, italic with `_`, bold with `**`;
- markers that turn warnings off rewritten in the chosen form.

It never applies fixes that would change words or links (MD026, MD044, MD051, MD053), does not touch tabs inside code blocks or the zones between lint markers. Only the lines that change are replaced, so undo and cursor position stay as they were.

## Markers that turn warnings off

All these forms are always recognized:

```markdown
<!-- markdownlint-disable MD033 -->  …  <!-- markdownlint-enable MD033 -->
<!--START_no_lint MD033-->          …  <!--STOP_no_lint MD033-->
```

and, if set, the custom markers of the project (`lint.start` / `lint.stop`). Without rule names they act on all the rules. Markers written inside code are text, not markers. As HTML comments, they never appear in the PDF.

Which form **Turn off** and the formatting bar **write** is a choice:

- in **Settings › Checks › Rules…**: **markdownlint comments** (default, also understood by markdownlint in VS Code) or **BindMD markers**;
- per project, in the print panel, **Warnings** page: **As in the app settings** (default), the two forms above, or **Markers of the project**.

## markdownlint rules

markdownlint is off by default: turn it on in **Settings › Checks › Markdown checks (markdownlint)**. **Rules…** lists every rule with its description, to turn each one on or off; **Restore defaults** goes back to the initial state.

Off by default: MD013 (line length: lines wrap by themselves), MD033 (inline HTML, needed for images with size and collapsible sections) and MD051 (link anchors: BindMD checks them itself, across files too).

### Project rules

Rules can be set for a single project: print panel, **Warnings** page, or **Project warnings…** in the header of the warnings panel. A rule changed there is written into `lint.rules` and marked **project**.

Order of precedence, from the strongest:

1. `lint.rules` in the BindMD configuration;
2. `.markdownlint.json` or `.markdownlint.yaml` in the project;
3. the **Rules…** page of the app settings;
4. BindMD defaults.

---

Previous: [Configuration](configuration.md) · Next: [App settings](settings.md)
