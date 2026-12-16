# BindMD

[English](README.md) · **Italiano**

BindMD è un editor Markdown per desktop con anteprima live, che trasforma un singolo file o un'intera cartella di documentazione in un PDF impaginato a dovere: copertina, indice con i numeri di pagina, intestazione, piè di pagina, carta intestata e segnalibri cliccabili.

È pensato sia per chi non ha mai scritto in Markdown sia per chi lo usa tutti i giorni. Chi inizia trova una barra di formattazione, finestre guidate e avvisi che spiegano cosa non va e lo correggono con un clic. Chi è già esperto trova file `.md` normali, una configurazione YAML, scorciatoie da tastiera e una riga di comando per le esportazioni automatiche.

> [!NOTE]
> BindMD è alla versione 0.x: tutto ciò che è descritto qui funziona, ma alcuni dettagli possono ancora cambiare da una release all'altra.

## Perché BindMD

Il Markdown è oggi la lingua comune dei testi scritti: ChatGPT, Claude, Gemini, Copilot e gran parte degli assistenti di IA rispondono in Markdown, e lo stesso vale per README, wiki e note tecniche. I file sono leggerissimi, si aprono ovunque e, una volta formattati, risultano puliti e facili da leggere. Il suo punto debole è sempre stato la stampa: trasformare dei file `.md` in un documento da consegnare di solito significa ricopiare tutto in Word o configurare strumenti da riga di comando. BindMD colma questa lacuna.

- **Documentazione senza modelli.** Una bozza scritta con l'IA o a mano è già strutturata; BindMD aggiunge copertina, indice, numeri di pagina e carta intestata, senza modelli Word né software di impaginazione.
- **Quello che si vede è quello che si stampa.** L'anteprima usa lo stesso convertitore, lo stesso foglio di stile e la stessa larghezza del testo del PDF.
- **Un file o cento.** Una singola nota diventa un PDF; una cartella di capitoli diventa un unico volume con un indice comune.
- **Niente da installare oltre a BindMD.** Pandoc, i font e il motore di stampa sono inclusi; Git non serve, nemmeno per le versioni lette dai tag Git.
- **Nessun disordine.** I file restano normali `.md`, leggibili su GitHub o in qualsiasi editor, e BindMD non aggiunge file al progetto se non gli viene chiesto.

## Download e installazione

