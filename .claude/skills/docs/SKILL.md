---
name: docs
description: Scrive e mantiene la documentazione utente di BindMD in inglese e in italiano (README.md, README-it.md, docs/en, docs/it), l'immagine della finestra principale (docs/images) e le note di release. Da usare dopo ogni modifica che cambia ciò che l'utente vede o fa (interfaccia, comandi, impostazioni, configurazione, esportazione, installazione), prima di una release, o quando si chiede di aggiornare, correggere o ampliare la documentazione.
---

# Documentazione utente di BindMD

La documentazione è affidata a Claude: va tenuta allineata al codice a ogni modifica, nelle due lingue, senza aspettare che venga chiesto pagina per pagina. `docs/design.md` è il documento tecnico del progetto: è la fonte principale per capire il perché delle scelte, ma non fa parte della guida utente. Si aggiorna insieme alle modifiche al codice, non durante la redazione della documentazione: scrivendo la guida si legge e basta. Se design.md e codice non dicono la stessa cosa, segnalarlo nella risposta (con il punto di design.md e il file del codice) invece di scegliere da soli quale dei due è giusto.

## Struttura

| Inglese | Italiano | Contenuto |
| --- | --- | --- |
| `README.md` | `README-it.md` | Presentazione, perché BindMD, download, funzioni in breve, avvio rapido, indice della guida, compilazione, sviluppi previsti, licenza |
| `docs/en/installation.md` | `docs/it/installazione.md` | Requisiti, download, installer, aggiornamenti, disinstallazione, dati |
| `docs/en/getting-started.md` | `docs/it/primi-passi.md` | Finestra principale (immagine e tabella numerata), file singolo e progetto, primo PDF |
| `docs/en/markdown-basics.md` | `docs/it/markdown-base.md` | Sintassi con i pulsanti corrispondenti, aggiunte di BindMD |
| `docs/en/editor.md` | `docs/it/editor.md` | Albero, schede, salvataggio, barra di formattazione, tabelle, immagini, anteprima, ricerca |
| `docs/en/pdf-export.md` | `docs/it/esportazione-pdf.md` | Pannello Stampa, impaginazione, carta intestata, anteprima di stampa |
| `docs/en/configuration.md` | `docs/it/configurazione.md` | `bindmd.yaml`, blocco `<!--bindmd`, riferimento di tutte le chiavi |
| `docs/en/warnings.md` | `docs/it/avvisi.md` | Avvisi, Correggi/Spegni, Correggi tutto, Formatta, marcatori, regole |
| `docs/en/settings.md` | `docs/it/impostazioni.md` | Finestra Impostazioni |
| `docs/en/shortcuts.md` | `docs/it/scorciatoie.md` | Tutte le scorciatoie |
| `docs/en/command-line.md` | `docs/it/riga-di-comando.md` | `bindmd` e `bindmd --export` |
| `docs/en/troubleshooting.md` | `docs/it/risoluzione-problemi.md` | Problemi frequenti |
| `docs/en/development.md` | `docs/it/sviluppo.md` | Compilazione, comandi, struttura del repository, release |

Il link **Guida** nelle Impostazioni dell'app apre `README.md` o `README-it.md` su GitHub: i due nomi non vanno cambiati.

## Regole di contenuto

- **Sempre in coppia.** Ogni modifica a una pagina va fatta anche nella pagina corrispondente dell'altra lingua, con la stessa struttura: stessi titoli (tradotti), stesse tabelle, stessi esempi.
- **Dal codice, non a memoria.** Ogni affermazione si verifica nei sorgenti prima di scriverla:
  - etichette di pulsanti, menu e finestre: `packages/app/src/shared/i18n.ts`, copiate esattamente in ciascuna lingua;
  - testi degli avvisi: `packages/app/src/shared/warnings.ts`;
  - valori predefiniti delle impostazioni: `DEFAULT_SETTINGS` in `packages/app/src/shared/types.ts`;
  - chiavi e valori predefiniti della configurazione: `packages/core/src/config/schema.ts`;
  - opzioni della riga di comando: `packages/app/src/main/cli.ts`;
  - scorciatoie: `App.tsx`, `EditorArea.tsx` e le estensioni dell'editor in `packages/app/src/renderer/src/editor/`;
  - installer: `packages/app/build/installer.nsh` ed `electron-builder.yml`.
