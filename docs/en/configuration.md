# Configuration

[← Back to the README](../../README.md) · [Italiano](../it/configurazione.md)

The print settings of a project (title, cover, header, page size…) are stored in plain YAML, so they travel with the documents and give the same PDF on any computer. The print panel writes them automatically; this page is for those who want to read or edit them by hand.

Without any configuration BindMD uses its defaults: a configuration is needed only to change something.

## Where the settings live

| Where | Best for |
| --- | --- |
| `bindmd.yaml` in the project root | Projects with several files and many settings. Standard format, colored and checked by editors; the documents stay untouched |
| A `<!--bindmd … -->` block at the top of a `.md` file | Single documents, and those who prefer no extra files. The block travels with the document and never appears in the preview or in the PDF |

Both use exactly the same keys, so the content can be copied from one to the other as it is. The print panel can also move it: **Move to bindmd.yaml** / **Move to README.md**.

### The block in a `.md` file

```markdown
<!--bindmd
# BindMD print settings (YAML): not shown in the preview or in print. The block ends at the line that closes the comment.
title: Technical note XYZ   # title on the cover, in the header and in the PDF name
cover: false                # cover page
toc: false                  # table of contents
-->

# Technical note XYZ

Text of the document…
```

Rules:

- `<!--bindmd` must be the **first non-empty line** of the file, otherwise the block is ignored (and a warning says so);
- the closing `-->` must be alone on its line;
- the values cannot contain `-->`, which would close the comment early.

On GitHub the block is invisible, because it is an HTML comment.

### When there are several sources

In a project, settings can come from more than one place. From the strongest:

1. `bindmd.yaml` in the root;
2. the block of the main file: the first one that has a block among `README.md`, `LEGGIMI.md`, `index.md`, `indice.md`;
3. the blocks of the other files, in print order;
4. the defaults.

Each setting is taken from the strongest source that contains it; maps such as `header` are merged key by key. A value written empty (`logo: ""`) counts as present, a key with no value at all (`logo:`) does not.

When the sources disagree, the warnings panel says so and offers **Align**: the merged result is written into all of them, changing only the different values and keeping comments, quotes and key order.

A file opened as a single file uses only its own block. A configuration given on the command line with `--config` replaces all the sources and is never written.

## Editing by hand

When BindMD writes a configuration, each key gets a comment in the language of the document (`lang`, or the app language when empty); comments that BindMD wrote in the other language are translated, comments written by hand are kept as they are. Unknown keys and invalid values never block the PDF: they become warnings and the default is used instead.

`bindmd.yaml` opens in the BindMD editor with YAML colors; changes are picked up as soon as the file is saved.

## Reference

All keys are optional. The defaults are shown.

### Document

| Key | Default | Meaning |
| --- | --- | --- |
| `title` | `""` | Title. Empty = first `# heading` of the main file (or of the file), otherwise the folder name |
| `subtitle` | `""` | Subtitle on the cover; empty = not shown |
| `author` | `""` | Author on the cover; more authors separated by `;`. Empty = from the latest Git tag (if `authorFromGit`), otherwise not shown |
| `authorFromGit` | `true` | Use the author of the latest Git tag when `author` is empty |
| `authorFromGitAll` | `false` | With `authorFromGit`: every commit author from that tag back, alphabetical, separated by `;` |
| `version` | `""` | Version. Empty = latest Git tag (if `versionFromGit`) |
| `versionFromGit` | `true` | Use the latest Git tag when `version` is empty |
| `date` | `""` | Date of the document, free text written as it is (`2026-12-15`, `December 2026`). Empty = automatic (`dateAuto`) |
| `dateAuto` | `true` | With `date` empty: today, or with `dateFromTag` the day of the latest Git tag, as `YYYY-MM-DD`. `false` = no date |
| `dateFromTag` | `false` | With `dateAuto`: the day of the latest Git tag (today without tags) instead of today |
| `showDate` | `true` | Date on the cover (`{date}` in header and footer works either way) |
| `lang` | `""` | `it` or `en`: `lang` attribute, default titles of the table of contents and of the alerts. Empty = app language |
| `output` | `""` | Proposed PDF name. Empty = `<Title>_<Version>.pdf` |
| `outputDir` | `""` | PDF folder, relative to the root. Empty = root |
| `outputUnderscore` | `false` | `true` = spaces in the PDF name become `_` |

