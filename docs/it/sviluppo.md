# Sviluppo

[← Torna al README](../../README-it.md) · [English](../en/development.md)

Questa pagina è per chi vuole compilare BindMD dai sorgenti, modificarlo o pubblicare una release. Il documento di progetto completo, con tutte le decisioni e le loro ragioni, è [docs/design.md](../design.md).

## Requisiti

- **Node.js 22.18** o successivo, con npm (dalla 22.18 Node esegue direttamente il TypeScript di `npm run docs-images`).
- **Git**.
- Connessione a Internet per la prima installazione: npm scarica le dipendenze ed Electron (circa 100 MB); `fetch-resources` scarica Pandoc e i font.
- Windows x64 o Linux x64: le piattaforme per cui `fetch-resources` sa scaricare Pandoc.

Pandoc e i font **non** vanno installati nel sistema: finiscono in `resources/` (ignorata da Git) e l'app li usa da lì.

## Primo avvio

```text
git clone https://github.com/FMazz97/BindMD.git
cd BindMD
npm install                 # dipendenze di core e app, ed Electron
npm run fetch-resources     # Pandoc 3.14 e font in resources/, verificati con SHA-256 (--force per riscaricarli)
npm run dev                 # avvia l'app con ricaricamento automatico dell'interfaccia
```

In alternativa, senza ricaricamento automatico:

```text
npm run build               # compila in packages/app/out
npx electron packages/app   # avvia BindMD
```

Si può passare una cartella o un file come argomento: `npx electron packages/app test/fixtures/letterhead`.

## Comandi utili

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | App in modalità sviluppo |
| `npm run build` | Compilazione con electron-vite |
| `npm test` | Test vitest di core e app (non richiedono Pandoc) |
| `npm run typecheck` | Controllo dei tipi TypeScript |
| `npm run check` | typecheck + test + build, come nella CI |
| `npm run dist` | Installer Windows in `packages/app/dist` (richiede prima `fetch-resources`) |
| `npm run icons` | Rigenera `icon.png` e `icon.ico` da `resources/icons/icon.svg` |
| `npm run fetch-test-projects` | Scarica un progetto di prova più grande con il PDF di riferimento in `test/external/` |
| `npm run check-version` | Controlla che il tag Git corrisponda alla versione dell'app |
| `npm run docs-images` | Ridisegna l'immagine della finestra principale usata in questa guida (`docs/images/main-window-*.svg`), con le etichette dell'app |

Anche l'esportazione da riga di comando funziona dai sorgenti:

```text
npx electron packages/app --export <cartella|file.md> [-o file.pdf] [--config file.yaml] [--as-project] [--keep] [--open]
```

### Note

- Le impostazioni vanno nel profilo dell'utente (`%APPDATA%\BindMD` su Windows). Per un profilo pulito: variabile d'ambiente `BINDMD_USER_DATA=<cartella>`.
- Su Windows, lanciare `npm install` e `npm test` da un percorso con la lettera dell'unità scritta come la usa l'ambiente in cui si lavora (terminale, editor). In certi casi una lettera maiuscola o minuscola diversa da quella attesa può interferire, e i test non partono.
- Se anteprima o PDF segnalano che Pandoc manca, non è stato eseguito `npm run fetch-resources`.

## Struttura del repository

```text
BindMD/
├─ packages/
│  ├─ core/            @bindmd/core: progetto → PDF, senza interfaccia
│  │  ├─ src/config/   lettura, unione, validazione e scrittura della configurazione
│  │  ├─ src/project/  scansione e ordine dei file, titolo/versione/autore da Git
│  │  ├─ src/pandoc/   binario e conversione Pandoc
│  │  ├─ src/build/    assemblaggio HTML, geometria della pagina, misure delle immagini
│  │  ├─ src/print/    stampa in due passaggi, livello intestazione/piè di pagina, segnalibri
│  │  ├─ src/preview/  HTML dell'anteprima live
│  │  ├─ src/lint/     markdownlint, controllo dei link, marcatori, formattazione
│  │  ├─ assets/       export.lua, github-pdf.css, page.js, code-colors.js, file dell'anteprima
│  │  └─ test/
│  └─ app/             @bindmd/app: Electron
│     ├─ src/main/     processo principale: finestra, IPC, aree di lavoro, protocollo bmd://, stampa, impostazioni, CLI, aggiornamenti
│     ├─ src/preload/  ponte window.bindmd
│     ├─ src/renderer/ interfaccia React, editor CodeMirror
│     ├─ src/shared/   tipi, testi it/en, testi degli avvisi
│     ├─ build/        script dell'installer (installer.nsh), script del PATH, bindmd.cmd
│     └─ test/
├─ resources/          icone (in Git); pandoc/ e fonts/ (scaricati, non in Git)
├─ scripts/            download delle risorse, icone, controllo della versione, strumenti di verifica, immagini della guida
├─ test/fixtures/      piccoli progetti di prova
└─ docs/               documento di progetto e questa guida
```