- **Niente funzioni inventate.** Se il comportamento non è chiaro dal codice, chiedere invece di indovinare.
- **Le aggiunte di BindMD oltre il Markdown standard** (`[-]`, titoli personalizzati negli avvisi, zone escluse, attività numerate…) vanno elencate anche nella sezione "BindMD extras" / "Le aggiunte di BindMD" di `markdown-basics.md` / `markdown-base.md`.
- **Download:** il link diretto `https://github.com/FMazz97/BindMD/releases/latest/download/BindMD-Setup.exe` funziona perché l'installer non ha la versione nel nome (`artifactName` in `electron-builder.yml`): ogni release ha un solo `BindMD-Setup.exe`, e `latest/download` porta sempre a quello dell'ultima release pubblicata. Non sostituirlo con un nome che contiene la versione.

## Stile

- Pubblico: colleghi di ogni età ed esperienza, anche alla prima esperienza con il Markdown, oltre a hobbisti e studenti.
- Tono **impersonale, tecnico ma colloquiale**: dettagliato quanto serve, senza essere superficiale né prolisso.
- Italiano: forme impersonali e infiniti ("si apre", "basta trascinare", "Aprire la cartella…"), mai il "tu". Inglese: frasi neutre o imperative, evitando "you" quando si può.
- Etichette dell'interfaccia in **grassetto**, file, chiavi, comandi e codice tra backtick.
- Tabelle per elenchi di opzioni, valori predefiniti e scorciatoie; esempi brevi e realistici.

## Regole di forma

- Ogni pagina di `docs/` inizia con `[← Back to the README](../../README.md) · [Italiano](../it/<pagina>.md)` (in italiano `[← Torna al README](../../README-it.md) · [English](../en/<pagina>.md)`) e finisce con una riga `Previous: … · Next: …` (`Indietro: … · Avanti: …`) che segue l'ordine della tabella qui sopra.
- I link interni usano percorsi relativi e ancore nello stile di GitHub: titolo in minuscolo, spazi → `-`, punteggiatura tolta, lettere accentate mantenute (`## Intestazione e piè di pagina` → `#intestazione-e-piè-di-pagina`).
- markdownlint deve passare senza avvisi con le regole predefinite di BindMD (MD013, MD033 e MD051 spente):

  ```text
  npx --yes markdownlint-cli2 --config <file .jsonc con {"config":{"MD013":false,"MD033":false,"MD051":false}}> "README*.md" "docs/en/*.md" "docs/it/*.md"
  ```

  Il file di configurazione va creato fuori dal repository (per esempio nella cartella temporanea), e `npx` non deve modificare `package.json` né `package-lock.json`.
- Controllare che ogni link relativo punti a un file esistente e che ogni ancora corrisponda a un titolo della pagina di destinazione.

## Procedura dopo una modifica al codice

1. Elencare cosa è cambiato: `git log --oneline <ultimo tag>..HEAD` e `git diff --stat <ultimo tag>`, leggendo anche le modifiche a `docs/design.md`, che di solito descrive le novità.
2. Per ogni modifica visibile all'utente, individuare le pagine coinvolte (tabella "Struttura") e aggiornarle nelle due lingue. Una novità può toccare più pagine: per esempio un pulsante nuovo va in `editor.md`, `markdown-basics.md`, `shortcuts.md` se ha una scorciatoia, nella riga "Formatting bar" della tabella delle funzioni dei due README e nell'immagine.
3. Se cambia l'aspetto della finestra principale, aggiornare l'immagine (sezione seguente).
4. Verificare markdownlint, link e ancore.
5. Riassumere nella risposta le pagine modificate e cosa è stato lasciato fuori di proposito (per esempio correzioni solo grafiche).

## Immagine della finestra principale

`docs/images/main-window-en.svg` e `main-window-it.svg` sono disegni semplificati, larghi 800 px, con le aree numerate da 1 a 8 descritte dalla tabella sotto "The main window" / "La finestra principale". Non sono screenshot e non si modificano a mano: li genera

```text
npm run docs-images    # node scripts/docs-images/main-window.ts
```

