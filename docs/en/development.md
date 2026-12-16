# Development

[← Back to the README](../../README.md) · [Italiano](../it/sviluppo.md)

This page is for those who want to build BindMD from source, change it or publish a release. The full design notes, with every decision and its reasons, are in [docs/design.md](../design.md) (Italian).

## Requirements

- **Node.js 22.18** or later, with npm (from 22.18 Node runs the TypeScript of `npm run docs-images` as it is).
- **Git**.
- Internet access for the first install: npm downloads the dependencies and Electron (about 100 MB); `fetch-resources` downloads Pandoc and the fonts.
- Windows x64 or Linux x64: the platforms for which `fetch-resources` can download Pandoc.

Pandoc and the fonts are **not** installed in the system: they go into `resources/` (ignored by Git) and the app uses them from there.

## First run

```text
git clone https://github.com/FMazz97/BindMD.git
cd BindMD
npm install                 # dependencies of core and app, and Electron
npm run fetch-resources     # Pandoc 3.14 and fonts into resources/, SHA-256 verified (--force to download again)
npm run dev                 # starts the app with hot reload of the interface
```

Alternatively, without hot reload:

```text
npm run build               # builds into packages/app/out
npx electron packages/app   # starts BindMD
```

A folder or file can be passed as an argument: `npx electron packages/app test/fixtures/letterhead`.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | App in development mode |
| `npm run build` | Build with electron-vite |
| `npm test` | vitest tests of core and app (they do not need Pandoc) |
| `npm run typecheck` | TypeScript checks |
| `npm run check` | typecheck + test + build, as in CI |
| `npm run dist` | Windows installer in `packages/app/dist` (needs `fetch-resources` first) |
| `npm run icons` | Rebuilds `icon.png` and `icon.ico` from `resources/icons/icon.svg` |
| `npm run fetch-test-projects` | Downloads a larger test project with its reference PDF into `test/external/` |
| `npm run check-version` | Checks that the Git tag matches the app version |
| `npm run docs-images` | Redraws the picture of the main window used in this guide (`docs/images/main-window-*.svg`), with the labels of the app |

The export from the command line works from source too:

```text
npx electron packages/app --export <folder|file.md> [-o file.pdf] [--config file.yaml] [--as-project] [--keep] [--open]
```

### Notes

- Settings go to the user profile (`%APPDATA%\BindMD` on Windows). For a clean profile, set the environment variable `BINDMD_USER_DATA=<folder>`.
- On Windows, run `npm install` and `npm test` from a path with the drive letter written the way the environment in use writes it (terminal, editor). In some cases an upper or lower case letter other than the expected one can interfere, and the tests do not start.
- If the preview or the PDF report that Pandoc is missing, `npm run fetch-resources` has not been run.

## Repository layout

```text
BindMD/
├─ packages/
│  ├─ core/            @bindmd/core: project → PDF, no interface
│  │  ├─ src/config/   reading, merging, validating and writing the configuration
│  │  ├─ src/project/  file scan and order, title/version/author from Git
│  │  ├─ src/pandoc/   Pandoc binary and conversion
│  │  ├─ src/build/    HTML assembly, page geometry, image sizes
│  │  ├─ src/print/    two-pass print, header/footer layer, PDF bookmarks
│  │  ├─ src/preview/  HTML of the live preview
│  │  ├─ src/lint/     markdownlint, link checks, markers, formatting
│  │  ├─ assets/       export.lua, github-pdf.css, page.js, code-colors.js, preview files
│  │  └─ test/
│  └─ app/             @bindmd/app: Electron
│     ├─ src/main/     main process: window, IPC, workspaces, bmd:// protocol, print, settings, CLI, updates
│     ├─ src/preload/  window.bindmd bridge
│     ├─ src/renderer/ React interface, CodeMirror editor
│     ├─ src/shared/   types, it/en texts, warning texts
│     ├─ build/        installer script (installer.nsh), PATH script, bindmd.cmd
│     └─ test/
├─ resources/          icons (in Git); pandoc/ and fonts/ (downloaded, not in Git)
├─ scripts/            resource download, icons, version check, verification tools, pictures of the guide
├─ test/fixtures/      small test projects
└─ docs/               design notes and this guide
```

### Main API of the core

```ts
loadProject(target, { asProject?, blockFile?, externalConfig? }): Promise<Project>
exportPdf(project, printer, resources, { keepBuild?, onProgress? }): Promise<ExportResult>
defaultPdfName(project): string
renderPreview(project, file, text, resources, { imageBase }): Promise<{ html, warnings }>
checkProject(project, { markdownlint }): Promise<Warning[]>
checkFile(project, file, text, { markdownlint }): Warning[]
formatMarkdown(text, { rules, fileRules, markers }): string
```

`Printer` abstracts the browser: the app implements it with a hidden Electron window. The core has no dependency on Electron, so it can be reused by other hosts (a VS Code extension is planned).

### Translations

All interface texts are in `packages/app/src/shared/i18n.ts`, one object per language with the same keys; TypeScript reports any missing key. Warnings produced by the core are in English (for the command line) and carry a code that the interface translates (`shared/warnings.ts`). Comments written into configuration files are in `shared/configComments.ts`.

## Continuous integration

- `ci.yml`: on every push and pull request, `npm ci` and `npm run check` on `windows-latest`.
- `release.yml`: on a `vX.Y.Z` tag, builds the installer and creates a **draft** release.

## Publishing a release

1. Update `"version"` in `packages/app/package.json` (and in `packages/core/package.json`), then `npm install` to align `package-lock.json`.
2. Run `npm run check`; ideally also `npm run dist`, then install and try `packages/app/dist/BindMD-Setup.exe` (options page, "Open with", right-click menu, `bindmd --export` in a new terminal).
3. Commit and push to `main`; wait for the green check of `ci.yml`.
4. Tag and push: `git tag vX.Y.Z` and `git push origin vX.Y.Z`. The tag must match the version with a `v` in front, or the workflow stops at the first step.
5. `release.yml` creates a draft release with `BindMD-Setup.exe`, its `.blockmap` and `latest.yml` (10–15 minutes), all three needed by the automatic updates. The installer has no version in its name, so the README link `releases/latest/download/BindMD-Setup.exe` always points to the latest published release and never needs updating; the updater finds each version through the tag in the download address.
6. On GitHub, open the draft, try the installer, write the release notes and click **Publish release**. Do not mark it as a pre-release: installed apps would ignore it.
7. If something goes wrong before publishing: delete the draft and the tag (`git push --delete origin vX.Y.Z`, `git tag -d vX.Y.Z`), fix, and start again with the same number. After publishing, a number is never reused.

The repository must stay public: `electron-updater` reads the releases without credentials.

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run `npm run check`. For changes to the layout of the PDF, compare the output on the test projects (`test/fixtures/`, and `test/external/` after `fetch-test-projects`); the verification tools in `scripts/` (`ui-shot.mjs`, `compare-pdf.mjs`, `render-pages`, `pdf-fonts.mjs`) are described in [docs/design.md](../design.md).

---

Previous: [Troubleshooting](troubleshooting.md) · [Back to the README](../../README.md)
