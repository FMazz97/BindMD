# App settings

[← Back to the README](../../README.md) · [Italiano](../it/impostazioni.md)

**Settings** (gear icon, or **Ctrl+,**) holds the preferences of BindMD itself. They apply to every project and are stored in `%APPDATA%\BindMD\settings.json`, together with the list of recent files.

Settings that change the PDF of a project (title, cover, margins…) are not here: they belong to the project and are set in the print panel (see [PDF export](pdf-export.md)).

## General

| Setting | Default | Notes |
| --- | --- | --- |
| Language | System | English or Italian; with a system language other than these two, English. Also the default language of new PDFs |
| Theme | System | System, Light or Dark, for the whole interface and the preview. The PDF is always light |
| Editor font size | 13 px | From 10 to 24 px; also Ctrl+wheel in the editor |

## Editor and preview

| Setting | Default | Notes |
| --- | --- | --- |
| Save automatically | Off | Saves one second after the last change |
| Synchronized scrolling between editor and preview | On | |
| Code colors in the preview | On | Off = code in one color in the preview (the PDF follows `code.colors` of the project) |

## Checks

| Setting | Default | Notes |
| --- | --- | --- |
| Markdown checks (markdownlint) | Off | With **Rules…**: marker form and every rule on or off |
| Warnings about links and images | On | Missing files, images and headings |

See [Warnings and formatting](warnings.md).

## File tree

| Setting | Default | Notes |
| --- | --- | --- |
| Show the unsupported files in the tree | Off | Shown in grey, they cannot be opened |
| Open in the tree also the folders without supported files | Off | Lets them be expanded, still in grey |

## PDF and system

| Setting | Default | Notes |
| --- | --- | --- |
| Open the PDF after generating it | On | In the default PDF reader |
| Check for updates automatically | On | See [Installation](installation.md#automatic-updates) |
| Default apps of Windows › Open… | | Opens the Windows page to choose BindMD for `.md` files |

At the bottom: the installed version and **Guide**, a link to this documentation on GitHub in the language of the interface.

## Settings and new versions

Values already chosen are kept by updates. When a new version adds a setting, it starts from its default.

To start from scratch, close BindMD and delete `%APPDATA%\BindMD\settings.json`.

---

Previous: [Warnings and formatting](warnings.md) · Next: [Keyboard shortcuts](shortcuts.md)
