# Installation

[← Back to the README](../../README.md) · [Italiano](../it/installazione.md)

## Requirements

- Windows 10 or 11, 64-bit.
- A few hundred MB of free disk space: the installer is about 170 MB and Pandoc alone takes over 200 MB once unpacked.
- Nothing else: Pandoc, the fonts and the browser engine used for the PDF are inside the package. Node.js and Git are **not** needed.

A Linux build is planned; for now Linux users can run BindMD from source (see [Development](development.md)).

## Download

The direct link always downloads the latest version: **[BindMD-Setup.exe](https://github.com/FMazz97/BindMD/releases/latest/download/BindMD-Setup.exe)**.

Alternatively:

1. Go to the [Releases page](https://github.com/FMazz97/BindMD/releases).
2. In the latest release, scroll down past the release notes to **Assets** and download `BindMD-Setup.exe`. The other files listed there are used by automatic updates and are not needed. The version is not in the file name: it shows in the installer window and in the file properties.

The other two files of the release (`.blockmap` and `latest.yml`) are used by automatic updates: they are not needed for installing.

## Running the installer

The installer is per user: it installs into the user profile and never asks for administrator rights. Its texts follow the language of Windows (English or Italian).

### SmartScreen warning

The installer is not digitally signed yet, so on the first run Windows may show **"Windows protected your PC"**. To go on, click **More info**, then **Run anyway**. Code signing is planned for a later release.

### Installation folder

The default folder is fine for almost everyone; it can be changed on the second page.

### Windows integration options

A dedicated page offers four options, grouped in two sections.

| Option | Default | What it does |
| --- | --- | --- |
| Register BindMD in the "Open with" menu for Markdown files (.md) | On | BindMD appears in **Open with** for `.md` and `.markdown` files |
| Register BindMD in the "Open with" menu for text files (.txt) | Off | The same for `.txt` files. Off by default so that Notepad stays the usual choice |
| Add "Open with BindMD" to the context menu of files (.md, .txt) and folders | On | Right-click entry on `.md`/`.txt` files, on folders and on the empty area of a folder. On Windows 11 it sits under **Show more options** |
| Add BindMD to the PATH (for use from the terminal) | On | Enables the `bindmd` command in any new terminal (see [Command line](command-line.md)) |

When reinstalling or updating, the page proposes the choices made the previous time.

### BindMD already installed

When the installer finds BindMD already installed, it skips the questions about users and folder and opens with a page that says what will happen:

| Installed version | Page | Button on the options page |
| --- | --- | --- |
| Older than the installer | **Update** to the new version | **Update** |
| The same | **Repair**: the files are installed again | **Repair** |
| Newer than the installer | Warning: the newer version is replaced with the older one; options added in later versions may be lost | **Install anyway** |

In every case the settings and the Windows integration choices are kept.

### Making BindMD the default app for `.md` files

Windows does not allow a program to set itself as the default. To do it once:

1. Right-click any `.md` file and choose **Open with › Choose another app**.
2. Select **BindMD** and tick **Always** (or **Always use this app**).

The same page of Windows can be reached from BindMD: **Settings › PDF and system › Default apps of Windows › Open…**.

## Automatic updates

With **Check for updates automatically** on (default), BindMD looks for a new release at every start and downloads it in the background. When the download is complete a message offers:

- **Restart now**: BindMD closes as usual (asking about unsaved files), a small installer window shows the progress, without questions, and BindMD starts again when it is done;
- **Later**: the update is installed silently when BindMD is closed, and BindMD does not start again by itself.

The Windows integration options chosen at installation are kept across updates.

To update by hand, download and run the new installer: it recognizes the installed version (see [BindMD already installed](#bindmd-already-installed)) and keeps the settings.

## Uninstall

Use **Settings › Apps › Installed apps › BindMD › Uninstall** in Windows. The first page lists what is removed: the program, the "Open with" entries, the right-click menu and the `bindmd` command in the PATH. Documents and projects are never touched.

The box **Also delete the BindMD preferences (settings, recent files, rules)**, unticked by default, removes `%APPDATA%\BindMD` too. Left unticked, the preferences stay, so a later reinstall starts with the same settings.

## Where BindMD keeps its data

| What | Where |
| --- | --- |
| Program | The installation folder chosen in the installer |
| App settings and recent files | `%APPDATA%\BindMD\settings.json` |
| Temporary files of the PDF export | System temporary folder, removed automatically |
| Project settings | Only where asked: `bindmd.yaml` or a block inside a `.md` file (see [Configuration](configuration.md)) |

---

Next: [Getting started](getting-started.md)
