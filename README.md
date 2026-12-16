# BindMD

**English** · [Italiano](README-it.md)

BindMD is a desktop Markdown editor with a live preview that turns a single file or a whole documentation folder into a properly laid-out PDF: cover page, table of contents with page numbers, header, footer, letterhead and clickable bookmarks.

It is built for people who have never written Markdown and for people who write it every day. Beginners get a formatting bar, guided dialogs and warnings that explain what is wrong and fix it with one click. Experienced users get plain `.md` files, a YAML configuration, keyboard shortcuts and a command line for automated exports.

> [!NOTE]
> BindMD is at version 0.x: everything described here works, but details may still change between releases.

## Why BindMD

Markdown is the common language of written text today: ChatGPT, Claude, Gemini, Copilot and most AI assistants answer in Markdown, and so do README files, wikis and technical notes. Files are tiny, open anywhere and, once rendered, look clean and easy to read. Its weak point has always been print: turning `.md` files into a document to hand over usually means copying everything into Word or setting up command-line tools. BindMD closes that gap.

- **Documentation without templates.** A draft written with an AI or by hand is already structured; BindMD adds cover, table of contents, page numbers and letterhead, with no Word template or publishing software.
- **What you see is what gets printed.** The preview uses the same converter, stylesheet and line width as the PDF.
- **One file or a hundred.** A single note becomes a PDF; a folder of chapters becomes one book with a shared table of contents.
- **Nothing else to install.** Pandoc, fonts and the print engine are included; Git is not needed, even for versions read from Git tags.
- **No clutter.** Files stay plain `.md`, readable on GitHub or in any editor, and BindMD never adds files to a project unless asked.

## Download and install

**[⬇ Download BindMD for Windows](https://github.com/FMazz97/BindMD/releases/latest/download/BindMD-Setup.exe)** (latest version, 64-bit)

1. Download the installer with the link above. Alternatively, open the [Releases page](https://github.com/FMazz97/BindMD/releases), scroll down past the notes of the latest release to **Assets** and download `BindMD-Setup.exe`. The other files are used by automatic updates and are not needed.
2. Run it. The installer works per user and does not ask for administrator rights.
3. Choose the Windows integration options (file associations, right-click menu, PATH) and finish.

Requirements: Windows 10 or 11, 64-bit. Details, including the SmartScreen warning shown by an unsigned installer, are in [Installation](docs/en/installation.md).

## Features at a glance

| Area | What it does |
| --- | --- |
| Editor | New files and projects from the start page, recent files and folders, tabs, file tree, syntax colors, search and replace, automatic save, undo/redo with a list of named actions, changes made by other programs merged with yours |
| Formatting bar | Bold, italic, strikethrough, code, code blocks with language, quotes and alerts, bulleted and numbered lists and task lists, tables with column alignment, images, collapsible sections, upper/lower case, indentation |
| Preview | Live, side by side, synchronized scrolling, clickable task boxes, zoom, light and dark theme |
| PDF | Cover with author, version and date (also from Git), table of contents with page numbers, header and footer with placeholders, logo and footer image, page size and margins, PDF bookmarks, balanced last pages |
| Projects | Several projects open at once, print order by drag and drop, files left out of the PDF marked in the tree, zones of text left out of the PDF, print settings taken from another project |
| Checks | Broken links and images, markdownlint rules with one-click fixes, "Fix all", automatic formatting |
| Configuration | `bindmd.yaml` or a hidden block at the top of a `.md` file; title, version and author can come from Git tags |
| Windows integration | "Open with", right-click menu on files and folders, `bindmd` command in the terminal, automatic updates |
| Languages | Interface in English and Italian; light, dark or system theme |

## Quick start

1. Start BindMD and click **Open folder** (or **Open file**), or drag a folder or a `.md` file onto the window. To start from scratch, use **New file** or **New project** on the start page.
2. Edit on the left, watch the preview on the right.
3. Press **Ctrl+P** to open the print panel, set title, cover and header, then click **Generate PDF…**.

New to Markdown? Start from [Markdown basics](docs/en/markdown-basics.md): ten minutes are enough to write a well-structured document.

## Documentation

| Guide | Contents |
| --- | --- |
| [Installation](docs/en/installation.md) | Download, installer options, updates, uninstall |
| [Getting started](docs/en/getting-started.md) | The window, single files and projects, the first PDF |
| [Markdown basics](docs/en/markdown-basics.md) | The syntax, with the matching buttons of the formatting bar |
| [Editor and preview](docs/en/editor.md) | Tree, tabs, formatting bar, images, tables, preview, search |
| [PDF export](docs/en/pdf-export.md) | Print panel, print order, header and footer, letterhead, print preview |
| [Configuration](docs/en/configuration.md) | `bindmd.yaml`, the `<!--bindmd` block, every key explained |
| [Warnings and formatting](docs/en/warnings.md) | Link checks, markdownlint, Fix, Turn off, Fix all, Format |
| [App settings](docs/en/settings.md) | Every option of the Settings dialog |
| [Keyboard shortcuts](docs/en/shortcuts.md) | All the shortcuts in one table |
| [Command line](docs/en/command-line.md) | `bindmd` and `bindmd --export` |
| [Troubleshooting](docs/en/troubleshooting.md) | Common problems and their solutions |
| [Development](docs/en/development.md) | Building from source, repository layout, releases |

## Build from source

```text
git clone https://github.com/FMazz97/BindMD.git
cd BindMD
npm install
npm run fetch-resources
npm run dev
```

Node.js 22.18 or later is required. See [Development](docs/en/development.md) for tests, the installer build and the release process.

## Roadmap

Planned, in no fixed order: a VS Code extension, an integrated Git panel (diff, commit, sync with GitHub or a network share), code signing and a Linux build.

## Credits and license

BindMD is released under the [MIT License](LICENSE).

It relies on [Electron](https://www.electronjs.org/), [Pandoc](https://pandoc.org/) (GPL, shipped as a separate program with its license), [CodeMirror](https://codemirror.net/), [React](https://react.dev/), [markdownlint](https://github.com/DavidAnson/markdownlint), [pdf.js](https://mozilla.github.io/pdf.js/), [pdf-lib](https://pdf-lib.js.org/) and [isomorphic-git](https://isomorphic-git.org/). Fonts: Noto Sans, JetBrains Mono and Noto Color Emoji, all under the SIL Open Font License.
