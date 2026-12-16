# PDF export

[← Back to the README](../../README.md) · [Italiano](../it/esportazione-pdf.md)

Every PDF comes from the **print panel**: **Print…** in the toolbar, **Ctrl+P**, or a double click on the project summary in the sidebar. The panel works on the project of the active file; with no file open and several projects, BindMD asks which one.

## How the PDF is made

```text
.md files ──► Pandoc ──► one HTML page ──► Chromium print ──► page numbers ──► header/footer ──► PDF
                          (cover, TOC,       (draft)           in the TOC         and bookmarks
                           documents)
```

1. Each file is converted by Pandoc, with the same filter used by the preview.
2. Cover, table of contents and documents are joined into one HTML page, with the embedded fonts (Noto Sans, JetBrains Mono, Noto Color Emoji).
3. A first print measures on which page every heading falls; the numbers are written into the table of contents and the PDF is printed again.
4. Header and footer are drawn on every page, then the PDF bookmarks are added.

Layout rules applied automatically:

- every file, and every further level-1 heading (`#`) inside a file, starts on a new page;
- a heading is never left alone at the bottom of a page, and a sentence that introduces a list or a table stays with it;
- tables, code blocks, lists, quotes, alerts and images are kept on one page; only blocks taller than 40% of the page may be split, and a split table repeats its title row;
- when the last page of a chapter would hold just a few lines, the page before is broken a little earlier, so the two pages are better balanced;
- collapsible sections (`<details>`) are printed open.

## The print panel

The panel has five pages on the left. Changes apply immediately to **Print preview** and **Generate PDF…**, even if not saved.

### Document

| Field | Notes |
| --- | --- |
| Title | Empty = first `# heading` of the main file (or of the file), otherwise the folder name. The source is shown under the field |
| Subtitle | On the cover; empty = none |
| Author | On the cover; more authors separated by `;`. Empty = from Git (see below) |
| Version | Empty = latest Git tag, if **Use the latest Git tag when the version is empty** is on |
| Date | Free text, written as it is (`2026-12-15`, `December 2026`). Empty = automatic, with **Automatic date when the date is empty** (on by default) and one of **Today (when the PDF is made)** or **Day of the latest Git tag** (today if there are no tags), in the form `YYYY-MM-DD`; with the automatic date off and the field empty, no date. Under the field: the date that will be used and where it comes from |
| Date on the cover | Shows the date on the cover; `{date}` in header and footer uses the same date either way |
| Language of the document | App language, Italian or English: default titles of the table of contents and of the alerts |
| PDF name | Empty = `<Title>_<Version>.pdf`; the resulting name is shown under the field |
| Spaces of the name become _ | Off by default. Characters not allowed in file names (`\ / : * ? " < > \|`) always become `_` |
| PDF folder | Relative to the project root, created if missing; empty = root |

**Title, version and author from Git.** If the folder is a Git repository, BindMD reads it directly (Git does not need to be installed):

- version = the latest tag reachable from the current commit;
- author = who created that tag (annotated tag) or the author of its commit (lightweight tag);
- with **Every author from that tag back, in alphabetical order**, all the commit authors up to that tag, separated by `;`;
- date (with **Day of the latest Git tag**) = when that tag was created (annotated tag) or the date of its commit (lightweight tag).

Without tags, version and author stay empty. A value written in a field always wins: while author, version or date are filled in by hand, their Git boxes are greyed out.

### Files and print order

Not available for a single file. The tree lists the folders and files in print order:

- the checkbox of a file includes or excludes it; that of a folder acts on its whole content (a dash and a count such as "2 / 3" when partly included);
- a file or a whole folder can be **dragged** among the elements of the same folder; a blue line shows where it goes;
- **Default order** returns to the natural order.

With the natural order only the excluded files are saved (`exclude`); otherwise the full list is saved (`files`). Patterns written by hand in the configuration are replaced when the list is changed here, and the panel warns before.

### Page

- **Paper size**: A3, A4, A5, Letter, Legal. **Orientation**: portrait or landscape.
- **Margins**: top, bottom, left, right, in `mm`, `cm`, `in` or `pt`. With a logo or a footer image the text keeps clear of them by itself.
- **Cover page** and **Table of contents**, with its title and the heading levels to include (1–6, default 3).
- **Colors in the code**: off = all code in one dark color, useful for black and white printing.
- **Zones left out of the PDF**: the names of the start and end markers (default `START_no_print_zone` / `STOP_no_print_zone`).