### API principale del core

```ts
loadProject(target, { asProject?, blockFile?, externalConfig? }): Promise<Project>
exportPdf(project, printer, resources, { keepBuild?, onProgress? }): Promise<ExportResult>
defaultPdfName(project): string
renderPreview(project, file, text, resources, { imageBase }): Promise<{ html, warnings }>
checkProject(project, { markdownlint }): Promise<Warning[]>
checkFile(project, file, text, { markdownlint }): Warning[]
formatMarkdown(text, { rules, fileRules, markers }): string
```

`Printer` astrae il browser: l'app lo implementa con una finestra Electron nascosta. Il core non dipende da Electron, quindi può essere riusato da altri programmi (è prevista un'estensione per VS Code).

### Traduzioni

Tutti i testi dell'interfaccia sono in `packages/app/src/shared/i18n.ts`, un oggetto per lingua con le stesse chiavi; TypeScript segnala le chiavi mancanti. Gli avvisi prodotti dal core sono in inglese (per la riga di comando) e hanno un codice che l'interfaccia traduce (`shared/warnings.ts`). I commenti scritti nei file di configurazione sono in `shared/configComments.ts`.

## Integrazione continua

- `ci.yml`: a ogni push e pull request, `npm ci` e `npm run check` su `windows-latest`.
- `release.yml`: su un tag `vX.Y.Z`, compila l'installer e crea una release in **bozza**.

## Pubblicare una release

1. Aggiornare `"version"` in `packages/app/package.json` (e in `packages/core/package.json`), poi `npm install` per allineare `package-lock.json`.
2. Eseguire `npm run check`; meglio anche `npm run dist`, poi installare e provare `packages/app/dist/BindMD-Setup.exe` (pagina delle opzioni, "Apri con", menu del tasto destro, `bindmd --export` in un terminale nuovo).
3. Commit e push su `main`; aspettare la spunta verde di `ci.yml`.
4. Tag e push: `git tag vX.Y.Z` e `git push origin vX.Y.Z`. Il tag deve corrispondere alla versione, con la `v` davanti, altrimenti il workflow si ferma al primo passo.
5. `release.yml` crea una bozza di release con `BindMD-Setup.exe`, il suo `.blockmap` e `latest.yml` (10–15 minuti), tutti e tre necessari agli aggiornamenti automatici. L'installer non ha la versione nel nome, così il link del README `releases/latest/download/BindMD-Setup.exe` porta sempre all'ultima release pubblicata e non va mai aggiornato; gli aggiornamenti trovano ogni versione grazie al tag nell'indirizzo di download.
6. Su GitHub, aprire la bozza, provare l'installer, scrivere le note di rilascio e fare clic su **Publish release**. Non va segnata come pre-release: le app installate la ignorerebbero.
7. Se qualcosa va storto prima della pubblicazione: cancellare bozza e tag (`git push --delete origin vX.Y.Z`, `git tag -d vX.Y.Z`), correggere e ripartire con lo stesso numero. Dopo la pubblicazione un numero non si riusa.

Il repository deve restare pubblico: `electron-updater` legge le release senza credenziali.

## Contribuire

Segnalazioni e pull request sono benvenute. Prima di aprire una pull request, eseguire `npm run check`. Per modifiche all'impaginazione del PDF, confrontare il risultato sui progetti di prova (`test/fixtures/`, e `test/external/` dopo `fetch-test-projects`); gli strumenti di verifica in `scripts/` (`ui-shot.mjs`, `compare-pdf.mjs`, `render-pages`, `pdf-fonts.mjs`) sono descritti in [docs/design.md](../design.md).

---

Indietro: [Risoluzione dei problemi](risoluzione-problemi.md) · [Torna al README](../../README-it.md)