### Structure

| Key | Default | Meaning |
| --- | --- | --- |
| `cover` | `true` | Cover page |
| `toc` | `true` | Table of contents |
| `tocTitle` | `""` | Title of the table of contents. Empty = "Table of Contents" / "Indice" according to `lang` |
| `tocDepth` | `3` | Heading levels in the table of contents (1–6) |
| `files` | `[]` | Files included, in order. Accepts `*` and `**`. Empty = default order |
| `exclude` | `[]` | Files or folders left out, `.gitignore`-style patterns |
| `excludeZone.start` | `START_no_print_zone` | Marker that starts a zone left out of the PDF |
| `excludeZone.stop` | `STOP_no_print_zone` | Marker that ends it |

### Page

| Key | Default | Meaning |
| --- | --- | --- |
| `page.size` | `A4` | `A3`, `A4`, `A5`, `Letter`, `Legal` |
| `page.orientation` | `portrait` | `portrait` or `landscape` |
| `page.margins.top` / `bottom` | `18mm` | Margins; units `mm`, `cm`, `in`, `pt` |
| `page.margins.left` / `right` | `16mm` | |

### Header and footer

| Key | Default | Meaning |
| --- | --- | --- |
| `header.left` | `"{title}"` | Text on the left, from page 2 |
| `header.right` | `"{section}"` | Text on the right, from page 2 |
| `header.logo` | `""` | Image in the middle, every page. Empty = `bindmd/header.svg/.png/.jpg` if it exists |
| `footer.pageNumber` | `center` | `left`, `center`, `right`, `off` |
| `footer.pageFormat` | `"{page} / {pages}"` | Format of the page number |
| `footer.left` / `center` / `right` | `""` | Texts |
| `footer.image` | `""` | Image. Empty = `bindmd/footer.svg/.png/.jpg` if it exists |
| `footer.imagePosition` | `left` | `left`, `center`, `right` |

Placeholders: `{title}`, `{subtitle}`, `{author}`, `{version}`, `{date}`, `{section}`, `{page}`, `{pages}` (see [PDF export](pdf-export.md#header-and-footer)).

Image paths are relative to the file that contains them; absolute and network paths are accepted too.

Page number, image and texts cannot share a footer position: an overlap is an error that blocks the export until it is fixed.

### Code

| Key | Default | Meaning |
| --- | --- | --- |
| `code.colors` | `true` | `false` = all code in one dark color |

### Warnings

| Key | Default | Meaning |
| --- | --- | --- |
| `lint.rules` | `{}` | markdownlint rules on or off for this project, same format as `.markdownlint.json` (for example `MD013: false`) |
| `lint.markers` | `""` | Markers written by **Turn off**: `markdownlint`, `bindmd`, `custom`. Empty = app setting |
| `lint.start` | `START_no_lint` | Custom start marker (used with `custom`) |
| `lint.stop` | `STOP_no_lint` | Custom end marker |

See [Warnings and formatting](warnings.md).

## Examples

A report with company letterhead, no cover, page numbers on the right:

```yaml
title: Quarterly report
subtitle: Q3 2026
cover: false
header:
  left: "{title} · {version}"
  right: "{section}"
  logo: bindmd/logo.svg
footer:
  pageNumber: right
  pageFormat: "Page {page} of {pages}"
  left: "Internal use only"
```

A manual with chapters in a set order, drafts left out:

```yaml
title: User manual
tocDepth: 2
files:
  - README.md
  - chapters/**/*.md
  - appendices/*.md
exclude:
  - drafts/
outputDir: pdf
```

## PDF file name

Characters not allowed by Windows or other file systems (`\ / : * ? " < > |` and control characters) become `_`; multiple spaces become one (or `_` with `outputUnderscore`); leading and trailing dots and spaces are removed; reserved Windows names such as `CON` or `NUL` get a `_` in front. This also applies to a name written in `output`, of which only the file name is kept (`.pdf` added if missing).

Example: title `Guide: part 1/2`, version `1.0` → `Guide_part 1_2_1.0.pdf`.

---

Previous: [PDF export](pdf-export.md) · Next: [Warnings and formatting](warnings.md)