### Header and footer

**Header** (from page 2): text on the left (default `{title}`), text on the right (default `{section}`), **Logo** in the middle (on every page, including page 1).

**Footer**: page number position (left, center, right, none) and format (default `{page} / {pages}`; clickable examples such as `Page {page} of {pages}`), image and its position, texts on the left, center and right.

Under each text, **Result:** shows how it will look. A position taken by the page number or by the image cannot hold a text: the field is greyed out. If a configuration written by hand creates an overlap, the panel shows it in red and blocks the preview and the PDF until it is fixed.

**Placeholders**, usable in any header and footer text, also several in the same text:

| Placeholder | Replaced by |
| --- | --- |
| `{title}` | Title |
| `{subtitle}` | Subtitle |
| `{author}` | Author |
| `{version}` | Version |
| `{date}` | Date of the document (**Date** field of the Document page) |
| `{section}` | Current chapter (the level-1 heading in progress); empty when it repeats the title |
| `{page}` | Page number |
| `{pages}` | Total pages |

### Warnings

Markers that turn warnings off and markdownlint rules of the project. See [Warnings and formatting](warnings.md#project-rules).

## Letterhead: logo and footer image

The simplest way: create a `bindmd` folder in the project root and put inside it

- `header.svg` (or `.png`, `.jpg`): the logo in the middle of the header;
- `footer.svg` (or `.png`, `.jpg`): the footer image.

They are picked up automatically when the **Logo** and **Image** fields are empty. Alternatively those fields accept a path relative to the configuration file, an absolute path or a network path.

The header band grows with the logo up to 10% of the page height (29.7 mm on portrait A4); a larger logo is scaled down. The same rule applies to the footer image. The text margin grows when needed, so the body never ends up under the header or the footer.

## Print preview and saving

- **Print preview** builds the complete PDF and shows it over the window, with page counter and zoom (Ctrl+wheel, Ctrl++ / Ctrl+- / Ctrl+0). **Save PDF…** saves exactly that PDF without building it again; **Esc** or **Close** go back to the panel.
- **Generate PDF…** asks where to save (in the PDF folder, with the proposed name), shows the progress and ends with **Open** and **Show in folder**.

Open files with unsaved changes are saved or discarded first (the usual dialog), because the PDF is made from the files on disk. If a file of the project still holds conflict markers, BindMD asks for confirmation (**Generate anyway**), because both versions would be printed (see [Editor and preview](editor.md#files-changed-by-other-programs)). If the PDF is open in another program, BindMD says so: close the reader and try again.

## Saving the print settings

At the bottom left of the panel:

- **Save settings** writes the settings into the project configuration. The first time, BindMD asks where: `bindmd.yaml` in the root, or a block at the top of the main file. A single file always uses its own block.
- **Every setting** (default) writes all the keys, defaults included, so the PDF comes out the same on any computer. **Only what differs from the app** writes only the changed values and removes the others.
- The source in use is shown below ("Saved in: bindmd.yaml"), with **Move to README.md** / **Move to bindmd.yaml** to move the settings from one place to the other, comments included.
- The comments written next to each key follow the language of the document; comments that BindMD wrote in the other language are translated, those written by hand stay as they are.
- Open files touched by the save take the new text as a normal change: **Ctrl+Z** in the editor brings back the previous text ("Print settings").

## Settings of another project

**Use the settings of another project…**, at the top of the panel, takes the print settings of another project, so that several documents can share the same look (letterhead, margins, header and footer). It accepts the `bindmd.yaml` of a project folder, another `.yaml` file, or a `.md` file with a `<!--bindmd` block.

The values fill the panel, with the paths of logo and images adjusted for the current project; title, subtitle, author, version, date, PDF name and files stay those of the current document. Nothing is written: the panel shows "from …, not saved", and the settings reach the current project only with **Save settings**. The other project is never changed.

Closing the panel with unsaved changes (Esc, click outside, ×) asks for confirmation. All the details on the configuration are in [Configuration](configuration.md).

---

Previous: [Editor and preview](editor.md) · Next: [Configuration](configuration.md)
