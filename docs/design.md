# BindMD: documento di progetto

Editor Markdown con anteprima live ed esportazione in PDF di progetti di documentazione. Questo documento raccoglie le decisioni prese e definisce architettura, configurazione, interfaccia, distribuzione e fasi di lavoro.

## 1. Obiettivo e principi

- App desktop per colleghi non sviluppatori: apre file `.md` o cartelle di progetto, li modifica con anteprima live, produce un PDF impaginato (copertina, indice con numeri di pagina, intestazione, piè di pagina, carta intestata, rimandi interni).
- La logica di generazione viene da [md2pdf](https://github.com/FMazz97/md2pdf) (pacchetto PowerShell + Node) e resta la stessa: Pandoc con `export.lua`, `github-pdf.css`, `code-colors.js`, stampa in due passaggi per i numeri dell'indice.
- Una sola dipendenza esterna, `pandoc.exe`, inclusa nel pacchetto. Node e Chromium vengono da Electron.
- Prima Windows, ma tutto il codice è portabile su Linux (percorsi con `path`, binari per piattaforma, font incorporati).
- **Il programma non crea file o cartelle nel progetto** se l'utente non lo chiede: file temporanei nella cartella temporanea di sistema, preferenze in `%APPDATA%\BindMD`, configurazione scritta solo al salvataggio esplicito delle impostazioni di stampa.

## 2. Decisioni prese

| Tema | Decisione |
| --- | --- |
| Piattaforma | Electron, ultima versione stabile all'avvio dei lavori; TypeScript |
| Repository | Unico (npm workspaces): `packages/core`, `packages/app`, `packages/vscode` |
| Interfaccia | React + CodeMirror 6, compilazione con electron-vite |
| Lingue | Italiano e inglese; predefinita quella di sistema, ripiego sull'inglese |
| Temi | GitHub chiaro e scuro, automatico da sistema o fisso; vale per tutta l'interfaccia. La stampa è sempre chiara |
| Font | Noto Sans (testo), JetBrains Mono (codice), Noto Color Emoji (emoji, COLRv1), tutti OFL e incorporati; versioni statiche (una per peso), non variabili; JetBrains Mono **senza legature** (`calt`/`liga` spenti nel codice di anteprima e PDF, `no-contextual` in editor e interfaccia): il codice si vede come è scritto, `<!--` e `-->` non diventano frecce |
| Colori del codice | Palette GitHub attuale; nessuna palette mdBook. Disattivabile: tutto il codice in `#1f2328` (anteprima scura: `#e6edf3`) |
| Configurazione | `bindmd.yaml` nella radice **oppure** blocco `<!--bindmd ... -->` in testa al `.md`; stesso schema YAML |
| Elenco predefinito | Tutti i `.md` di tutte le sottocartelle, ordine naturale (sezione 5.3) |
| Carta intestata | Logo al centro dell'intestazione, immagine in una posizione del piè di pagina; cartella fissa `bindmd/` o percorso in configurazione |
| Versione da Git | isomorphic-git (Git non serve sui computer dei colleghi) |
| Avvisi | Controllo dei link + markdownlint, disattivabili |
| Salvataggio PDF | Sempre dal pannello Stampa (nessun "Genera PDF" diretto nella barra). Finestra "Salva con nome" nella cartella `outputDir` (vuota = radice del file/progetto), nome `<Titolo>_<Versione>.pdf`; spazi mantenuti (sostituiti da `_` solo con `outputUnderscore`), caratteri non ammessi dai file system sempre sostituiti da `_` |
| Distribuzione | Installer NSIS per utente, aggiornamenti automatici da GitHub Releases (repository pubblico) |
| Integrazione Windows | Associazione `.md` e `.txt` (chiesta all'installazione), comando `bindmd` nel PATH, "Apri con BindMD" nel menu del tasto destro |
| Firma del codice | Alla fine, se non troppo complicata (SignPath Foundation, gratuita per progetti open source) |
| Icona | Segnaposto semplice con la scritta ".MD", da sostituire alla fine |

## 3. Architettura

### 3.1 Struttura del repository

```text
BindMD/
├─ packages/                # workspace npm (package.json della radice)
│  ├─ core/                 # @bindmd/core: progetto → PDF, senza interfaccia (usato dall'app, poi dall'estensione VS Code)
│  │  ├─ src/config/        # lettura, unione, validazione e scrittura di bindmd.yaml e del blocco <!--bindmd; allineamento delle fonti
│  │  ├─ src/project/       # scansione dei file, ordinamento, "files" ed "exclude", titolo/versione/autore automatici (Git)
│  │  ├─ src/pandoc/        # ricerca del binario, conversione per file, sinonimi dei linguaggi
│  │  ├─ src/build/         # assemblaggio HTML (copertina, indice, documenti), geometria della pagina, misure delle immagini
│  │  ├─ src/print/         # interfaccia Printer, stampa in due passaggi, intestazione/piè di pagina, segnalibri del PDF
│  │  ├─ src/preview/       # HTML dell'anteprima live
│  │  ├─ src/lint/          # markdownlint, controllo dei link, marcatori START/STOP, formattazione, <details>
│  │  ├─ assets/            # export.lua, github-pdf.css, page.js, code-colors.js, preview.html/.css/.js
│  │  └─ test/              # test vitest del core (solo sviluppo)
│  ├─ app/                  # @bindmd/app: Electron
│  │  ├─ src/main/          # processo principale: finestra, IPC, aree di lavoro, protocollo bmd://, stampa, impostazioni, riga di comando, aggiornamenti
│  │  ├─ src/preload/       # ponte window.bindmd tra interfaccia e processo principale
│  │  ├─ src/renderer/      # interfaccia React: albero, schede, editor CodeMirror (src/editor/), anteprima, pannello Stampa, finestre
│  │  ├─ src/shared/        # tipi, testi it/en (i18n), testi degli avvisi: usati da tutti e due i lati
│  │  ├─ test/              # test vitest delle funzioni dell'editor (solo sviluppo)
│  │  ├─ build/             # per l'installer: installer.nsh (pagina delle opzioni e voci di registro), path.ps1 (PATH), bin/bindmd.cmd
│  │  ├─ electron-builder.yml # configurazione dell'installer NSIS e della pubblicazione su GitHub Releases
│  │  ├─ out/               # risultato di `npm run build` (electron-vite), non in Git
│  │  └─ dist/              # risultato di `npm run dist`: installer, latest.yml, win-unpacked/ (non in Git)
│  └─ vscode/               # estensione VS Code (fase 7, rimandata dopo la prima pubblicazione; non ancora creata)
├─ resources/
│  ├─ pandoc/win32-x64/     # scaricato da `npm run fetch-resources`, versione e SHA-256 fissati, non in Git
│  ├─ fonts/                # Noto Sans, JetBrains Mono, Noto Color Emoji + licenze OFL (scaricati, non in Git)
│  └─ icons/                # icon.svg (originale) e icon.png / icon.ico ricavati con `npm run icons`, tutti in Git
├─ scripts/                 # fetch-resources.mjs, fetch-test-projects.mjs, make-icons.cjs, check-version.mjs
│                           # e strumenti di verifica (solo sviluppo): ui-shot.mjs, compare-pdf.mjs, pdf-fonts.mjs, render-pages/
├─ test/                    # progetti di prova (solo sviluppo, nessun test automatico li usa)
│  ├─ fixtures/             # piccoli progetti nel repository: letterhead/ (intestazione e piè di pagina con immagini), single/
│  └─ external/             # progetti scaricati da `npm run fetch-test-projects`, non in Git
├─ docs/                    # design.md (questo documento)
├─ vitest.config.ts         # i test sono packages/*/test/**/*.test.ts (`npm test`)
├─ tsconfig.base.json
├─ .gitattributes          # script Windows (.cmd, .bat, .ps1, .nsh) sempre con fine riga CRLF
└─ .github/workflows/       # ci.yml (controlli a ogni push) e release.yml (installer su tag vX.Y.Z)
```

Nell'installer finiscono solo `packages/app/out` (che include il codice del core, unito dal bundler), le dipendenze di esecuzione dell'app e, come risorse accanto all'app, `assets/` (da `packages/core/assets`), `fonts/` e `pandoc/` (da `resources/`) più `installer/path.ps1`, e accanto all'eseguibile `bin/bindmd.cmd`; i percorsi sono in `packages/app/src/main/resources.ts`: dal repository in sviluppo, da `process.resourcesPath` nell'app installata. Restano fuori `test/`, `packages/*/test/`, `scripts/`, `docs/`, `.build-test/` (cartella di lavoro locale delle prove, ignorata da Git) e i sorgenti TypeScript.

### 3.2 Il modulo `core`

API principale:

```ts
loadProject(target, { asProject?, blockFile?, externalConfig? }): Promise<Project>   // fatto (fase 1)
exportPdf(project, printer, resources, { keepBuild?, onProgress? }): Promise<ExportResult>  // fatto (fase 1)
defaultPdfName(project): string                                                        // fatto (fase 1)
renderPreview(project, file, text, resources, { imageBase }): Promise<{ html, warnings }>   // fatto (fase 3)
checkProject(project, { markdownlint }): Promise<Warning[]>                           // fatto (fase 5)
checkFile(project, file, text, { markdownlint }): Warning[]                           // fatto (fase 5)
formatMarkdown(text, { rules, fileRules, markers }): string                           // fatto (fase 5)
```

`Printer` astrae il browser: apre un HTML con il media `print` emulato, valuta espressioni JavaScript nella pagina e stampa in PDF. L'app lo implementa con una `BrowserWindow` nascosta: `Emulation.setEmulatedMedia` e `Emulation.setDeviceMetricsOverride` via `webContents.debugger` (inviati **dopo** il caricamento: prima della prima navigazione restano bloccati) e `webContents.printToPDF`. Il codice eseguito nella pagina sta in `assets/page.js`, JavaScript puro mai passato dal bundler, perché le funzioni TypeScript serializzate potrebbero essere alterate. L'estensione VS Code non stampa da sola: chiama `bindmd --export`.

Nell'app i file del progetto arrivano all'interfaccia tramite il protocollo `bmd://workspace/<percorso>`, che serve solo file dentro la radice aperta (immagini nell'albero, poi anteprima live). `exportPdf` riporta l'avanzamento con un messaggio in inglese (per il registro della riga di comando) e una fase (`pandoc`, `layout`, `pages`, `final`, `overlay`) che l'interfaccia traduce.

`Resources` (cartella degli asset, dei font e percorso di Pandoc) viene passato dal programma ospite: nel repository in sviluppo, `process.resourcesPath` nell'app installata.

## 4. Pipeline di generazione

1. **Progetto:** cartella radice, configurazione (sezione 5), elenco ordinato dei file.
2. **Dati del documento:** titolo (configurazione, altrimenti primo `# ...` del README o del file singolo, altrimenti nome della cartella), versione (configurazione, altrimenti ultimo tag Git raggiungibile da HEAD), autore (configurazione, altrimenti chi ha creato quell'ultimo tag: il tagger di un tag annotato, altrimenti l'autore del suo commit; con `authorFromGitAll` tutti gli autori dei commit da quel tag indietro, senza doppioni, in ordine alfabetico, separati da virgola; `latestTagAuthors` in `core/src/project/version.ts`, con la cronologia letta una volta sola per tag). Senza tag l'autore resta vuoto.
3. **Pandoc**, un file alla volta, come oggi: `-f gfm-alerts` (se l'estensione esiste), `--wrap=none --columns=10000 --id-prefix=<id>-- --lua-filter=export.lua -M filepath=<file>`, variabili `EXPORT_ROOT`, `EXPORT_FILES`, `EXPORT_EXCLUDE_START`, `EXPORT_EXCLUDE_STOP`. `EXPORT_ROOT` calcolato in JS con `url.pathToFileURL`, corretto su Windows e Linux.
4. **Sinonimi dei linguaggi** (nuovo, nel filtro Lua): `arduino`, `ino` → `cpp`; `jsonc`, `json5` → `json`; `shell`, `console` → `bash`; `tsx`, `mts` → `typescript`; `ps1`, `pwsh` → `powershell`; `bat`, `cmd` → `dosbat`, e altri (tabella `lang_alias` in `export.lua`). La classe originale resta, così `code-colors.js` la riconosce. Pandoc colora 194 linguaggi; quelli senza rifinitura in `code-colors.js` usano comunque la palette GitHub generica. Nel filtro anche: titoli degli alert secondo `lang` (variabile `EXPORT_LANG`) e percorsi delle immagini prima decodificati (`%20` e ogni `%XX` tornano caratteri: lo spazio si può scrivere `%20`, come fa il pulsante Immagine, o reale, in `<…>` o in `src="…"`) e poi ricodificati (`%`, `#`, `?`, spazio) nell'URL. Prima il `%` di `%20` veniva ricodificato in `%2520` e l'immagine non si trovava, né nell'anteprima né nel PDF. Lo stesso per il percorso e l'ancora dei link.
5. **Geometria della pagina** (unica fonte, sezione 5.4): dalla configurazione si calcolano il CSS `@page`, la larghezza della finestra di misura, la soglia del 40% per i blocchi spezzabili e le fasce di intestazione e piè di pagina.
6. **HTML unico:** CSS (con `@font-face` dei font incorporati, poi `github-pdf.css`, poi `@page` e altezza della copertina generati dalla geometria), copertina (se `cover: true`), indice (se `toc: true`), documenti, `code-colors.js` e `page.js`. Con `code.colors: false` il `body` riceve la classe `mono-code`: tutto il codice in `#1f2328`. L'HTML va in una cartella temporanea di sistema (`--keep` la conserva).
7. **Stampa in due passaggi**, come `print-pdf.mjs` di md2pdf: marcatori `@@Hn@@`, pagine e altezza dei titoli lette con pdfjs-dist, numeri nell'indice, puntini ricalcolati, PDF finale. Senza intestazione e piè di pagina di Chromium.
   **Ultima pagina di un capitolo bilanciata** (`markBlocks` / `balancePages` in `page.js`): un capitolo è un file o una parte che inizia con un `#` su pagina nuova. Se la sua ultima pagina è riempita meno del 25% (poche righe rimaste dopo il taglio), la pagina prima viene interrotta prima, al confine di un blocco, così l'ultima arriva a circa il 35%. Senza esagerare: la pagina prima resta piena almeno al 60% e l'ultima non supera il 75%, altrimenti non si cambia nulla (meglio una pagina corta che due mezze pagine). Valgono le regole di sempre: nessun blocco o sezione tagliato, e ciò che deve restare col blocco seguente (titoli, frase che introduce un elenco o una tabella: `break-after: avoid` nel CSS) si sposta con esso. Funzionamento: nella bozza ogni blocco riceve un marcatore invisibile `@@Bn@@`; dalla bozza si leggono pagina e posizione di ogni blocco, dal DOM le altezze; si aggiunge un'interruzione di pagina prima del blocco scelto e si correggono le pagine dei titoli spostati (indice, segnalibri, sezione nell'intestazione). Il numero di pagine non cambia, quindi non serve un'altra bozza. Vale anche per l'ultimo capitolo del documento; non per copertina e indice.
8. **Livello intestazione e piè di pagina** (nuovo, fatto): un secondo HTML con un SVG per ogni pagina del PDF (testi con linea di base esatta, logo, immagine, numero di pagina, troncamento con "…" misurato nel browser), stampato con sfondo trasparente e sovrapposto con pdf-lib (`embedPdf` + `drawPage`). Stessi font del testo, emoji a colori, logo anche SVG. Dimensioni come in md2pdf: intestazione 9 pt, piè di pagina 6,75 pt, colore `#59636e`.
9. **Segnalibri del PDF** (nuovo, fatto): costruiti con pdf-lib dai titoli inclusi nell'indice (solo `#` se `toc: false`), ognuno apre la pagina all'altezza del titolo; primo livello aperto. Scartato `generateDocumentOutline` di Chromium: richiede il PDF con tag e rende l'unione con pdf-lib quattro volte più lenta.
10. **Salvataggio:** finestra di sistema nella radice del progetto o del file, con il nome proposto; poi apertura del PDF (disattivabile nelle impostazioni).

Regole dell'intestazione: pagina 1 solo logo (né titolo né sezione); dalla pagina 2 titolo a sinistra, logo al centro, sezione a destra. La sezione è il `#` di primo livello in corso; prima della prima sezione si mostra il titolo dell'indice.

## 5. Configurazione

### 5.1 Dove si trova

| Dove | Quando usarla |
| --- | --- |
| `bindmd.yaml` nella radice del progetto | Progetti con più file e molte impostazioni. Formato standard, evidenziato e validato dagli editor; non tocca i documenti. È un file in più da tenere con il progetto |
| Blocco `<!--bindmd ... -->` in testa al file principale (README.md, LEGGIMI.md, index.md, indice.md) o a qualunque altro `.md` | Documenti semplici e chi non vuole file in più. Viaggia con il documento. Non visibile in anteprima e in stampa; non può contenere `-->` |

Gerarchia (decisione dell'utente, fase 3), dalla fonte più alta:

1. `bindmd.yaml` nella radice;
2. blocco del file principale: il primo con un blocco tra `README.md`, `LEGGIMI.md`, `index.md`, `indice.md`;
3. blocchi degli altri file del progetto, nell'ordine di stampa;
4. valori predefiniti.

- **Unione per chiave:** ogni impostazione viene presa dalla fonte più alta che la contiene (le mappe come `header` si uniscono chiave per chiave). Un valore scritto, anche vuoto (`logo: ""`), conta come presente; `logo:` senza valore no.
- I blocchi dei file possono cambiare anche `files`/`exclude`: l'elenco viene ricalcolato una volta.
- **Disallineamento:** se ci sono più fonti e non contengono tutte gli stessi valori dell'unione, il pannello avvisi lo segnala e l'app propone (una volta per insieme di fonti) di **allineare le copie**: l'unione viene scritta in tutte le fonti. Si modificano solo i valori diversi (sostituiti sul posto) e si aggiungono le chiavi mancanti: commenti, loro allineamento, virgolette e ordine delle chiavi esistenti restano com'erano. Fine riga (LF/CRLF) mantenuto.
- Un file aperto da solo usa solo il proprio blocco. Il file di configurazione dato da riga di comando (`--config`) sostituisce tutte le fonti e non viene mai scritto.
- **Percorsi delle immagini** (`header.logo`, `footer.image`) relativi al file che li contiene; internamente diventano relativi alla radice e, allineando, vengono riscritti relativi a ciascun file.

Quando l'utente salva le impostazioni di stampa e la configurazione non esiste ancora, l'app chiede dove metterla, spiegando la differenza con il testo della tabella qui sopra: `bindmd.yaml` nella radice oppure blocco in testa al file principale (in mancanza, al primo file dell'elenco). Un file aperto da solo scrive sempre nel proprio blocco.

**Scrittura (fase 4, `core/src/config/save.ts`):**

- **Cosa si salva:** scelta esclusiva accanto a "Salva impostazioni" (ricordata nelle impostazioni dell'app come `printSaveAll`), "Salva impostazioni" sempre attivo.
- **Tutte le impostazioni** (predefinita): vengono scritte tutte le chiavi, anche quelle al valore predefinito, così il PDF viene uguale su qualsiasi computer, qualunque siano lì le impostazioni di BindMD (lingua, marcatori, predefiniti di una versione futura). I valori che altrimenti verrebbero dall'app sono scritti risolti: `lang` vuoto diventa la lingua dell'app, `lint.markers` vuoto lo stile scelto nelle impostazioni.
- **Solo quelle diverse dall'app:** vengono scritte solo le impostazioni diverse dai valori predefiniti e tutte le altre vengono **tolte** dalle fonti (riga intera, commento compreso; una mappa rimasta vuota se ne va con la sua chiave; `removeValues` in `align.ts`). Lingua e marcatori uguali a quelli dell'app tornano vuoti ("come l'app") e quindi spariscono. I commenti su righe proprie e le chiavi sconosciute scritte a mano restano. Le regole tolte da `lint.rules` nel pannello vengono tolte dal file in entrambi i modi.
- Chiavi di versioni precedenti (`links`, ora impostazione dell'app): lette senza avviso e tolte al salvataggio successivo.
- Con più fonti il valore viene scritto in tutte (come "allinea le copie"), con i percorsi delle immagini riscritti relativi a ciascun file; la fonte esterna (`--config`) non viene mai scritta e il pannello lo dice.
- Stessa tecnica dell'allineamento: valori sostituiti sul posto, chiavi mancanti aggiunte; commenti scritti a mano, virgolette, ordine, BOM e fine riga restano. Un elenco o una mappa non vuoti vengono scritti in forma a blocchi sotto la chiave (una mappa vuota resta `{}`); un valore scritto sulla riga della chiave che diventa un blocco mantiene il commento della riga. Prima la sostituzione di una mappa a blocchi con `{}` mangiava l'a capo e produceva YAML rotto (`rules: {}files:`), che poi non veniva più letto: il pannello mostrava i predefiniti invece delle impostazioni del blocco. Ora, se il risultato non è YAML valido, il salvataggio viene rifiutato invece di scrivere.
- Le chiavi **aggiunte** ricevono un commento nella lingua dell'app (testi in `app/src/shared/configComments.ts`), allineato alla colonna 25; un file nuovo inizia con una riga che spiega cos'è. Un blocco con `-->` nei valori viene rifiutato.
- Dopo il salvataggio il progetto viene ricaricato dal disco: il pannello mostra quanto riletto.

**Spostamento (`moveConfig` in `save.ts`):** "Sposta in README.md" / "Sposta in bindmd.yaml" sotto la fonte nel piede del pannello Stampa. Il testo si sposta così com'è, commenti compresi, tra `bindmd.yaml` e il blocco `<!--bindmd` in testa al file principale (in mancanza, al primo file dell'elenco, con i percorsi delle immagini riscritti per la sua cartella); la riga di spiegazione iniziale diventa quella del nuovo posto. Il vecchio posto viene eliminato (`bindmd.yaml` cancellato, oppure blocco e righe vuote dopo di esso tolti dal `.md`). Se esistono entrambi, i valori uniti vanno nel nuovo posto. Non disponibile per un file aperto da solo, per la configurazione esterna e con modifiche non salvate nel pannello; le modifiche non salvate dei file aperti vengono prima salvate o annullate.

Formato del blocco nel `.md` (la prima riga è un commento YAML, quindi il contenuto si copia così com'è in `bindmd.yaml`). La riga di spiegazione non deve contenere la sequenza `-->`, che chiuderebbe il commento in anticipo (anche su GitHub): se i dati la contengono, il caricatore segnala un errore. Il blocco viene riconosciuto solo se `<!--bindmd` è la prima riga non vuota del file e la chiusura `-->` sta da sola su una riga.

```markdown
<!--bindmd
# Impostazioni di stampa BindMD (formato YAML): non compaiono in anteprima né in stampa. Il blocco termina alla riga di chiusura del commento.
title: Nota tecnica XYZ     # titolo in copertina, nell'intestazione e nel nome del PDF
cover: false                # copertina
toc: false                  # indice
-->
```

### 5.2 Schema

Quando l'interfaccia scrive la configurazione, ogni chiave ha un commento sulla stessa riga che spiega a cosa serve, nella lingua dell'app; i commenti scritti a mano vengono conservati. Tutte le chiavi sono facoltative.

```yaml
# --- Documento ---
title: ""                # titolo; vuoto = primo "# ..." del README (o del file), altrimenti nome della cartella
subtitle: ""             # sottotitolo in copertina; vuoto = non mostrato
author: ""               # autore in copertina; vuoto = dall'ultimo tag Git (se authorFromGit), altrimenti non mostrato
authorFromGit: true      # usa l'autore dell'ultimo tag Git quando author è vuoto
authorFromGitAll: false  # con authorFromGit: tutti gli autori da quel tag indietro, in ordine alfabetico
version: ""              # versione; vuoto = ultimo tag Git (se versionFromGit)
versionFromGit: true     # usa l'ultimo tag Git quando version è vuota
showDate: true           # data di generazione in copertina
lang: ""                 # lingua del documento (it, en): attributo lang, titoli predefiniti di indice e alert; vuoto = lingua dell'app
output: ""               # nome proposto per il PDF; vuoto = "<Titolo>_<Versione>.pdf"; i caratteri non ammessi diventano _
outputDir: ""            # cartella del PDF, relativa alla radice; vuoto = radice del progetto
outputUnderscore: false  # true = spazi del nome del PDF sostituiti da _

# --- Struttura ---
cover: true              # copertina
toc: true                # indice
tocTitle: ""             # titolo dell'indice; vuoto = "Indice" / "Table of Contents" secondo lang
tocDepth: 3              # livelli di titolo nell'indice (1-6)
files: []                # file inclusi, in ordine; accetta * e **; vuoto = regola predefinita (5.3)
exclude: []              # file o cartelle esclusi, pattern stile .gitignore
excludeZone:             # zone escluse dal PDF dentro i file
  start: START_no_print_zone
  stop: STOP_no_print_zone

# --- Pagina ---
page:
  size: A4               # A3, A4, A5, Letter, Legal
  orientation: portrait  # portrait (verticale) o landscape (orizzontale)
  margins: { top: 18mm, bottom: 18mm, left: 16mm, right: 16mm }   # margini del testo (mm, cm, in, pt)

# --- Intestazione ---
header:
  left: "{title}"        # testo a sinistra (dalla pagina 2); vuoto = niente
  right: "{section}"     # testo a destra (dalla pagina 2); vuoto = niente
  logo: ""               # immagine al centro, su tutte le pagine; vuoto = bindmd/header.svg/.png/.jpg se esiste

# --- Piè di pagina ---
footer:
  pageNumber: center     # posizione del numero di pagina: left, center, right, off
  pageFormat: "{page} / {pages}"   # formato del numero di pagina
  left: ""               # testo a sinistra
  center: ""             # testo al centro
  right: ""              # testo a destra
  image: ""              # immagine; vuoto = bindmd/footer.svg/.png/.jpg se esiste
  imagePosition: left    # posizione dell'immagine: left, center, right

# --- Codice ---
code:
  colors: true           # false = codice senza colori, tutto in #1f2328

# --- Avvisi ---
lint:
  rules: {}              # regole markdownlint attive o spente, stesso formato di .markdownlint.json (es. MD013: false)
  markers: ""            # marcatori scritti da Spegni: markdownlint, bindmd (START/STOP_no_lint), custom (start/stop); vuoto = impostazioni dell'app
  start: START_no_lint   # marcatore che spegne regole da qui in poi
  stop: STOP_no_lint     # marcatore che le riaccende
```

Segnaposto nei testi di intestazione e piè di pagina: `{title}`, `{subtitle}`, `{author}`, `{version}`, `{date}`, `{section}`, `{page}`, `{pages}`.

**Nome del PDF** (`safeFileName` in `core/src/project/project.ts`, stessa regola nel pannello): i caratteri non ammessi da Windows o da altri file system (`\ / : * ? " < > |` e i caratteri di controllo, con gli spazi attorno) diventano `_`; più spazi di fila diventano uno (o `_` con `outputUnderscore`); niente punti o spazi all'inizio e alla fine; ai nomi riservati di Windows (`CON`, `NUL`, `COM1`, …) viene messo `_` davanti. Vale anche per un nome scritto in `output`, di cui si tiene solo il nome del file (`.pdf` aggiunto se manca). Esempio: titolo "Guida: parte 1/2", versione 1.0 → `Guida_parte 1_2_1.0.pdf` (con `outputUnderscore`: `Guida_parte_1_2_1.0.pdf`).

**Lingua del documento:** con `lang` vuoto vale la lingua dell'app (impostazioni; se "di sistema", quella del sistema); la riga di comando usa la stessa regola. Cambiando la lingua dell'app il progetto viene riletto.

**Sovrapposizioni nel piè di pagina = errore che blocca la stampa** (numero di pagina e immagine nella stessa posizione, oppure un testo in una posizione occupata da uno dei due). Il pannello Stampa le impedisce; se arrivano dalla configurazione scritta a mano, l'app le mostra come errori nel pannello avvisi e nel pannello Stampa, disattiva "Anteprima di stampa" e "Genera PDF…" e rifiuta l'esportazione con un messaggio che le elenca; `bindmd --export` termina con codice 1 e lo stesso elenco. Il controllo avviene prima della finestra "Salva con nome".

Regole di validazione (diventano avvisi):

- sovrapposizioni nel piè di pagina (errori, vedi sopra);
- logo o immagine non trovati;
- blocco `<!--bindmd` ignorato perché non è in testa al file;
- fonti di configurazione disallineate (vedi 5.1);
- `excludeZone.start` uguale a `stop` o contenuto in esso (stessa regola di oggi);
- chiavi sconosciute o valori non validi.

### 5.3 Elenco predefinito dei file

Senza `files`:

1. il file principale della radice per primo (`README.md`, `LEGGIMI.md`, `index.md`, `indice.md`, in questo ordine), poi gli altri `.md` della radice;
2. poi le sottocartelle, ricorsivamente, con la stessa regola: in ogni cartella i file principali per primi, poi i file, poi le sottocartelle;
3. ordinamento naturale (`2` prima di `10`), senza distinzione di maiuscole;
4. escluse le cartelle nascoste (`.git`, ...), `node_modules` e i pattern di `exclude`.

Per un ordine diverso (per esempio `chapters/` prima di `appendices/` nel progetto di prova) si trascinano i file nel pannello Stampa, che scrive `files`.

### 5.4 Carta intestata e geometria

- Cartella fissa riconosciuta in automatico: `bindmd/` nella radice, con `header.svg/.png/.jpg` (logo) e `footer.svg/.png/.jpg` (immagine del piè di pagina). In alternativa `header.logo` e `footer.image`, anche con percorsi assoluti o di rete.
- **Intestazione:** la fascia va dal bordo superiore alla linea di separazione. Senza logo la linea è a 12,5 mm dal bordo, come oggi. Con il logo la linea scende quanto serve, **al massimo al 10% dell'altezza del foglio** (29,7 mm in A4 verticale); il logo viene ridotto in proporzione se non ci sta. Senza logo i testi stanno 2 mm sopra la linea; con il logo stanno **in alto**, con le maiuscole allineate al bordo superiore del logo.
- **Piè di pagina:** stessa regola dal basso; l'immagine occupa una delle tre posizioni, alta al massimo il 10% del foglio.
- Il margine effettivo del testo è il maggiore tra quello in configurazione e la fascia più uno spazio fisso, così il testo non finisce mai sotto intestazione o piè di pagina.

### 5.5 Marcatori markdownlint

`<!--START_no_lint MD033 MD012-->` ... `<!--STOP_no_lint MD033 MD012-->` spengono e riaccendono le regole indicate (tutte, se non se ne indica nessuna). Prima di passare il testo a markdownlint vengono tradotti in `markdownlint-disable` / `markdownlint-enable` senza cambiare i numeri di riga. STOP riaccende solo le regole accese nella configurazione: un `markdownlint-enable` semplice riaccenderebbe anche quelle spente di serie (era il caso di MD013); lo stesso filtro vale per i commenti nativi `<!-- markdownlint-enable -->`.

<!-- markdownlint-disable MD013 -->
**Forme riconosciute, sempre tutte:** commenti di markdownlint (`<!-- markdownlint-disable … -->` / `<!-- markdownlint-enable … -->`), `START_no_lint` / `STOP_no_lint` e, se impostati, i marcatori del progetto (`lint.start` / `lint.stop`). Valgono per gli avvisi, la formattazione automatica, "Spegni" (che estende una coppia già presente nella sua forma) e la barra di formattazione (che riconosce i blocchi HTML già tra marcatori MD033).

**Forma scritta** (scelta esclusiva, `knownMarkers` / `writeMarkers` in `core/src/lint/markers.ts`): nelle impostazioni dell'app, pagina Regole, "Commenti di markdownlint" (predefinita) o "Marcatori BindMD" (`lintMarkerStyle`); nel progetto (`lint.markers`, pannello Stampa scheda Avvisi) anche "Come nelle impostazioni dell'app" (vuoto, predefinito) e "Marcatori del progetto" (quelli di `lint.start` / `lint.stop`, i cui campi sono attivi solo con questa scelta). La forma è quella che scrivono "Spegni" e la barra di formattazione attorno ai blocchi HTML (`<details>`, immagini con misure): con i commenti di markdownlint la spaziatura è quella nativa (`<!-- markdownlint-disable MD033 -->`). I commenti nativi sono la scelta predefinita perché li legge anche markdownlint in VS Code, finché non c'è l'estensione di BindMD. I marcatori scritti dentro il codice (`` `…` `` o blocchi) sono testo, non marcatori. Restano validi i commenti nativi (`<!-- markdownlint-disable ... -->`) e il file `.markdownlint.json` / `.markdownlint.yaml` del progetto; `lint.rules` della configurazione BindMD prevale su quel file. I marcatori sono commenti HTML e quindi non compaiono nel PDF. La formattazione automatica (Alt+Shift+F) rispetta gli stessi marcatori; non tocca mai le regole che cambierebbero il contenuto voluto (MD026, MD038, MD044, MD051, MD053): per quelle resta il pulsante Correggi del singolo avviso.

Link controllati (impostazione dell'app "Avvisi su link e immagini", accesa di default; prima era `links.check` nella configurazione, spostata perché non cambia il PDF ma solo gli avvisi mostrati mentre si scrive, come l'interruttore di markdownlint): file inesistente, ancora `#…` senza titolo corrispondente (identificatori come Pandoc e GitHub), immagine inesistente, link a un file del progetto che non va nel PDF (informazione). Esclusi indirizzi web e di posta, codice e commenti.

Righe vuote delle sezioni `<details>` (`lint/details.ts`, sempre attivo, anche senza markdownlint, perché cambia ciò che il PDF mostra): Pandoc (gfm) legge un blocco HTML fino alla prima riga vuota, quindi il testo subito sotto `<details>` / `<summary>…</summary>` e quello subito sotto `</details>` resterebbero testo grezzo (asterischi stampati, elenchi non riconosciuti). Ciascun caso è un avviso con Correggi, che aggiunge la riga vuota; `<details>` senza `</details>` è un avviso senza correzione. Una riga vuota prima di `</details>` non serve (il tag chiude il paragrafo), quindi non è segnalata. Il pulsante Correggi vale per tutti gli avvisi con una correzione, non solo per markdownlint: il suo suggerimento dice "come suggerisce l'avviso".

## 6. Interfaccia

### 6.1 Finestra principale

All'apertura la finestra è larga quanto serve per albero (280 px), editor e anteprima affiancati con l'anteprima al 100% (pagina predefinita A4 con i margini di serie: larghezza del testo + margini dell'anteprima + barra di scorrimento, per entrambe le colonne), alta il 90% dello schermo (almeno 900 px), centrata; se lo schermo è più stretto si apre ingrandita e l'anteprima si adatta da sola (fino al 50%).

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ [Apri file] [Apri cartella] [Salva]   [Stampa…] [Anteprima di stampa]  ⚙ │
├──────────────┬───────────────────────────────┬──────────────────────────┤
│ [Apri cartella│ README.md × │ 01-intro.md × │                          │
│  come progetto]├───────────────────────────────┤   Anteprima live del     │
│ ▾ chapters    │                               │   file attivo            │
│   01-intro.md │   Editor CodeMirror           │   (Pandoc + stesso CSS)  │
│   02-...md    │                               │                          │
│ ▾ assets      │                               │                          │
│   logo.png    │                               │                          │
├──────────────┴───────────────────────────────┴──────────────────────────┤
│ ⚠ Avvisi (3)  02-repo.md:14 MD038 Spazi dentro il codice  [Correggi][Spegni] │
└─────────────────────────────────────────────────────────────────────────┘
```

<!-- markdownlint-disable MD038-->

- **Barra degli strumenti (fatto, fase 2):** Apri file (Ctrl+O), Apri cartella (Ctrl+Shift+O), **Salva** (il solo file della scheda attiva, come Ctrl+S; attivo quando quel file ha modifiche), Annulla, Rifai; a destra **Stampa…** (Ctrl+P, pulsante principale: unica strada per il PDF; i pulsanti principali, verdi, e quelli di conferma distruttiva, rossi, al passaggio del mouse rendono il loro colore più brillante e saturo (`filter: saturate(1.5) brightness(1.12)`): prima prendevano lo sfondo grigio dei pulsanti normali, e nel tema chiaro il testo bianco non si leggeva; schiarito sembrava sbiadito) e Impostazioni (Ctrl+,). Niente più "Ricarica" (albero e configurazione si aggiornano da soli quando i file cambiano su disco, e con le impostazioni) né "Chiudi" nella barra: la X di chiusura sta nel riepilogo di ogni progetto (Ctrl+Q chiude il progetto del file attivo). Niente barra dei menu.
- **Più progetti e file aperti insieme:** "Apri file", "Apri cartella", i recenti, la riga di comando e il trascinamento aggiungono il progetto (o il file singolo) sotto quelli già aperti, senza chiudere nulla; riaprire lo stesso lo rilegge soltanto. Nel processo principale ogni area di lavoro ha un numero (`id`) e il suo osservatore dei file; i file sono chiamati con chiavi `"<id>/<percorso dalla radice>"` (protocollo `bmd://workspace/<id>/…`). Nella barra laterale ogni area ha la sua sezione: il riepilogo (tipo, titolo, versione, file nel PDF, configurazione), che resta in cima mentre il suo albero scorre, e sotto il suo albero; la sezione dopo comincia sotto l'albero di quella sopra, la barra laterale scorre tutta insieme. Il riepilogo dell'area del file attivo ha una barretta blu a sinistra (con più aree aperte), e la stessa barretta segna nell'albero il file della scheda attiva. Col mouse su una sezione compaiono nel riepilogo, sulla riga del tipo: nuovo file e nuova cartella in radice (solo progetti) e la X "Chiudi progetto" / "Chiudi file". Le schede di tutte le aree stanno nella stessa barra; due schede con lo stesso nome mostrano accanto, in grigio, il progetto (se di aree diverse) o la cartella. Il pannello avvisi mostra gli avvisi dell'area del file attivo, con il suo titolo dopo il conteggio quando le aree sono più di una. La stampa resta per un progetto alla volta: Stampa… (e Ctrl+P) apre il pannello del progetto del file attivo; senza file aperti e con più aree, una domanda fa scegliere quale progetto stampare (i progetti uno sotto l'altro, nome e percorso, senza icona di avviso: prima erano pulsanti affiancati che uscivano dalla finestra con nomi lunghi); il doppio clic su un riepilogo apre quello di quel progetto.
- **Modifiche non salvate (chiusura della finestra, di un progetto, PDF):** una finestra nello stile di "Correggi tutto" elenca i file modificati raggruppati per progetto (ognuno nel suo riquadro) e cartella, ciascuno con la sua casella (progetto e cartella hanno una casella che li sceglie tutti), tutti scelti all'inizio. "Salva selezionati" salva quelli scelti (gli altri perdono le modifiche), "Non salvare" nessuno, "Annulla" (o Esc, X, clic fuori) lascia tutto com'è. Alla chiusura della finestra compaiono i file di tutti i progetti; chiudendo un progetto, generando il PDF, l'anteprima di stampa o salvando le impostazioni in un blocco `.md`, solo quelli di quel progetto. Senza nulla di aperto: schermata iniziale con i recenti. Un file Markdown aperto (dai recenti, da "Apri file", dalla riga di comando) si apre sempre nell'editor, anche quando apre la sua cartella come progetto; aprendo una cartella si apre il primo file del PDF. File e cartelle si possono trascinare sulla finestra.
- **Genera PDF… (fatto; dal pannello Stampa):** rilegge il progetto, controlla le sovrapposizioni del piè di pagina, finestra "Salva con nome" nella cartella del PDF (creata se manca, tolta di nuovo se si annulla e resta vuota), finestra di avanzamento con le cinque fasi (conversione, impaginazione, numeri dell'indice, stampa finale, intestazione e piè di pagina), poi messaggio con "Apri" e "Mostra nella cartella". Se il PDF è aperto in un altro programma l'errore lo dice.
- **Albero:** linee verticali dei livelli come in VS Code; le cartelle hanno la freccia, i file l'icona al posto della freccia, così i file della radice stanno sulla linea verticale; solo `.md`, `.txt`, immagini utilizzabili nei documenti (`.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.webp`) e file YAML (`.yaml`, `.yml`: `bindmd.yaml`, `.markdownlint.yaml`) di tutte le sottocartelle si aprono. Gli altri file (non supportati) compaiono in grigio e non si aprono né si modificano: il clic non fa nulla, le frecce li saltano, niente F2 e niente pulsante rinomina; il menu del tasto destro offre solo "Mostra nella cartella". L'impostazione "Mostra nell'albero i file non supportati (in grigio)" (`treeShowOtherFiles`, accesa di default) li nasconde. Le cartelle che non contengono nessun file apribile (anche nelle sottocartelle), comprese quelle vuote, compaiono in grigio, senza freccia e non si espandono, così ci si possono creare dentro dei file; l'impostazione dell'app "Apri nell'albero anche le cartelle senza file supportati (.md, .txt, .yaml, .png, .svg, …)" (`treeOpenOtherFolders`, spenta di default) le rende espandibili, sempre in grigio. Prima queste cartelle e questi file non comparivano. Cartelle e file nascosti e `node_modules` restano fuori. I `.txt` sono trattati come Markdown (editor, anteprima, barra di formattazione, controllo dei link) ma senza markdownlint, perché un testo semplice non segue le sue regole di stile; non entrano nell'elenco predefinito dei file del PDF ma possono essere indicati per nome in `files`; nell'albero compaiono normali (prima erano in corsivo grigio come i `.md` esclusi, e sembravano non supportati), e un `.txt` aperto da solo diventa il PDF. "Apri file" accetta `.md` e `.txt`. I file YAML si aprono nell'editor con i loro colori, a tutta larghezza, senza anteprima, barra di formattazione e avvisi Markdown; cartelle prima dei file, ordine naturale; i `.md` non inclusi nel PDF sono in corsivo grigio. Clic su un file = apertura in una scheda lasciando la tastiera nell'albero (selezione visibile, frecce e F2 continuano a funzionare; prima l'editor prendeva il focus e F2 non arrivava all'albero); Invio o doppio clic = apertura con la tastiera nell'editor. Frecce per muoversi, **F2 rinomina** il file o la cartella selezionati. Finché l'albero ha la tastiera, i pulsanti della riga (rinomina; per le cartelle anche nuovo file e nuova cartella) si vedono anche sulla riga selezionata, non solo al passaggio del mouse. Il **tasto Menu** della tastiera (o Shift+F10) apre il menu contestuale della riga selezionata, sotto l'inizio del suo nome (l'evento arriva all'albero, che ha la tastiera, e non a una riga: l'albero lo riconosce dal tasto premuto subito prima e passa al menu nativo la posizione). Chiudendo una finestra di dialogo (rinomina, conferma, impostazioni, immagine, pannello Stampa…), con OK o con Esc, la tastiera torna dov'era (`useRestoreFocus`): prima restava sulla pagina, e dopo un primo F2 frecce e F2 non funzionavano più fino a un clic. Passando col mouse su una cartella compaiono a destra tre pulsanti: **nuovo file**, **nuova cartella**, **rinomina**; su un file il solo **rinomina**. Per la radice i pulsanti nuovo file e nuova cartella stanno sulla riga "Progetto" del riepilogo, prima della X di chiusura (compaiono col mouse sulla sezione del progetto; suggerimenti "Nuovo file in radice", "Nuova cartella in radice"). Doppio clic sul riepilogo del progetto (titolo, versione, file nel PDF) = apre il pannello Stampa sulla pagina Documento, dove si impostano titolo, versione e autore. Menu del tasto destro (menu di sistema, fatto nella fase 3): nuovo file, nuova cartella, rinomina, elimina (nel cestino, con conferma), mostra nella cartella; dopo una linea **Espandi tutto** e **Comprimi tutto**, che agiscono solo sull'albero del progetto su cui si è fatto clic. Un nuovo file può essere solo `.md`, `.txt` o `.yaml`/`.yml` (`.md` aggiunto se il nome non ha estensione; con un'altra estensione un messaggio lo dice). Nomi non validi per Windows o già esistenti vengono rifiutati con un messaggio; nessuna operazione può uscire dalla cartella aperta. Le immagini si aprono in una scheda di sola visualizzazione, tranne gli **SVG**: testo nell'editor (colori XML, senza barra di formattazione: al suo posto una barra con "SVG") e disegno nell'anteprima, aggiornato mentre si scrive (300 ms), su una scacchiera che mostra le parti trasparenti. Con un file singolo l'albero contiene solo quel file, con il pulsante rinomina al passaggio del mouse (e F2), e in alto il pulsante "Apri la cartella come progetto"; il tasto destro sul file offre solo Rinomina e Mostra nella cartella. Rinominandolo, il file singolo si chiude e si riapre con il nuovo nome (le modifiche non salvate passano prima dalla finestra delle modifiche).
- **Colonna dei file:** si stringe trascinando la sua barra di separazione fino alla larghezza naturale del pulsante "Apri la cartella come progetto" più i margini dell'intestazione (e la barra di scorrimento, se c'è), al massimo 600 px. La misura viene da una copia invisibile del pulsante, quindi vale anche con soli progetti aperti e segue la lingua. Prima il minimo era fisso a 180 px e il testo del pulsante usciva dal bordo. Nell'intestazione di un progetto le righe di versione e impostazioni stanno su una riga e, se troppo lunghe (più fonti di impostazioni, nomi di file lunghi), finiscono con "…": il testo intero compare passandoci sopra con il mouse, come per il titolo.
- **Barra delle schede:** nessuna barra di scorrimento (prima ne compariva una verticale inutile). Quando le schede non stanno nella larghezza compaiono a destra i pulsanti freccia sinistra / destra, che attivano la scheda precedente / successiva una alla volta (disattivati sulla prima e sull'ultima; suggerimento con Ctrl+Shift+Tab / Ctrl+Tab; nei testi dell'interfaccia e qui le scorciatoie usano sempre Shift, non Maiusc), e sopra le schede una sottile barra di posizione, solo indicativa (non si clicca né si trascina). La rotella del mouse sopra le schede le fa scorrere (giù = verso destra, su = verso sinistra). Quando una scheda diventa attiva (frecce, Ctrl+Tab, clic nell'albero) e non si vede, la barra scorre fino a mostrarla. Trascinando una scheda: la scheda resta al suo posto in grigio, una sua copia segue il mouse appena sotto la barra, con il bordo sinistro sul mouse e una linea blu verticale tra due schede mostra dove andrà; al rilascio l'ordine cambia (Ctrl+Tab segue il nuovo ordine; la barra scorre da sola portando la scheda a un'estremità). Tasto destro su una scheda: Chiudi, Chiudi le altre, **Chiudi tutto** (menu di sistema; una sola domanda per tutte le schede con modifiche non salvate), poi separata **Apri come file singolo** (per i `.md` e `.txt` di un progetto): la scheda si chiude (con la solita domanda se ha modifiche) e il file si apre come file singolo, in una sua sezione della barra laterale.
- **Schede** come in VS Code: pallino di modifica non salvata (anche nel titolo della finestra), conferma alla chiusura (Salva / Non salvare / Annulla). Le domande di conferma (modifiche non salvate, eliminazione) sono finestre dell'app che seguono il tema: la finestra di messaggio di Windows resta sempre chiara, mentre quelle di apertura file e cartella seguono già il tema di Windows; Ctrl+S salva, Ctrl+W chiude, Ctrl+Tab / Ctrl+Shift+Tab passano alla scheda successiva / precedente fermandosi all'ultima / alla prima, clic centrale chiude. "Salva" nella barra degli strumenti salva solo il file della scheda attiva (prima era "Salva tutto"). Aprire un altro progetto non chiede più nulla (si aggiunge agli altri); prima di chiudere un progetto, uscire o generare il PDF (che usa i file su disco) compare la finestra delle modifiche non salvate descritta sopra.
- **Annulla / Rifai** nella barra in alto, accanto a "Salva" (come Ctrl+Z / Ctrl+Y, anche Ctrl+Shift+Z): agiscono sul file aperto, ognuno con la sua cronologia; sono disattivati quando non c'è nulla da annullare o rifare.
- **Salvataggio:** fine riga (LF o CRLF) e BOM del file vengono conservati; l'editor lavora sempre con LF. Salvataggio automatico (se attivo) un secondo dopo l'ultima modifica.
- **File modificati da fuori** (osservazione ricorsiva della cartella, esclusi cartelle nascoste e `node_modules`): albero e configurazione si aggiornano da soli; un file aperto senza modifiche viene ricaricato, con modifiche l'app chiede ("Carica dal disco" / "Mantieni le mie modifiche", con la spiegazione al passaggio del mouse; un solo messaggio per file, l'ultimo sostituisce i precedenti); un file eliminato da fuori resta aperto e segnato come modificato, così si può salvare di nuovo.
- **Editor e anteprima comprimibili:** la barra di separazione si trascina fino alla larghezza minima di ogni lato: per l'editor quella della prima riga di pulsanti, fino a "Sezione comprimibile" compreso (misurata dalla barra stessa); per l'anteprima il 20% della larghezza. Continuando a trascinare oltre il minimo, quando il lato scenderebbe alla metà della sua larghezza minima si chiude in una barra sottile verticale con freccia e nome ("Modifica" / "Anteprima"): un clic sulla barra lo riapre con la divisione che c'era all'inizio del trascinamento. Due frecce senza bordo, le stesse delle barre di un lato nascosto: quella che nasconde l'editor è il primo elemento a sinistra della sua barra, attaccata al bordo sinistro (0 px) e a 2 px dal Grassetto (o da "SVG"); quella che nasconde l'anteprima sta in alto all'estrema destra dell'anteprima, a destra dello zoom, appoggiata alla barra di scorrimento della pagina (che l'anteprima ha sempre) o al bordo destro quando non c'è (SVG). Quando la barra di formattazione va su due righe, la seconda parte sotto il Grassetto, non sotto la freccia. Spariscono finché un lato è nascosto: lo riapre la sua barra. Le scelte provate prima (a metà altezza uno sopra l'altro, poi accanto a "Formatta", poi due pulsanti bordati a cavallo della barra di separazione) non piacevano. Con la finestra stretta l'editor non scende sotto la sua larghezza minima. Le colonne della griglia usano frazioni su 100 (`25.9fr` / `74.1fr`), non su 1: quando l'editor si ferma alla larghezza minima la griglia ricalcola le frazioni rimaste, e se la loro somma è minore di 1 ne usa solo quella parte, quindi l'anteprima non arrivava più al bordo destro e restava una striscia vuota. La larghezza minima si misura ogni volta che la barra cambia dimensione ed è visibile: prima si misurava una sola volta, quando la barra compariva, e se in quel momento l'editor era nascosto (per esempio passando da un SVG a un Markdown con l'editor ridotto) valeva quasi zero e l'editor si poteva stringere fino a spezzare la barra. Doppio clic sulla barra di separazione = editor e anteprima esattamente a metà (riapre anche un lato nascosto). Lato nascosto **condiviso** tra tutti i file con anteprima (anteprima nascosta su un `.md` resta nascosta anche su un `.svg`), tranne i `.txt`: ogni volta che un `.txt` diventa la scheda attiva l'anteprima parte nascosta, quello che si fa lì vale solo finché resta attivo, e tornando su un altro file si ritrova lo stato degli altri file. Il **punto di lettura è unico** per i due lati e sopravvive a ogni compressione ed espansione: è la riga che l'editor ha in cima. Nascondere o riaprire un lato non lo sposta: l'editor ritrova quella riga (cambiando larghezza le righe vanno a capo altrove, e un editor nascosto perde la sua posizione di scorrimento) e l'anteprima si riallinea all'editor, anche quando cambia zoom perché più larga; gli eventi di scorrimento del cambio stesso vengono ignorati. Con l'editor nascosto è l'anteprima a muovere il punto di lettura: scorrendola si aggiorna la riga dove l'editor si riaprirà (calcolata con le ancore e l'ultima altezza visibile dell'editor), e un editor nascosto, che è a 0, non riporta mai l'anteprima all'inizio. Prima il lato riaperto tornava all'inizio e, con lo scorrimento sincronizzato, ci portava anche l'altro. Le barre di separazione (anche quella dell'albero) restano una linea sottile, ma il mouse le prende per tutta la colonna di 4 px e 3 px oltre per lato.
- **Barra di formattazione** sopra l'editor (i pulsanti non prendono il focus, quindi la selezione resta). Tutti i pulsanti hanno la stessa larghezza, quella dei pulsanti con menu a tendina (34 px: icona, freccina e margini); non si restringono. I pulsanti non escono mai dalla barra: quando la barra non sta più su una riga, il gruppo del rientro e "Formatta" vanno insieme su una seconda riga (rientro a sinistra, sotto il Grassetto; "Formatta" a destra); ancora più stretta, anche il gruppo degli elenchi va sulla seconda riga, prima del rientro. La prima riga (da Grassetto a "Sezione comprimibile") non va mai a capo e fissa la larghezza minima dell'editor. La scelta della disposizione confronta la larghezza della barra con quella naturale dei tre gruppi, misurata sempre come su una riga, così riallargando l'editor si torna a una riga. Le barrette verticali tra i gruppi restano sempre (quella davanti al gruppo che apre la seconda riga sparisce). Ordine:
  - grassetto `**…**` (Ctrl+B), corsivo `_…_` (Ctrl+I), barrato `~~…~~` (icona "S" barrata), codice `` `…` ``: avvolgono la selezione, la tolgono se c'è già; senza selezione inseriscono la coppia con il cursore in mezzo;
  - blocco di codice con menu della lingua (nomi riconosciuti dall'evidenziatore di Pandoc; "Testo semplice" = ```` ```text ````); il testo resta selezionato dentro il blocco; se la selezione contiene già ```` ``` ```` usa `~~~`; con il cursore dentro un blocco esistente ne cambia la lingua invece di crearne un altro;
  - **maiuscole / minuscole** (menu "Aa", accanto al blocco di codice): tutto minuscolo, TUTTO MAIUSCOLO, Prima iniziale maiuscola (prima lettera del testo, di ogni riga dopo i segni Markdown e dopo . ! ?), Iniziali Maiuscole (ogni parola; dopo l'apostrofo no: "L'anno"); sulla selezione, o sulla parola del cursore se non c'è selezione; il testo resta selezionato;
  - un solo menu per citazione e avvisi: "Citazione" `>` (attiva/disattiva), poi `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`, ciascuno scritto nel colore che ha in anteprima; dentro un avviso esistente (su qualunque sua riga) ne cambia il tipo; nello stesso gruppo **tabella** (menu), **immagine** e **sezione comprimibile** (prima tabella e immagine stavano dopo gli elenchi, la sezione comprimibile in fondo agli elenchi);
  - elenco puntato `- `, numerato `1. 2. …` e attività (menu a tendina: "Puntato" `- [ ] `, "Numerato" `1. [ ] `): **riadattano** il blocco al tipo scelto. Il blocco sono le righe selezionate oppure, con il solo cursore su una voce, tutto l'elenco in cui si trova (anche attraverso le righe vuote di un elenco largo, fermandosi dove al suo livello inizia un elenco con un altro segno, `-` `*` `+` o `1.` `1)`, che per Markdown è un altro elenco). Le voci di ogni tipo e di ogni livello cambiano segno; la casella mantiene il suo stato tra i due tipi di attività; la numerazione riparte da 1 a ogni livello; sotto-voci e righe di continuazione seguono il testo della loro voce (il segno cambia larghezza, `- ` / `1. ` / `- [ ] `, e devono restarci dentro per restare annidate); le righe semplici diventano voci. Se il blocco è già tutto di quel tipo, i segni se ne vanno e le righe restano dove sono (`toggleList` in `formatting.ts`);
  - **tabella** (menu a tendina): "Nuova tabella", poi l'allineamento della colonna del cursore, scritto nella riga dei separatori: "Colonna senza allineamento" `---`, "allineata a sinistra" `:---`, "centrata" `:---:`, "allineata a destra" `---:` (`alignColumn` in `tables.ts`; mantiene i trattini già presenti, se di più; le voci di allineamento sono disattivate fuori da una tabella). "Nuova tabella" inserisce due colonne, la riga dei titoli e una riga (`| | |` / `| :--- | :--- |` / `| | |`), con il cursore nel primo titolo. Le celle vuote mostrano in grigio un segnaposto ("Titolo 1", "Titolo 2" nei titoli, "Testo" nelle righe) che non fa parte del testo: compare solo finché la cella è vuota e il primo carattere digitato lo sostituisce, scritto come `| A |` (uno spazio per lato, come vuole markdownlint). Spazio dopo l'ultima `|` della riga dei titoli = nuova colonna in tutte le righe; Invio in una riga = nuova riga vuota sotto (sotto la riga dei separatori se si è nei titoli); Invio su una riga vuota che non sia la prima = esce dalla tabella, come in un elenco. Nelle tabelle (che non si rientrano) Tab va alla cella successiva e Shift+Tab alla precedente, scorrendo le righe e saltando quella dei separatori; il testo della cella raggiunta viene selezionato, così si scrive sopra. Tab nell'ultima cella aggiunge una riga; Shift+Tab nel primo titolo resta lì;
  - **sezione comprimibile** `<details>`: mette le righe selezionate (o una riga "Contenuto") in `<details>` / `<summary>Dettagli</summary>`, con righe vuote attorno al contenuto (così Pandoc lo legge come Markdown) e attorno al blocco (un blocco HTML continua fino alla prima riga vuota); il titolo resta selezionato per scriverci sopra. Il blocco è scritto tra i marcatori che spengono MD033 nella forma scelta (5.5; di serie `<!-- markdownlint-disable MD033 -->` e `<!-- markdownlint-enable MD033 -->`), con la chiusura dopo `</details>`, così markdownlint non segnala l'HTML (MD033) se la regola è accesa. In anteprima la sezione si apre e chiude; nel PDF tutte le sezioni sono stampate aperte (`openDetails` in `page.js`, chiamata dall'esportazione prima di stampare), altrimenti il contenuto non comparirebbe;
  - **immagine** (finestra guidata; con il cursore su un'immagine la modifica, con i valori già compilati): file (Sfoglia… parte dalla cartella del documento e scrive il percorso relativo al documento; si può anche scrivere un indirizzo web), testo alternativo (alt: descrive l'immagine e compare se manca), didascalia (testo piccolo sotto l'immagine, `<sub>`), posizione sinistra / centro / destra, larghezza in px o % della larghezza del testo e altezza in px (vuote = dimensione originale, ridotta se più larga della pagina; con una sola misura le proporzioni restano); mostra le dimensioni originali dell'immagine scelta (non per SVG) e il testo che scriverà. Senza misure, senza didascalia e a sinistra scrive Markdown semplice `![alt](file)`, che può stare dentro una riga (un percorso con spazi o parentesi va tra `<…>`, la forma CommonMark: `![alt](<mia immagine.png>)`; prima gli spazi diventavano `%20`, che si legge ancora); altrimenti l'HTML che legge anche GitHub, `<p align="center">` / `<img src alt width height><br>` (in `src` gli spazi restano come sono, tra virgolette) / `<sub>didascalia</sub>` / `</p>`, su righe proprie con una riga vuota prima e dopo, tra i marcatori che spengono MD033 (come per `<details>`). Modificando un blocco già tra marcatori MD033 (anche i commenti `markdownlint-disable/enable MD033`) i marcatori restano; tornando a Markdown semplice se ne vanno con l'HTML, se riguardavano solo MD033. `export.lua` lo trasforma nell'immagine con le sue misure e la didascalia sotto (`.img-caption`, testo piccolo e grigio; l'HTML della didascalia, per esempio `<b>`, è letto come tale), in anteprima e nel PDF; prima la didascalia `<sub>` veniva persa. Le misure (numeri = px) sono scritte come stile, perché come attributi `height: auto` del foglio di stile vincerebbe; il tutto sta in un blocco `.img-block.align-…`; senza `align` l'immagine va a sinistra come su GitHub (prima un `<img>` HTML era sempre centrato, classe `cover`). Un'immagine fuori dalla cartella del progetto non si vede in anteprima (il protocollo `bmd://workspace` serve solo il progetto): la finestra lo dice e propone di copiarla accanto al documento (mai sopra un file esistente: `nome-1.png`, …);
  - riduci / aumenta rientro (come Shift+Tab e Tab): sulla riga del cursore o su tutte le righe selezionate;
  - dopo i comandi sulle righe il cursore mantiene la distanza dalla fine della riga: all'inizio della riga finisce dopo i caratteri aggiunti;
  - lo sfondo dei blocchi di codice nell'editor è semitrasparente, così la selezione resta visibile anche lì;
  - **Formatta** (Alt+Shift+F).
- **Selezione avvolta digitando:** con del testo selezionato, `*` `_` `` ` `` `[` `(` vengono messi prima e dopo (`]` e `)` per le parentesi) invece di sostituirlo; la selezione resta, così `*` due volte dà il grassetto. Lo stesso per `{` `"` `'` `~` `<` (chiusi da `}` `"` `'` `~` `>`). Senza selezione, `(` `[` `{` `"` `'` `` ` `` `~` `<` scrivono anche il segno di chiusura dopo il cursore (Backspace subito dopo li toglie entrambi; digitando il segno di chiusura si passa oltre quello già scritto). Le virgolette, l'apostrofo, il backtick e la tilde lo fanno solo dove possono aprire: dopo uno spazio, a inizio riga o dopo la punteggiatura, mai subito dopo una lettera o una cifra, così l'apostrofo di "l'anno" o "po'" resta solo (`MD_BRACKETS` in `formatting.ts`). Prima l'apostrofo non si chiudeva mai e il backtick solo sulla selezione. Subito dopo lo stesso segno (`~~`, ` `` `) il carattere si scrive da solo, salvo che il segno di chiusura sia lì dopo (allora ci si passa sopra): `~` `~` dà `~~`, e chiudendo `~~testo~~` o ` ``testo`` ` non resta un segno in più (`quoteAfterQuote` in `formatting.ts`; la chiusura automatica di CodeMirror lì creava un'altra coppia, perché il segno prima non è una lettera). Tre backtick o tre tilde di seguito danno ancora ```` ``` ```` o `~~~` per un blocco di codice.
- **Formattazione automatica** (Alt+Shift+F o "Formatta"): riscrive tutti i marcatori che spengono gli avvisi nella forma scelta (5.5, `convertMarkers`; regole elencate conservate, quelli dentro il codice no); poi markdownlint (`packages/core/src/lint/format.ts`) applica le correzioni meccaniche: righe vuote attorno a titoli, elenchi, blocchi di codice e tabelle, spazi in fondo e doppie righe vuote, riga vuota finale, spazi dopo `#` e dopo i segni degli elenchi, spazi dentro enfasi, codice e link, tabelle nello stile `| a | b |` / `| --- | --- |`, elenchi con `-`, corsivo `_`, grassetto `**`. Non applica le regole che cambierebbero parole o link (MD026 punteggiatura nei titoli, MD044, MD051, MD053), non tocca le tabulazioni nei blocchi di codice né le zone `START_no_lint`/`STOP_no_lint`. Le regole `lint.rules` della configurazione hanno la precedenza. Nell'editor cambiano solo le righe diverse (confronto per righe), quindi annulla (Ctrl+Z) e cursore restano al loro posto. Nota: una tabella attaccata a un elenco senza riga vuota per il Markdown è testo dell'ultima voce, quindi non viene trattata come tabella.
- **Caselle delle attività cliccabili in anteprima:** il clic cambia `- [ ]` in `- [x]` (e viceversa) nel testo, che poi si aggiorna in anteprima. La casella si trova contando le attività nel testo per righe (esclusi i blocchi di codice e le zone escluse dal PDF, che l'anteprima non mostra).
- **Attività con sotto-voci:** le sotto-voci rientrano sotto la voce superiore (anteprima e PDF). Spuntando o togliendo una voce, le sue sotto-voci la seguono; ogni voce superiore diventa `[x]` se tutte le sotto-voci sono fatte, `[ ]` se nessuna, **`[-]`** altrimenti. La stessa regola vale scrivendo nell'editor, negli elenchi puntati e numerati: quando una voce viene aggiunta (Invio, incolla), tolta, spuntata a mano o spostata sotto un'altra (Tab, Shift+Tab), le voci sopra di lei riprendono lo stato delle loro sotto-voci; così una voce fatta che riceve sotto di sé una voce da fare diventa `[-]`, e così le voci sopra. Le voci che la modifica stessa scrive o cambia restano come scritte (si può sempre mettere a mano lo stato di una voce superiore); una voce rimasta senza sotto-voci tiene il suo stato. La correzione fa parte della stessa modifica, quindi Ctrl+Z annulla tutte e due (`taskParents` in `formatting.ts`, un filtro delle transazioni dell'editor; non agisce su Formatta, sui pulsanti della barra né sul ricaricamento dal disco). Invio in una voce numerata con casella scrive anche la casella nella voce nuova (`2. [ ] `), come già succedeva negli elenchi puntati (CodeMirror riconosce le caselle solo lì); su una voce senza testo toglie numero e casella ed esce dall'elenco (`continueOrderedTask`).
- **Caselle delle attività** (anteprima e PDF, anche `[-]`): alte quanto una lettera maiuscola del testo, dalla linea di base alla cima delle maiuscole, a ogni dimensione e zoom (`width`/`height: 1cap` con `font: inherit`, `vertical-align: baseline` in `github-pdf.css`). Prima erano di 13 px fissi del controllo di sistema: più alte delle maiuscole e non centrate sulla riga. **Rientro sospeso:** la casella sta nel margine sinistro della voce (`padding-left` della voce = casella + spazio, margine negativo della casella), così il testo che va a capo riparte sotto il testo e non sotto la casella; le caselle di un'attività annidata stanno sotto il testo della voce madre, i punti o numeri di un elenco normale annidato subito dopo. Un elenco dentro una voce non lascia più lo spazio di un paragrafo prima della voce successiva (come su GitHub, per tutti gli elenchi).
- **Attività numerate** (`1. [ ] `, `1. [x] `, `1. [-] `): GitHub le mostra con la casella, Pandoc legge le attività solo negli elenchi puntati; `export.lua` (`list_tasks`) trasforma le loro caselle nei caratteri che Pandoc scrive come caselle, quindi anteprima e PDF le mostrano con numero e casella, con lo stesso rientro sospeso e la stessa misura. Pandoc non dà classi a questi elenchi: il foglio di stile e l'anteprima riconoscono le caselle delle attività dalla loro posizione (prima cosa della voce, `li > label > input`), e si spuntano dall'anteprima come le altre.
- **`- [-]` (estensione BindMD, non è Markdown di GitHub):** "fatta in parte". Pandoc la legge come testo; `export.lua` la trasforma in una casella non spuntata seguita da `<span class="task-partial">`, e riunisce gli elenchi che Pandoc spezza in quel punto. Lo script della pagina (anteprima e PDF) mostra la casella come indeterminata (trattino). Su GitHub o in altri visualizzatori compare il testo `[-]`.
- **Menu del tasto destro** nell'editor: Taglia, Copia, Incolla (incolla il testo degli appunti); sul testo selezionato nell'anteprima: Copia.
- **Ricerca:** pannello di CodeMirror tradotto in italiano: Ctrl+F (trova) e Ctrl+H (con il cursore su "Sostituisci"), maiuscole/minuscole, parola intera, espressione regolare, sostituisci, sostituisci tutto.
- **Link nell'editor:** Ctrl+clic su un link apre il file del progetto in una scheda (al titolo indicato dopo `#`), o il browser per gli indirizzi web. Le righe lunghe vanno a capo sotto il proprio testo, non al margine: rientro, segni di citazione `>`, segno dell'elenco e casella delle attività. Col mouse sopra un link compare il suggerimento "Apri il link (Ctrl + clic)", cliccabile, come in VS Code.
- **Anteprima live (fatta, fase 3):** Pandoc sul solo file attivo con lo stesso filtro del PDF (zone escluse, alert, sinonimi, colori del codice), 300 ms dopo l'ultimo tasto, anche con il testo non salvato. Pagina servita da `bmd://app/assets/preview.html` (asset di `core`, riusabile dall'estensione VS Code) in un iframe isolato, con CSP che vieta script diversi dai nostri. La colonna di testo è larga quanto l'area di testo della pagina PDF, quindi le righe vanno a capo sulle stesse parole; lo zoom automatico (predefinito) si adatta allo spazio del riquadro tra il 50% e il 125%, arrotondato al percento (sotto il 50%, scorrimento orizzontale). Pulsanti di zoom in alto a destra (− / percentuale / +, da 50% a 200%); clic sulla percentuale = di nuovo automatico. Con l'anteprima selezionata o sotto il mouse: Ctrl + rotella e Ctrl + `+` / `-` cambiano lo zoom a passi, Ctrl + `0` torna all'automatico (la pagina dell'anteprima intercetta i tasti e la rotella e chiede il passo all'app). Lo zoom ritoccato vale per la sessione: a ogni avvio si riparte dall'automatico. Nell'editor gli stessi comandi cambiano la dimensione del carattere (passi delle impostazioni, da 10 a 24 px; Ctrl + `0` = 13 px), che invece viene ricordata. Tema scuro con i colori GitHub dark, codice senza colori se l'impostazione dell'app lo chiede. I link verso altri file del progetto li aprono in una scheda, al titolo indicato.
- **Scorrimento sincronizzato:** i titoli sono i punti fissi (abbinati per testo, in ordine, saltando quelli tolti dalle zone escluse); tra due titoli la posizione viene interpolata. L'allineamento avviene a **un quarto dall'alto** della zona visibile (dove di solito si guarda), non sul bordo superiore: la riga a un quarto dell'editor finisce a un quarto dell'anteprima e viceversa (`FOCUS` e `syncScroll` in `editor/sync.ts`); vicino all'inizio del documento quella quota scende verso il bordo superiore e vicino alla fine verso quello inferiore, così i due lati partono e arrivano insieme. Prima si allineava il bordo superiore, e lontano dall'inizio la parte guardata risultava molto sfalsata anche per un secondo motivo: le coppie di titoli erano calcolate una volta sola, quando l'editor conosceva solo l'altezza **stimata** delle righe mai mostrate; ora vengono ricalcolate ogni volta che l'editor misura le altezze vere (`heightChanged` / `geometryChanged` di CodeMirror). Scartate le posizioni di origine di Pandoc (`gfm+sourcepos`): avvolgono ogni parola in uno `<span>` e mettono i blocchi dentro `<div>`, cosa che rompe il filtro Lua.
- **Anteprima modificabile (non ora, sviluppo futuro):** per adesso l'anteprima resta di sola lettura. Valutate due strade:
  - **A (scelta, se si farà):** modifica rapida nell'anteprima con il `.md` che resta il riferimento. Si scrive in paragrafi, titoli, voci di elenco e celle di tabella dell'anteprima; ogni modifica viene applicata al punto corrispondente del `.md` tramite l'editor (annulla / rifai, salvataggio e avvisi restano quelli di sempre); i pulsanti della barra agiscono sulla selezione fatta nell'anteprima con gli stessi comandi dell'editor. Serve la posizione di origine di ogni parola: Pandoc 3.14 la dà con `gfm+sourcepos` (`data-pos="riga:colonna-riga:colonna"`), da usare solo per l'anteprima e non per il PDF, risolvendo il conflitto con il filtro Lua descritto qui sopra. Da gestire: sospendere l'aggiornamento dell'anteprima mentre si scrive lì (altrimenti il cursore salta); ricondurre con cura al sorgente le parti con segni nascosti (link, `**`, caratteri con `\`); blocchi di codice, blocco `<!--bindmd`, marcatori e zone escluse restano modificabili solo nell'editor. Impatto stimato medio (1–2 settimane): poco nel core, il grosso nello script dell'anteprima e nel collegamento con l'editor; si può fare per gradi (prima testo di paragrafi e titoli, poi elenchi, tabelle e pulsanti).
  - **B (scartata):** anteprima completamente modificabile come un editor visuale. L'anteprima non sarebbe più l'output di Pandoc (si perde "uguale al PDF") e il salvataggio riscriverebbe il file a modo suo (stili, commenti e marcatori a rischio); lavoro di settimane o mesi.
- **Colori dell'editor** (6.2) e font JetBrains Mono incorporato, anche nell'interfaccia (`bmd://app/fonts.css`).
- **Pannello avvisi:** configurazione, PDF, link e markdownlint, nella lingua dell'interfaccia (ogni avviso di `core` ha un codice e dei valori; le regole markdownlint hanno una descrizione italiana). Clic su `file:riga` = apre il file a quella riga. Per gli avvisi markdownlint:
  - **Correggi** (solo se markdownlint sa correggere la regola): applica la sua correzione alla riga, solo se la riga è ancora quella controllata; altrimenti avvisa che il testo è cambiato; I due segni di uno stesso corsivo o grassetto (MD049, MD050), che markdownlint segnala come due errori, sono un solo avviso e si correggono insieme: `*testo*` diventa `_testo_` con un clic (correggendone uno solo, l'altro non sarebbe più segnalato). Ogni corsivo della riga ha il suo avviso.
  - **Correggi tutto…** (nell'intestazione del pannello avvisi, a sinistra accanto al numero degli avvisi, solo se qualche avviso ha la correzione): apre una finestra che riassume i tipi di avviso correggibili trovati nei file (regola markdownlint con la sua descrizione, o avviso BindMD come le righe vuote di `<details>`), ognuno con il numero di avvisi e di file e l'elenco dei file. Si scelgono i tipi (di serie tutti, tranne quelli che cambiano il testo, segnati "cambia il testo": MD026, MD038, MD044, MD051, MD053) e "Correggi" li corregge in tutti i file (`fixFile` in `core/src/lint/check.ts`: più passate, una correzione per riga applicata solo se la riga è ancora quella del controllo, dal basso). I file su disco vengono scritti (fine riga e BOM conservati; un file aperto senza modifiche si ricarica); quelli aperti con modifiche non salvate vengono cambiati nell'editor, senza salvarli (Ctrl+Z annulla). Alla fine un messaggio dice quante correzioni in quanti file.
  - **Spegni**: scrive `<!-- markdownlint-disable MD038 -->` prima del blocco che contiene la riga (paragrafo, elenco, tabella, …) e `<!-- markdownlint-enable MD038 -->` dopo, con le righe vuote necessarie; la forma dei marcatori è quella scelta (5.5: commenti di markdownlint di serie, oppure START/STOP_no_lint o i marcatori del progetto). Sostituisce l'idea iniziale di scrivere la regola in `lint.rules`, che l'avrebbe spenta in tutto il progetto. Una sezione `<details>` conta come un blocco solo: per il parser il suo HTML finisce alla prima riga vuota, ma lo STOP va dopo il `</details>` che la chiude (sezioni annidate comprese), non dentro. Allo stesso modo le **citazioni separate solo da righe vuote** sono un gruppo unico: i marcatori vanno sopra la prima e sotto l'ultima, mai tra l'una e l'altra (MD028 segnala proprio la riga vuota tra due citazioni: prima i marcatori finivano su quella riga, in mezzo al gruppo, e restavano gli avvisi delle altre righe vuote). Se attorno al blocco ci sono già dei marcatori (uno "Spegni" precedente), la regola si aggiunge a quelli invece di scriverne un'altra coppia; se è già spenta lì non succede nulla. Correggi e Spegni agiscono sulla riga dove l'avviso si trova ora, anche se il testo sopra è cambiato dopo il controllo.
- **Avvisi nell'editor:** sottolineatura ondulata e pallino a margine (stesso colore del pannello, sulla prima riga visiva) sugli avvisi del file aperto, controllati dal processo principale 600 ms dopo l'ultima modifica sul testo corrente (anche non salvato); passando sopra compaiono il testo e gli stessi pulsanti Correggi / Spegni. Gli avvisi del file aperto sostituiscono nel pannello quelli letti dal disco. All'apertura del progetto vengono controllati tutti i file (`checkProject`). L'impostazione "markdownlint" spegne solo le regole markdownlint: i link restano controllati se "Avvisi su link e immagini" è attivo. I pulsanti del suggerimento mostrano al passaggio del mouse la stessa spiegazione di quelli del pannello. Un clic sul file di un avviso apre il file (anche se non era aperto) e porta subito alla riga e alla colonna dell'avviso: l'app aspetta che l'editor mostri il file e abbia ripristinato la sua posizione, prima la riga si raggiungeva solo al secondo clic. Il pannello elenca gli avvisi nell'ordine di stampa (prima quelli generali, poi i file come nel PDF, poi per riga), con il numero di riga in evidenza a sinistra del pallino; i pulsanti stanno subito dopo il testo più lungo, in due colonne fisse (Correggi, Spegni). Cambiando le regole nelle impostazioni o la configurazione, il file aperto viene ricontrollato subito (sottolineature e segni a margine compresi), senza aspettare una modifica.

<!-- markdownlint-enable MD038-->

### 6.2 Colori dell'editor

| Elemento | Aspetto |
| --- | --- |
| Commenti HTML (compreso il blocco `<!--bindmd`) | Grigio a basso contrasto |
| Codice in linea e blocchi di codice | Colore proprio, carattere monospazio |
| Link `[nome](indirizzo)` | Nome in un colore distinto; indirizzo blu, sottolineato, apribile con Ctrl+clic |
| Grassetto, corsivo | Mostrati in grassetto e corsivo, ciascuno con un colore proprio |
| Titoli | Grassetto, verde (`--md-heading`: #116329 chiaro, #7ee787 scuro; prima blu, si confondeva con i link), tutti i livelli uguali e della dimensione del testo (prima `#` e `##` avevano una dimensione maggiore, la cui regola toglieva loro il colore) |

Stessi elementi con valori diversi per il tema chiaro e il tema scuro.

### 6.3 Pannello Stampa

Pulsante **Stampa…** nella barra in alto (Ctrl+P). Finestra di 960 × 840 px (al massimo la finestra meno 48 px per lato), grande quanto serve perché tutte le pagine stiano senza barra di scorrimento, Intestazione e piè di pagina compresa con l'immagine del piè di pagina (riga "Posizione dell'immagine"), e i segnaposto stiano su due righe da quattro senza andare a capo; chiusura con la X in alto a destra. Pagine a sinistra:

<!-- markdownlint-disable MD033 -->

- **Documento:** titolo, sottotitolo, autore (con "Usa l'autore dell'ultimo tag Git quando l'autore è vuoto", accesa di default, e sotto, rientrata e attiva solo con la prima, "Tutti gli autori da quel tag indietro, in ordine alfabetico"; sotto il campo "Vuoto = <autore>"), versione (con "usa l'ultimo tag Git"), data in copertina, lingua del documento (predefinita "Lingua dell'app (…)", oppure italiano o inglese), nome del PDF (con il nome risultante sotto), casella "Spazi del nome sostituiti da _" (spenta di default; nota: i caratteri non ammessi da Windows o da altri file system vengono sempre sostituiti con `_`), cartella del PDF con Sfoglia… (relativa alla radice; vuota = radice; creata se manca). Sotto i campi vuoti il valore automatico con la sua provenienza tra parentesi: "Vuoto = Readme (primo titolo di README.md)" (o "nome della cartella", "nome del file"), versione "(ultimo tag Git)", autore "(chi ha creato il tag Git 1.1.0)" per un tag annotato, "(autore del commit del tag Git 1.1.0)" per uno semplice, "(autori dei commit fino al tag Git 1.1.0)" con tutti gli autori (`automaticTitleAndVersion` dà anche `titleSource` e il tag).
- **File e ordine di stampa:** albero delle cartelle nell'ordine di stampa, alto quanto tutta la pagina del pannello. Una cartella è sempre un blocco unico: si trascina un file o una cartella intera (con tutto il contenuto) tra gli elementi della stessa cartella (limite accettato: i file di una cartella non si possono intercalare con quelli di un'altra), con la linea blu che indica sopra o sotto; si chiude e si apre con la freccia. Casella di un file = incluso o escluso; casella di una cartella = tutto il contenuto, con il trattino quando è incluso solo in parte e il conteggio "2 / 3". "Ordine predefinito" riporta tutto all'ordine naturale. Niente frecce su/giù. Se l'ordine è quello naturale si scrive solo `exclude` (i file esclusi), altrimenti `files` con l'elenco esplicito ed `exclude` vuoto. Se la configurazione contiene pattern scritti a mano, il pannello avvisa che verranno sostituiti. Assente per un file aperto da solo.
- **Pagina:** formato, orientamento, margini, copertina, indice (titolo e livelli), colori nel codice e marcatori delle zone escluse dalla stampa (senza riga di separazione).
- **Intestazione e piè di pagina:** testi dell'intestazione e logo; sotto Sinistra e Destra la riga "Risultato:" con il testo come apparirà (segnaposto sostituiti con titolo, autore, versione, data di oggi, pagina 3 di 12; `{section}` mostrato come ‹capitolo corrente›, perché cambia di pagina in pagina). Nel PDF `{section}` resta vuoto quando il capitolo ha lo stesso testo del titolo del documento (per esempio il primo titolo del README), per non ripeterlo; sotto il formato del numero di pagina gli esempi cliccabili `{page} / {pages}` → "3 / 12" e `Pagina {page} di {pages}` → "Pagina 3 di 12" (in inglese `Page {page} of {pages}`, secondo la lingua del documento); sotto logo e immagine "Vuoto = bindmd/header.svg/.png/.jpg del progetto, se esiste"; nel piè di pagina numero di pagina e formato, immagine e sua posizione (solo se c'è un'immagine, anche quella automatica `bindmd/footer.*`), testi sinistra/centro/destra. Le posizioni occupate non si possono scegliere: nell'elenco del numero di pagina è grigia quella dell'immagine e viceversa; spostando il numero sulla posizione dell'immagine, l'immagine passa a una posizione libera. Il campo di testo di una posizione occupata è grigio e non modificabile ("Occupato dal numero di pagina" / "dall'immagine"); se contiene già un testo (configurazione scritta a mano) resta modificabile con il bordo rosso, per poterlo togliere. Con sovrapposizioni: messaggi in rosso, pallino rosso sulla scheda, "Anteprima di stampa" e "Genera PDF…" disattivati. In fondo, sotto il piè di pagina, un riquadro con i segnaposto, ognuno con la sua spiegazione (`{title}` titolo, `{subtitle}`, `{author}`, `{version}`, `{date}` data del PDF, `{section}` capitolo corrente, `{page}` numero della pagina, `{pages}` pagine totali), scritti tra parentesi graffe nei testi qui sopra e sostituiti su ogni pagina; in quattro colonne da due, nell'ordine title, subtitle, section, author, version, date, page, pages letto dall'alto in basso e poi da sinistra a destra.
- **Avvisi:** si apre anche dal pulsante **Avvisi del progetto…** nell'intestazione del pannello avvisi in basso. Contiene **Marcatori che spengono gli avvisi** (scelta esclusiva, 5.5, con l'esempio di ogni forma) e l'elenco **Regole markdownlint del progetto** (lo stesso della pagina Regole delle impostazioni). Lo stato di partenza di ogni regola è quello ereditato (file `.markdownlint` del progetto, impostazioni dell'app, predefiniti); una regola cambiata viene scritta in `lint.rules` e porta l'etichetta "progetto"; rimettendola come quella ereditata la chiave viene tolta. "Come nelle impostazioni dell'app" toglie tutte le regole del progetto. Con markdownlint spento nelle impostazioni, una nota lo dice.

<!-- markdownlint-enable MD033 -->

Piede: a sinistra "Salva impostazioni" (sempre attivo), la scelta **Tutte le impostazioni** / **Solo quelle diverse dall'app** (5.1) e la fonte delle impostazioni ("Salvate in: bindmd.yaml", "Ancora nessuna configurazione…", fonte esterna) con sotto il collegamento **Sposta in README.md** / **Sposta in bindmd.yaml** (5.1); poi uno spazio e a destra "Anteprima di stampa" e "Genera PDF…". Niente pulsante "Chiudi": c'è la X in alto. Anteprima e PDF usano i valori mostrati nel pannello, salvati o no. Chiudendo con modifiche non salvate (Esc, clic fuori, X) l'app chiede conferma. Prima di scrivere un blocco in un `.md` o di generare, le modifiche non salvate dei file aperti vengono salvate o annullate come per "Genera PDF…".

### 6.4 Anteprima di stampa

PDF completo generato con la stessa pipeline di "Genera PDF…" (quindi uguale al PDF salvato), tenuto in memoria e mostrato con pdfjs-dist sopra tutta la finestra: pagine su fondo grigio, disegnate quando entrano in vista, contatore di pagina, zoom (adatta alla larghezza fino al 100%, pulsanti, Ctrl + rotella, Ctrl +/−/0). "Salva PDF…" scrive lo stesso PDF senza rigenerarlo (stesso messaggio di "Genera PDF…" con Apri / Mostra nella cartella); Esc o "Chiudi" tornano al pannello.

### 6.5 Impostazioni dell'app

Divise in gruppi, ciascuno con un piccolo titolo in maiuscoletto e una linea sopra: **Generale** (lingua; tema automatico, chiaro, scuro; carattere dell'editor, da 10 a 24 px, predefinito 13), **Editor e anteprima** (salvataggio automatico, spento di default; scorrimento sincronizzato; colori del codice in anteprima), **Controlli** (markdownlint, spento di default; avvisi su link e immagini), **Albero dei file** (file non supportati, cartelle senza file supportati: spenti di default), **PDF e sistema** (aprire il PDF dopo la generazione; aggiornamenti automatici; su Windows la riga "App predefinite di Windows" con un piccolo pulsante "Apri…"). Di default è tutto acceso tranne salvataggio automatico, markdownlint e le due opzioni dell'albero (i valori già salvati dall'utente restano). Nella riga in fondo, dopo la versione, il link **Guida** al README su GitHub nella lingua dell'interfaccia (`README.md` in inglese, `README-it.md` in italiano).

Dettagli: markdownlint acceso o spento, con la pagina **Regole…** (in alto la forma dei marcatori che spengono gli avvisi, 5.5; poi ogni regola accesa o spenta, con la sua descrizione, e "Ripristina predefiniti"; salvate in `lintRules` solo le scelte diverse dal predefinito); avvisi su link e immagini (`linkCheck`, acceso di default); mostra nell'albero i file non supportati (`treeShowOtherFiles`, spento di default; prima acceso, e l'etichetta diceva "(in grigio)") e apri nell'albero anche le cartelle senza file supportati (`treeOpenOtherFolders`, spento di default, 6.1); cosa salva il pannello Stampa (`printSaveAll`); aprire il PDF dopo la generazione; aggiornamenti automatici. Salvate in `%APPDATA%\BindMD\settings.json`, insieme agli ultimi 10 file o cartelle aperti (mostrati nella schermata iniziale). Nessuna cartella di salvataggio ricordata dall'app: il PDF viene proposto nella cartella `outputDir` della configurazione (vuota = radice del progetto o del file).

Ordine delle regole markdownlint, dal più forte: `lint.rules` della configurazione BindMD → file `.markdownlint.json`/`.yaml` del progetto → pagina Regole delle impostazioni → predefiniti di BindMD. Una regola riaccesa nelle impostazioni mantiene le opzioni predefinite (es. MD004 con "-"). Predefiniti spenti: MD013 (riga troppo lunga: nessuna correzione, il testo va a capo da solo), MD033 (HTML), MD051 (ancore controllate da BindMD anche tra file). MD041 (la prima riga deve essere un titolo di primo livello) è accesa: markdownlint salta i commenti HTML in testa al file, quindi il blocco `<!--bindmd` non la fa scattare.

### 6.6 Git integrato (idea, fase 8)

Da fare solo dopo la prima release pubblicata. Pannello **nascosto di default**, attivabile dalle impostazioni; sempre con isomorphic-git, quindi Git non serve sui PC dei colleghi.

- **Dove:** pannello "Modifiche" nella barra laterale, alternativo all'albero dei file (come il controllo del codice sorgente di VS Code). Il confronto si apre come scheda dell'editor. Una finestra separata resta possibile, ma costa di più:
  - le schede aperte e le modifiche non salvate vivono nella finestra principale. La finestra Git non le vedrebbe: un confronto aperto lì mostrerebbe il file su disco, non il testo appena scritto. Un cambio di branch fatto lì deve far ricaricare i file all'editor e avvisare delle modifiche non salvate;
  - lo stato Git cambia da entrambe le parti: dopo un commit nella finestra Git, l'editor deve aggiornare i segni nel margine; dopo un salvataggio nell'editor, la finestra Git deve aggiornare l'elenco dei file modificati;
  - in una sola finestra queste informazioni sono condivise direttamente. Con due, ogni aggiornamento passa dal processo principale e deve arrivare all'altra finestra: più codice e più occasioni di vedere stati diversi;
  - il confronto starebbe nell'altra finestra: per correggere una riga vista nel confronto bisognerebbe cambiare finestra invece di scheda.
- **Confronto:** `@codemirror/merge` (stesso CodeMirror dell'editor), affiancato o in linea, con il ripristino del singolo blocco. Nell'editor, segni nel margine per le righe aggiunte, modificate e tolte rispetto all'ultimo commit.
- **Fasi interne:**
  1. sola lettura: segni nel margine, confronto con l'ultimo commit, cronologia del file con "ripristina questa versione";
  2. locale: commit con messaggio, annulla modifiche, cambio e creazione di branch (nella barra in basso);
  3. remoto: "Sincronizza" (pull e push) e risoluzione dei conflitti nell'editor, con i marcatori `<<<<<<<` evidenziati e "Accetta corrente / in arrivo / entrambe".
- **Fuori:** staging parziale, rebase, cherry-pick, LFS, hook.
- **Remoti:**
  - **GitHub, via HTTPS:** token personale salvato cifrato con `safeStorage` di Electron. isomorphic-git non supporta SSH. Altri server (GitLab, Azure DevOps, …) solo se serviranno.
  - **Repository bare su disco di rete** (`\\server\condivisa\progetto.git` o unità mappata): isomorphic-git non ha il trasporto locale (`file://`). Lo scriviamo noi con le sue funzioni:
    - _pull:_ il bare è letto direttamente come cartella Git;
    - _push:_ oggetti mancanti copiati in un packfile, poi riferimento aggiornato solo se il push è fast-forward;
    - _blocco:_ durante l'aggiornamento, file `refs/heads/<branch>.lock` creato in modo esclusivo, come fa Git, così due push contemporanei non si sovrascrivono.
    - Il formato resta quello standard: VS Code e Git usano lo stesso repository senza problemi.
  - **Da verificare:** la velocità su SMB (molti file piccoli) e il comportamento quando la rete cade durante un push.
  - **Ripiego:** includere Git vero (dugite, circa 50 MB).

## 7. Distribuzione

- **Installer NSIS** per singolo utente, senza permessi di amministratore. Opzioni:
  - associazione ai `.md` e ai `.txt` (due caselle distinte, chieste durante l'installazione: per i `.txt` BindMD sostituirebbe il Blocco note): BindMD compare in "Apri con"; Windows non permette a un programma di impostarsi da solo come predefinito, quindi l'utente lo sceglie una volta ("Usa sempre questa app"). L'app offre un pulsante che apre la pagina di sistema (fatto, vedi sotto);
  - comando `bindmd` nel PATH dell'utente: `bindmd <cartella|file>` apre l'app, `bindmd --export [<cartella|file>] [-o file.pdf]` genera il PDF senza finestra (senza cartella né file: la cartella corrente; prima `--export` da solo apriva l'interfaccia). L'esportazione usa una sua cartella temporanea per i dati del browser (`sessionData` in `%TEMP%\BindMD-export-<pid>`, tolta dall'esportazione successiva), perché il profilo può essere in uso da una finestra di BindMD aperta e Chromium scriverebbe errori sulla cache bloccata; le impostazioni restano quelle del profilo. Gli aggiornamenti non scrivono nulla sulla console (`autoUpdater.logger = null`, errori ignorati: prima della prima release GitHub risponde "No published versions");
  - "Apri con BindMD" nel menu del tasto destro su cartelle, sfondo delle cartelle e file `.md` e `.txt`;
  - estensione VS Code, se VS Code è installato (con la fase 7: la prima pubblicazione non la include).
  
  Le scelte stanno in una pagina dopo quella della cartella, in due gruppi con un titolo in grassetto: **Associazioni e menu** ("Registra BindMD nel menu 'Apri con' per i file Markdown (.md)", lo stesso per i file di testo (.txt), "Aggiungi 'Apri con BindMD' al menu contestuale di file (.md, .txt) e cartelle") e **Riga di comando** ("Aggiungi BindMD al PATH (per l'uso da terminale)"); le quattro caselle hanno la stessa altezza e lo stesso passo; in fondo, un po' staccata, la nota "Per impostare BindMD come app predefinita, fai clic destro su un file .md o .txt, scegli 'Apri con...' > 'BindMD' e seleziona 'Sempre'." (il simbolo ⓘ davanti si vedeva male nel carattere dell'installer ed è stato tolto; `installer.nsh` resta in UTF-8 con BOM per gli accenti). Predefinite: `.md` sì, `.txt` no, PATH sì, menu sì; reinstallando, la pagina ripropone le scelte dell'installazione precedente (la disinstallazione le dimentica). In "Apri con" BindMD si registra solo per `.md`/`.markdown` e `.txt`: aperti da fuori, `.yaml` e immagini darebbero errore (l'app apre da fuori solo documenti). Le scelte sono salvate in `HKCU\Software\BindMD\Installer` e riapplicate dagli aggiornamenti silenziosi. Tutto è per utente (`HKCU\Software\Classes`): ProgID `BindMD.md` (anche `.markdown`) e `BindMD.txt` in `OpenWithProgids`, `Applications\BindMD.exe` e `RegisteredApplications` (così BindMD compare anche nelle app predefinite di Windows); menu del tasto destro in `Directory`, `Directory\Background` e `SystemFileAssociations\.md/.markdown/.txt` (su Windows 11 sotto "Mostra altre opzioni"). Il comando `bindmd` è `bin\bindmd.cmd` nella cartella di installazione: senza `--export` apre l'app senza bloccare il terminale (`start`), con `--export` aspetta e mostra l'avanzamento; `path.ps1` aggiunge o toglie la cartella nel PATH dell'utente senza espandere le `%VARIABILI%`. Testi dell'installer in italiano e inglese, secondo la lingua di Windows.

  La disinstallazione rimuove tutte le voci (non durante un aggiornamento, quando il vecchio disinstallatore gira con `--updated`); le impostazioni dell'utente restano. Nelle Impostazioni dell'app, su Windows, "App predefinite di Windows" › "Apri…" apre la pagina di sistema (`ms-settings:defaultapps`) dove scegliere BindMD per i `.md`.
- **Istanza unica:** un file o una cartella aperti da fuori arrivano alla finestra già aperta.
- **Apertura automatica come progetto:** aprendo un `.md`, si apre direttamente la cartella come progetto se la cartella contiene `bindmd.yaml`, oppure se il file è un file principale (`README.md`, `LEGGIMI.md`, `index.md`, `indice.md`) e contiene un blocco `<!--bindmd`. Qualunque altro file con un blocco si apre da solo (una nota con il suo blocco, in una cartella con altri `.md`, non deve esportare anche quelli); aprendo la cartella, il suo blocco entra nella gerarchia del progetto (5.1). Il pulsante "Apri la cartella come progetto" resta sempre disponibile.
- **Aggiornamenti:** `electron-updater` su GitHub Releases. GitHub Actions, al push di un tag `vX.Y.Z`, compila l'installer e lo pubblica con `latest.yml` (il `.vsix` dell'estensione si aggiungerà con la fase 7). L'app installata controlla all'avvio (se "Controlla gli aggiornamenti automaticamente" è attivo), scarica in background e, a download finito, chiede "Riavvia ora" / "Più tardi": riavviando la finestra si chiude come sempre (con la domanda sulle modifiche non salvate), poi l'installer gira in silenzio e riapre BindMD; con "Più tardi" l'aggiornamento si installa alla chiusura.
- **Pacchetto (`npm run dist`, configurazione in `packages/app/electron-builder.yml`):** Electron con versione fissata (electron-builder la richiede esatta), solo le lingue di Chromium `en-US` e `it`, `@bindmd/core` tra le dipendenze di sviluppo perché unito dal bundler; `pdfjs-dist` resta dipendenza di esecuzione (il core lo carica nel processo principale per leggere le pagine dei titoli). Installer di circa 170 MB, di cui Pandoc è la parte più grande (230 MB non compressi).
- **Workflow (entrambi su `windows-latest`, perché Pandoc nelle risorse è win32-x64 e l'installer NSIS si crea meglio su Windows):** `ci.yml` a ogni push e pull request (`npm ci`, `npm run check` = typecheck + test + build; i test non usano Pandoc, quindi senza `fetch-resources`); `release.yml` sul tag `vX.Y.Z` (`npm ci`, `fetch-resources` con controllo SHA-256, `npm run check`, controllo che il tag corrisponda alla versione di `packages/app/package.json`, `npm run dist`, poi un solo passo `gh release create --draft` con installer, `.blockmap` e `latest.yml`, con `GITHUB_TOKEN` (alla prima release electron-builder caricava da sé i file con `--publish always`, in parallelo, e ognuno creava la sua bozza: due bozze con i file divisi; il blocco `publish` di `electron-builder.yml` resta perché da lì nasce `app-update.yml`, dove l'app installata legge dove cercare gli aggiornamenti); la bozza si pubblica a mano dopo aver provato l'installer). Niente hook Git obbligatori: `npm run check` si lancia anche in locale prima di un push o di una release.
- **Come si fa una release:**
  1. In locale: aggiornare `"version"` in `packages/app/package.json` (e, per coerenza, in `packages/core/package.json`), poi `npm install` per allineare `package-lock.json`.
  2. `npm run check` (typecheck, test, build) e, consigliato, `npm run dist`: installare `packages/app/dist/BindMD-Setup-X.Y.Z.exe` e provarlo (pagina delle opzioni, "Apri con", tasto destro, `bindmd --export` in un terminale nuovo).
  3. Commit e push su `main`; aspettare la spunta verde di `ci.yml` nella scheda Actions.
  4. Tag e push del tag: `git tag vX.Y.Z` e `git push origin vX.Y.Z` (il tag deve essere uguale alla versione, con la `v` davanti: altrimenti `release.yml` si ferma al primo passo).
  5. `release.yml` crea su GitHub una **bozza** di release con `BindMD-Setup-X.Y.Z.exe`, il suo `.blockmap` e `latest.yml` (servono tutti e tre agli aggiornamenti: non toglierli). Circa 10-15 minuti.
  6. Su GitHub, Releases: aprire la bozza, scaricare e provare l'installer, scrivere le note (cosa cambia), poi **Publish release**. Non spuntare "Set as a pre-release". Da quel momento le app installate trovano l'aggiornamento al loro avvio.
  7. Se qualcosa va storto prima di pubblicare: cancellare la bozza e il tag (`git push --delete origin vX.Y.Z`, `git tag -d vX.Y.Z`), correggere, ripartire dal punto 1 con lo stesso numero. Dopo la pubblicazione non si riusa un numero: si fa una nuova versione.
  
  Il repository deve essere pubblico: `electron-updater` legge le release senza credenziali.
- **Versioni:** la prima pubblicazione è la **0.1.0**, poi la **0.1.1** (correzioni e ritocchi, punti 1–11 della lista di cose da fare; con il barrato e il menu delle tabelle anticipati dalla 0.2.0). La prossima è la **0.2.0** (novità, punti 13 e 15–25); le `0.x` dicono già che l'app non è ancora stabile. Le release non vanno segnate "Pre-release" su GitHub: `electron-updater` le ignora (salvo `allowPrerelease`, da usare solo per un futuro canale beta).
- **Icona:** freccia verso il basso (Markdown → PDF, con la V in alto come le frecce di VS Code), blu in alto e viola in punta, che contiene una B bianca (colori scelti per stare accanto alle icone azzurre di Windows senza confondersi; prima versione cremisi, scartata perché fuori contesto in una cartella); il dorso della B ha tre tagli come una rilegatura, quello centrale lungo due terzi. Originale in `resources/icons/icon.svg`; `npm run icons` ricava `icon.png` (512 px) e `icon.ico` (da 16 a 256 px).
- **Pandoc:** versione fissata in `scripts/`, scaricata dalle release ufficiali con verifica SHA-256, inclusa con la sua licenza (GPL).
- **Stato (fase 6 chiusa):** installer, pagina delle opzioni, comando `bindmd`, aggiornamenti e workflow sono fatti. Pubblicate su GitHub Releases la `v0.1.0` e la `v0.1.1`. ✅ **Aggiornamento automatico provato il 14/12/2026:** la 0.1.0 installata ha trovato la 0.1.1 all'avvio, l'ha scaricata, ha chiesto il riavvio e si è aggiornata; tutta la catena (tag → `release.yml` → bozza → pubblicazione a mano → `latest.yml` → `electron-updater`) funziona. ✅ **Installazione e disinstallazione pulite** provate su un PC senza Node, Pandoc o Git: funzionano. Restano in sospeso:
  - casella nel disinstallatore per cancellare anche le preferenze dell'utente (punto 25, nella 0.2.0);
  - peso dell'installer (circa 170 MB): togliere la tabella SVG dal font delle emoji e valutare la compressione di Pandoc (sezione 9);
  - firma del codice (fase 9): finché manca, Windows mostra l'avviso SmartScreen al primo avvio dell'installer.
- **Firma:** ultima fase; candidato SignPath Foundation. Senza firma Windows mostra l'avviso SmartScreen al primo avvio dell'installer.

## 8. Fasi di lavoro

| Fase | Contenuto | Verifica |
| --- | --- | --- |
| 0 ✅ | Repository, TypeScript, electron-vite, script di download di Pandoc, font, icona segnaposto | `npm run dev` apre una finestra vuota; Pandoc incluso risponde |
| 1 ✅ | `core` completo per la generazione: configurazione (file e blocco), scansione, Pandoc, sinonimi, HTML, geometria, stampa in due passaggi, livello intestazione/piè di pagina, carta intestata, codice monocromatico, segnalibri; `bindmd --export` | PDF del progetto di prova confrontato con quello di `md2pdf`: stesse voci d'indice, numeri di pagina corretti, stesse intestazioni; differenze solo dovute ai font. Rapporto in [confronto-md2pdf.md](confronto-md2pdf.md) |
| 2 ✅ | Guscio: apertura di file e cartelle, istanza unica, albero, "Genera PDF…", impostazioni, lingue, temi | Apertura da argomento e da seconda istanza; PDF generato dall'interfaccia |
| 3 ✅ | Editor: schede, colori, ricerca, salvataggio automatico, operazioni sui file, osservazione del disco, anteprima live, scorrimento sincronizzato | Modifica e salvataggio dei file del progetto di prova; anteprima uguale alla pagina corrispondente del PDF |
| 4 ✅ | Pannello Stampa, scrittura della configurazione con commenti, scelta tra file e blocco, anteprima di stampa | Configurazione scritta e riletta senza perdite; anteprima uguale al PDF salvato |
| 5 ✅ | Avvisi: link, configurazione, markdownlint, marcatori START/STOP, avvisi tradotti, Correggi / Spegni nel pannello e nell'editor | Avvisi corretti sul progetto di prova; regole spente rispettate |
| 6 ✅ | Installer, associazioni, PATH, menu del tasto destro, aggiornamenti, GitHub Actions | ✅ Installazione e disinstallazione pulite su un PC senza Node, Pandoc o Git; ✅ aggiornamento dalla 0.1.0 alla 0.1.1 pubblicata (14/12/2026) |
| 7 | Estensione VS Code: anteprima in webview, comando di esportazione tramite `bindmd --export` | Anteprima e PDF dal progetto di prova in VS Code |
| 8 | Git integrato (6.6), solo dopo la prima release pubblicata: prima sola lettura, poi commit e branch, poi sincronizzazione con GitHub e con repository bare su disco di rete | Confronto e cronologia corretti sul progetto di prova; commit, pull e push verso GitHub e verso un repository bare in una cartella condivisa, letti poi senza errori da Git |
| 9 | Firma del codice (se fattibile); poi Linux; poi valutazione dell'eliminazione di Pandoc | Secondo il caso |

## 9. Da verificare durante i lavori

- ✅ Stampa con sfondo trasparente del livello intestazione/piè di pagina: funziona, nessun ripiego necessario.
- ✅ Emoji COLRv1 nel PDF di Chromium: a colori, corrette.
- ✅ Differenze di impaginazione da Segoe UI a Noto Sans: Noto Sans è più largo, 80 pagine invece di 77 (titoli spostati da 0 a 4 pagine), voci d'indice identiche.
- ✅ Tempi di Pandoc per l'anteprima live: sui capitoli del progetto di prova la risposta è immediata con 300 ms di attesa dopo l'ultimo tasto; il ritardo adattivo non è servito.
- ✅ Anteprima rimpicciolita quando il riquadro è più stretto della pagina: minimo 50%, poi scorrimento orizzontale; zoom manuale con i pulsanti (decisione del 4/12/2026).
- Il font delle emoji scaricato da Google Fonts contiene sia COLRv1 sia SVG (25 MB): togliere la tabella SVG prima di impacchettare (fase 6).
- Pandoc 3.14 per Windows pesa 240 MB: valutare la compressione nel pacchetto (fase 6).
- ✅ I messaggi degli avvisi prodotti da `core` restano in inglese (riga di comando); ogni avviso ha un codice e dei valori che l'interfaccia traduce (`shared/warnings.ts`).
- ✅ **Resa del testo in Acrobat con zoom molto alto** (segnalata il 4/12/2026): Chromium scriveva i font _variabili_ come Type 3 (contorni senza hinting), che Acrobat mostra più spessi e sfocati. Risolto con i font _statici_ (Noto Sans Regular, Italic, SemiBold, SemiBoldItalic, Bold, BoldItalic dal repository notofonts, versione con hinting; JetBrains Mono Regular, Italic, Bold, BoldItalic dal repository JetBrains), ora incorporati come TrueType (CID). Restano Type 3 solo le emoji a colori, inevitabile. Impaginazione invariata (80 pagine). Arial nel PDF di prova viene da un'immagine SVG del progetto stesso. Controllo: `node scripts/pdf-fonts.mjs <file.pdf>`.

## 10. Sviluppo

### 10.1 Provare il repository da GitHub

**Cosa serve sul computer** (nient'altro da installare a mano):

- **Node.js 22 LTS o più recente** (con npm), da <https://nodejs.org>. Verificato con Node 26.
- **Git**, per clonare il repository e per `fetch-test-projects`.
- **Connessione a Internet** al primo avvio dei comandi: `npm install` scarica le dipendenze ed Electron (circa 100 MB); `fetch-resources` scarica Pandoc e i font.
- Sistema: Windows x64 o Linux x64, le piattaforme per cui `fetch-resources` sa scaricare Pandoc. Pandoc e i font **non** vanno installati nel sistema: finiscono in `resources/` (fuori da Git) e l'app usa quelli.

**Comandi**, da una cartella qualsiasi:

```text
git clone https://github.com/FMazz97/BindMD.git
cd BindMD
npm install                      # dipendenze di tutto il repository (core e app) ed Electron
npm run fetch-resources          # Pandoc 3.14 e font in resources/, verificati con SHA-256 (--force per riscaricarli)
npm run build                    # compila l'app in packages/app/out
npx electron packages/app        # avvia BindMD
```

Durante lo sviluppo, al posto di `build` + `electron`: `npm run dev` avvia l'app con ricaricamento automatico dell'interfaccia quando si modifica il codice.

Facoltativi:

```text
npm test                         # test automatici di core e app (vitest)
npm run typecheck                # controllo dei tipi TypeScript
npm run fetch-test-projects      # progetto di prova e PDF di riferimento in test/external/ (tag 1.1.0, SHA-256)
npx electron packages/app --export <cartella|file.md> [-o file.pdf] [--config file.yaml] [--as-project] [--keep] [--open]
```

Note:

- BindMD si apre sulla schermata iniziale: "Apri cartella" su una cartella con file `.md` (per esempio `test/fixtures/` o, dopo `fetch-test-projects`, `test/external/dual-framework-library-guide`). Si può anche passare la cartella o il file come argomento: `npx electron packages/app <cartella>`.
- Le impostazioni dell'app vanno nel profilo dell'utente (`%APPDATA%\BindMD` su Windows). Per provare con un profilo pulito: variabile d'ambiente `BINDMD_USER_DATA=<cartella>`.
- Su Windows lanciare `npm test` dalla cartella scritta con la lettera dell'unità come la vede Node (di solito minuscola, per esempio `p:\...` e non `P:\...`): con l'altra forma vitest carica se stesso due volte e i test falliscono. Vale anche per `npm install`.
- Se anteprima o PDF segnalano che Pandoc manca, non è stato lanciato `npm run fetch-resources`.

### 10.2 Strumenti di verifica

Strumenti di verifica in `scripts/`: `ui-shot.mjs` (avvia l'interfaccia con un profilo separato, esegue passi in JavaScript, tasti, clic e trascinamenti veri con il mouse (passo `drag` per il trascinamento HTML, tramite l'intercettazione dei trascinamenti di DevTools; passo `mouse` per quelli fatti con gli eventi del mouse, come barre di separazione e schede, con `hold` per fare una schermata a metà e il passo `release`), apre seconde istanze e salva schermate: `node scripts/ui-shot.mjs <cartella> <passi.json> -- <argomenti>`), `compare-pdf.mjs` (controllo dell'indice e confronto con un PDF di riferimento) e `render-pages` (pagine del PDF in PNG con pdf.js dentro Electron: `npx electron scripts/render-pages <pdf> <cartella> 1,2,5-7`). Progetti di prova in `test/fixtures/` (nel repository) e in `test/external/` (scaricati, non in Git): [dual-framework-library-guide](https://github.com/FMazz97/dual-framework-library-guide), tag 1.1.0, con il PDF prodotto da [md2pdf](https://github.com/FMazz97/md2pdf) preso dalla release. Né i progetti di prova né gli script di verifica finiscono nell'installer.

## 11. Lista di cose da fare dopo la 0.1.0 (14/12/2026)

Punti raccolti usando la 0.1.0 installata. Decisione: un commit per ogni punto (o piccolo gruppo), due release: **0.1.1** con le correzioni e i ritocchi (1–11), **0.2.0** con le novità (12–25). Barrato (12) e allineamento delle colonne (14) sono stati anticipati nella 0.1.1. Le proposte future (controllo ortografico, stampa a fascicolo, trova e sostituisci migliore, suggerimenti per link a immagini e ancore) restano per dopo.

| # | Punto | Decisioni | Stato |
| --- | --- | --- | --- |
| 1 | Nascondere o riaprire editor o anteprima non perde il punto di lettura | Punto di lettura unico per i due lati; scorrendo l'anteprima con l'editor nascosto, l'editor si riapre lì | ✅ 0.1.1 |
| 2 | Immagini con spazi nel percorso | La finestra Immagine scrive `<mia immagine.png>`; anteprima e PDF leggono anche `%20` | ✅ 0.1.1 |
| 3 | `<!--` e `-->` diventano frecce nel codice | Legature spente nel codice (anteprima, PDF, editor) | ✅ 0.1.1 |
| 4 | Pulsante verde (e rosso) al passaggio del mouse | Colore più brillante invece dello sfondo grigio | ✅ 0.1.1 |
| 5 | Caselle di spunta più in alto del testo con poco zoom | Casella alta quanto una maiuscola (D, M), allineata al testo a ogni zoom | ✅ 0.1.1 |
| 6 | Rientro sotto le caselle | Le righe a capo si allineano al testo; anche elenchi numerati con casella e conversione tra tipi di elenco | ✅ 0.1.1 |
| 7 | F2 nell'albero sul file raggiunto con le frecce | Focus restituito dopo le finestre; riga selezionata con i suoi pulsanti; tasto Menu / Shift+F10 apre il menu sotto l'inizio del nome | ✅ 0.1.1 |
| 8 | Riga vuota tra citazioni (MD028) | "Spegni" mette i marcatori attorno a tutto il gruppo di citazioni | ✅ 0.1.1 |
| 9 | Frecce per nascondere editor e anteprima | Senza bordo, agli estremi: a sinistra del Grassetto (0 px dal bordo, 2 px dal Grassetto) e in alto a destra dell'anteprima | ✅ 0.1.1 |
| 10 | Pulsanti della barra di formattazione tutti uguali | Larghi come quelli con menu; seconda riga sotto il Grassetto, prima rientro e Formatta, poi anche gli elenchi; sezione comprimibile nel gruppo di citazione, tabella, immagine | ✅ 0.1.1 |
| 11 | Larghezza minima della colonna dei file | Larghezza misurata del pulsante "Apri la cartella come progetto"; riga delle impostazioni lunga con "…" | ✅ 0.1.1 |
| 12 | Pulsante barrato | `~~…~~`, tra Corsivo e Codice | ✅ 0.1.1 (anticipato) |
| 13 | Apostrofo doppio e backtick | L'apostrofo si chiude da solo solo dopo uno spazio o su una selezione, non dopo una lettera ("l'anno"); il backtick si chiude da solo come le parentesi | ✅ 0.2.0 |
| 14 | Allineamento delle colonne delle tabelle | Il pulsante tabella diventa un menu: nuova tabella, `---`, `:---`, `:---:`, `---:` sulla colonna del cursore | ✅ 0.1.1 (anticipato) |
| 15 | Caselle annidate | Aggiungendo una voce non spuntata sotto una madre spuntata, la madre (e quelle sopra) passa a `[-]`; anche negli elenchi numerati, dove Invio ora scrive la casella nella voce nuova | ✅ 0.2.0 |
| 16 | Menu a tendina per Annulla e Rifai | Voci con un nome dove possibile ("Digitazione", "Grassetto", …); scendendo con il mouse restano evidenziate anche le voci sopra, che verranno annullate o rifatte con quella | Da fare (0.2.0) |
| 17 | File modificato fuori da BindMD | Oltre a "Carica dal disco" e "Mantieni le mie modifiche", "Salva con nome…" per tenere tutte e due le versioni | Da fare (0.2.0) |
| 18 | Recenti su "Apri file" e "Apri cartella" | Menu a tendina | Da fare (0.2.0) |
| 19 | Nuovo file o nuovo progetto all'avvio | Dalla pagina iniziale | Da fare (0.2.0) |
| 20 | Distinguere nell'albero i file che vanno nel PDF | Icona stampante per i file in stampa, stampante barrata per gli altri; nome dei file supportati non in stampa sempre chiaro ma in corsivo; al passaggio del mouse l'icona della stampante e il pulsante di rinomina stanno affiancati | Da fare (0.2.0) |
| 21 | Autore dal Git | Casella "prendi dal Git" sempre disponibile, non solo con il campo vuoto | Da fare (0.2.0) |
| 22 | Data | Scelta liberamente; con il campo vuoto, casella "data di oggi" | Da fare (0.2.0) |
| 23 | Lingua dei commenti nella configurazione | I commenti di `bindmd.yaml` e del blocco `<!--bindmd` nella lingua del progetto (`lang`), non in quella dell'interfaccia | Da fare (0.2.0) |
| 24 | Impostazioni di un altro progetto | Nel pannello Stampa "Usa le impostazioni di un altro progetto", come `--config` da riga di comando | Da fare (0.2.0) |
| 25 | Disinstallazione | Casella per cancellare anche le preferenze dell'utente | Da fare (0.2.0) |

Esito: 0.1.1 pubblicata e arrivata alla 0.1.0 installata con l'aggiornamento automatico; installazione e disinstallazione pulite provate su un PC senza Node, Pandoc o Git (sezione 7).