che non richiede la build dell'app né Pandoc, solo Node.js 22.18 o successivo (esegue direttamente il TypeScript; gli import dei sorgenti dell'app devono essere solo di tipi o avere l'estensione `.ts`).

**Come è fatto lo script** (`scripts/docs-images/main-window.ts`):

- **Testi:** le etichette arrivano da `i18n.ts` e `warnings.ts`; il documento d'esempio (titolo del progetto, Markdown nell'editor, anteprima) è in `SAMPLE`, nelle due lingue. Nell'editor una riga `null` indica che la riga successiva è il seguito a capo della precedente.
- **Font comuni, testo semplice.** Lo SVG usa `<text>` con font presenti su GitHub, Windows, macOS e Linux: `Arial, 'Liberation Sans', Helvetica, sans-serif` per interfaccia e anteprima, `Consolas, Menlo, 'DejaVu Sans Mono', 'Liberation Mono', monospace` per l'editor. La differenza dai font reali dell'app è voluta: il file resta piccolo e leggibile. Non usare i font dell'app, non incorporare font e non convertire il testo in tracciati.
- **Misure dei testi:** le larghezze di Arial sono nella tabella `ARIAL` (in millesimi della dimensione del carattere), usate da `measure()` per posizionare pulsanti e testi; per il monospaziato si conta 0,6 em per carattere, il caso più largo. Per un carattere nuovo fuori tabella si usa 556: se serve precisione, aggiungerlo con la sua larghezza in Arial.
- **Misure della finestra:** tela larga `W` = 762 unità, scritta a `OUT_W` = 800 px (il rapporto è lo zoom). Le costanti `TB`, `SB`, `XP`, `YW`, `TABS` in cima a `draw()` riprendono le proporzioni della finestra reale larga circa 1150 px, con albero ed editor alla larghezza minima e l'anteprima di una pagina A5 al 100%.
- **Colori, icone, numeri:** `C` contiene i colori del tema chiaro dell'app; `icon` le icone in tracciati semplici; la barra di formattazione è disegnata da `fb()` su due righe, come quando l'editor è stretto; i numeri sono le chiamate `badge()` in fondo a `draw()`.

**Dopo averla rigenerata**, convertire i due SVG in PNG per guardarli (per esempio `rsvg-convert -z 1.5`, o un browser) e verificare in entrambe le lingue:

1. ordine e forma di pulsanti e testi come nell'app reale (le semplificazioni volute restano: niente barre di scorrimento, documento corto, due soli avvisi);
2. un numero per area, al suo posto, senza coprire testo: 1 accanto a Stampa…, 2 riepilogo del progetto, 3 albero, 4 schede, 5 accanto a Formatta, 6 editor, 7 accanto allo zoom, 8 dopo "Correggi tutto…";
3. nessun testo che sborda: lo script stampa `<lingua>: … goes N px past its area` per le righe dell'editor e il paragrafo dell'anteprima; in quel caso spezzare la riga in `SAMPLE` (`wrap` per l'editor, `preview` per l'anteprima).

Se cambia il numero o il significato di un'area, aggiornare insieme i `badge()` e le due tabelle della guida.

## Note di release

Al momento di una release, preparare le note in inglese (come le precedenti) partendo dai commit dall'ultimo tag e dalle modifiche a `docs/design.md`:

- titolo `## BindMD vX.Y.Z`, una riga introduttiva e, se la guida è cambiata, il link a `README.md` e `README-it.md`;
- sezioni per area (per esempio Formatting bar, Lists, Editor and preview, Rendering, File tree and dialogs, Warnings, Look), punti brevi che dicono cosa cambia per l'utente, con le etichette esatte dell'interfaccia;
- solo cose verificate nel codice; niente dettagli interni che l'utente non vede.

Le note si propongono nella risposta o in un file fuori dalla guida: le pubblica lo sviluppatore su GitHub.

## Cosa non fare

- Non aggiornare una sola lingua.
- Non rinominare `README.md` / `README-it.md` né spostare le pagine senza aggiornare tutti i link.
- Non modificare `docs/design.md` durante la redazione della documentazione: si aggiorna con le modifiche al codice. Le incongruenze tra design.md e codice si segnalano.
- Non sostituire l'immagine con uno screenshot né allargarla oltre 800 px.
- Non fare il commit di `package-lock.json` se è cambiato solo per un `npm install`.