**[⬇ Scarica BindMD per Windows](https://github.com/FMazz97/BindMD/releases/latest/download/BindMD-Setup.exe)** (ultima versione, 64 bit)

1. Scaricare l'installer con il link qui sopra. In alternativa, aprire la [pagina delle release](https://github.com/FMazz97/BindMD/releases), scorrere oltre le note dell'ultima release fino agli allegati (**Assets**) e scaricare `BindMD-Setup.exe`. Gli altri file servono agli aggiornamenti automatici e non vanno scaricati.
2. Avviarlo. L'installazione è per utente e non chiede i permessi di amministratore.
3. Scegliere le opzioni di integrazione con Windows (associazioni dei file, menu del tasto destro, PATH) e concludere.

Requisiti: Windows 10 o 11 a 64 bit. I dettagli, compreso l'avviso SmartScreen che compare con un installer non firmato, sono in [Installazione](docs/it/installazione.md).

## Funzioni in breve

| Area | Cosa fa |
| --- | --- |
| Editor | Nuovi file e progetti dalla schermata iniziale, file e cartelle recenti, schede, albero dei file, colori della sintassi, cerca e sostituisci, salvataggio automatico, annulla/rifai con l'elenco delle azioni, modifiche di altri programmi unite alle proprie |
| Barra di formattazione | Grassetto, corsivo, barrato, codice, blocchi di codice con linguaggio, citazioni e avvisi, elenchi puntati, numerati e di attività, tabelle con allineamento delle colonne, immagini, sezioni comprimibili, maiuscole/minuscole, rientro |
| Anteprima | Live, affiancata, scorrimento sincronizzato, caselle delle attività cliccabili, zoom, tema chiaro e scuro |
| PDF | Copertina con autore, versione e data (anche da Git), indice con numeri di pagina, intestazione e piè di pagina con segnaposto, logo e immagine nel piè di pagina, formato e margini, segnalibri del PDF, ultime pagine bilanciate |
| Progetti | Più progetti aperti insieme, ordine di stampa con il trascinamento, file esclusi dal PDF segnati nell'albero, zone di testo escluse dal PDF, impostazioni di stampa prese da un altro progetto |
| Controlli | Link e immagini mancanti, regole markdownlint con correzione in un clic, "Correggi tutto", formattazione automatica |
| Configurazione | `bindmd.yaml` oppure un blocco nascosto in testa a un file `.md`; titolo, versione e autore possono arrivare dai tag Git |
| Integrazione con Windows | "Apri con", menu del tasto destro su file e cartelle, comando `bindmd` nel terminale, aggiornamenti automatici |
| Lingue | Interfaccia in italiano e in inglese; tema chiaro, scuro o di sistema |

## Avvio rapido

1. Avviare BindMD e fare clic su **Apri cartella** (o **Apri file**), oppure trascinare una cartella o un file `.md` sulla finestra. Per partire da zero ci sono **Nuovo file** e **Nuovo progetto** nella schermata iniziale.
2. Scrivere a sinistra, guardare l'anteprima a destra.
3. Premere **Ctrl+P** per aprire il pannello Stampa, impostare titolo, copertina e intestazione, poi fare clic su **Genera PDF…**.

Prima volta con il Markdown? Conviene partire da [Markdown di base](docs/it/markdown-base.md): bastano dieci minuti per scrivere un documento ben strutturato.

## Documentazione

| Guida | Contenuto |
| --- | --- |
| [Installazione](docs/it/installazione.md) | Download, opzioni dell'installer, aggiornamenti, disinstallazione |
| [Primi passi](docs/it/primi-passi.md) | La finestra, file singoli e progetti, il primo PDF |
| [Markdown di base](docs/it/markdown-base.md) | La sintassi, con i pulsanti corrispondenti della barra di formattazione |
| [Editor e anteprima](docs/it/editor.md) | Albero, schede, barra di formattazione, immagini, tabelle, anteprima, ricerca |
| [Esportazione in PDF](docs/it/esportazione-pdf.md) | Pannello Stampa, ordine di stampa, intestazione e piè di pagina, carta intestata, anteprima di stampa |
| [Configurazione](docs/it/configurazione.md) | `bindmd.yaml`, il blocco `<!--bindmd`, tutte le chiavi spiegate |
| [Avvisi e formattazione](docs/it/avvisi.md) | Controllo dei link, markdownlint, Correggi, Spegni, Correggi tutto, Formatta |
| [Impostazioni dell'app](docs/it/impostazioni.md) | Tutte le opzioni della finestra Impostazioni |
| [Scorciatoie da tastiera](docs/it/scorciatoie.md) | Tutte le scorciatoie in una tabella |
| [Riga di comando](docs/it/riga-di-comando.md) | `bindmd` e `bindmd --export` |
| [Risoluzione dei problemi](docs/it/risoluzione-problemi.md) | Problemi frequenti e soluzioni |
| [Sviluppo](docs/it/sviluppo.md) | Compilazione dai sorgenti, struttura del repository, release |

## Compilare dai sorgenti

```text
git clone https://github.com/FMazz97/BindMD.git
cd BindMD
npm install
npm run fetch-resources
npm run dev
```

Serve Node.js 22.18 o successivo. Test, creazione dell'installer e procedura di release sono descritti in [Sviluppo](docs/it/sviluppo.md).

## Sviluppi previsti

In programma, senza un ordine fisso: un'estensione per VS Code, un pannello Git integrato (confronto, commit, sincronizzazione con GitHub o con una cartella di rete), la firma digitale dell'installer e una versione per Linux.

## Riconoscimenti e licenza

BindMD è distribuito con [licenza MIT](LICENSE).

Si appoggia a [Electron](https://www.electronjs.org/), [Pandoc](https://pandoc.org/) (GPL, incluso come programma separato con la sua licenza), [CodeMirror](https://codemirror.net/), [React](https://react.dev/), [markdownlint](https://github.com/DavidAnson/markdownlint), [pdf.js](https://mozilla.github.io/pdf.js/), [pdf-lib](https://pdf-lib.js.org/) e [isomorphic-git](https://isomorphic-git.org/). Font: Noto Sans, JetBrains Mono e Noto Color Emoji, tutti con licenza SIL Open Font License.
