# Esportazione in PDF

[← Torna al README](../../README-it.md) · [English](../en/pdf-export.md)

Ogni PDF nasce dal **pannello Stampa**: **Stampa…** nella barra degli strumenti, **Ctrl+P**, oppure doppio clic sul riepilogo del progetto nella barra laterale. Il pannello lavora sul progetto del file attivo; senza file aperti e con più progetti, BindMD chiede quale.

## Come nasce il PDF

```text
file .md ──► Pandoc ──► una pagina HTML ──► stampa Chromium ──► numeri di pagina ──► intestazione/piè ──► PDF
                         (copertina, indice,   (bozza)             nell'indice          e segnalibri
                          documenti)
```

1. Ogni file viene convertito da Pandoc, con lo stesso filtro dell'anteprima.
2. Copertina, indice e documenti vengono uniti in un'unica pagina HTML, con i font incorporati (Noto Sans, JetBrains Mono, Noto Color Emoji).
3. Una prima stampa misura in quale pagina cade ogni titolo; i numeri vengono scritti nell'indice e il PDF viene stampato di nuovo.
4. Intestazione e piè di pagina vengono disegnati su ogni pagina, poi si aggiungono i segnalibri del PDF.

Regole di impaginazione applicate in automatico:

- ogni file, e ogni ulteriore titolo di primo livello (`#`) dentro un file, inizia su una pagina nuova;
- un titolo non resta mai da solo in fondo a una pagina, e la frase che introduce un elenco o una tabella resta con essi;
- tabelle, blocchi di codice, elenchi, citazioni, avvisi e immagini restano su una pagina sola; solo i blocchi più alti del 40% della pagina possono essere spezzati, e una tabella spezzata ripete la riga dei titoli;
- quando l'ultima pagina di un capitolo conterrebbe poche righe, la pagina precedente viene interrotta un po' prima, così le due pagine risultano più bilanciate;
- le sezioni comprimibili (`<details>`) vengono stampate aperte.

## Il pannello Stampa

Il pannello ha cinque pagine sulla sinistra. Le modifiche valgono subito per **Anteprima di stampa** e **Genera PDF…**, anche senza salvarle.

### Documento

| Campo | Note |
| --- | --- |
| Titolo | Vuoto = primo `# titolo` del file principale (o del file), altrimenti il nome della cartella. Sotto il campo è indicata la provenienza |
| Sottotitolo | In copertina; vuoto = nessuno |
| Autore | In copertina; più autori separati da `;`. Vuoto = da Git (vedi sotto) |
| Versione | Vuoto = ultimo tag Git, se **Usa l'ultimo tag Git quando la versione è vuota** è attivo |
| Data | Testo libero, scritto così com'è (`2026-12-15`, `Dicembre 2026`). Vuota = automatica, con **Data automatica quando la data è vuota** (attiva di serie) e una tra **Oggi (quando si genera il PDF)** e **Giorno dell'ultimo tag Git** (oggi se non ci sono tag), nella forma `AAAA-MM-GG`; con la data automatica spenta e il campo vuoto, nessuna data. Sotto il campo: la data che verrà usata e da dove arriva |
| Data in copertina | Mostra la data in copertina; `{date}` in intestazione e piè di pagina usa comunque la stessa data |
| Lingua del documento | Lingua dell'app, italiano o inglese: titoli predefiniti dell'indice e degli avvisi |
| Nome del PDF | Vuoto = `<Titolo>_<Versione>.pdf`; il nome risultante compare sotto il campo |
| Spazi del nome sostituiti da _ | Spenta di serie. I caratteri non ammessi nei nomi dei file (`\ / : * ? " < > \|`) diventano sempre `_` |
| Cartella del PDF | Relativa alla radice del progetto, creata se manca; vuota = radice |

**Titolo, versione e autore da Git.** Se la cartella è un repository Git, BindMD lo legge direttamente (Git non deve essere installato):

- versione = l'ultimo tag raggiungibile dal commit corrente;
- autore = chi ha creato quel tag (tag annotato) o l'autore del suo commit (tag semplice);
- con **Tutti gli autori da quel tag indietro, in ordine alfabetico**, tutti gli autori dei commit fino a quel tag, separati da `;`;
- data (con **Giorno dell'ultimo tag Git**) = quando è stato creato quel tag (tag annotato) o la data del suo commit (tag semplice).

Senza tag, versione e autore restano vuoti. Vale sempre il valore scritto nel campo: finché autore, versione o data sono compilati a mano, le loro caselle per Git sono grigie.

### File e ordine di stampa

Non disponibile per un file singolo. L'albero elenca cartelle e file nell'ordine di stampa:

- la casella di un file lo include o lo esclude; quella di una cartella agisce su tutto il contenuto (con un trattino e un conteggio come "2 / 3" quando è inclusa in parte);
- un file o una cartella intera si **trascinano** tra gli elementi della stessa cartella; una linea blu indica dove andranno;
- **Ordine predefinito** torna all'ordine naturale.

Con l'ordine naturale vengono salvati solo i file esclusi (`exclude`); altrimenti l'elenco completo (`files`). I pattern scritti a mano nella configurazione vengono sostituiti quando si cambia l'elenco qui, e il pannello lo dice prima.

### Pagina

- **Formato**: A3, A4, A5, Letter, Legal. **Orientamento**: verticale o orizzontale.
- **Margini**: sopra, sotto, sinistra, destra, in `mm`, `cm`, `in` o `pt`. Con un logo o un'immagine nel piè di pagina il testo se ne tiene lontano da solo.
- **Copertina** e **Indice**, con il titolo e i livelli di titolo da includere (1–6, di serie 3).
- **Colori nel codice**: spento = tutto il codice in un solo colore scuro, utile per la stampa in bianco e nero.
- **Zone escluse dal PDF**: i nomi dei marcatori di inizio e fine (di serie `START_no_print_zone` / `STOP_no_print_zone`).

### Intestazione e piè di pagina

**Intestazione** (dalla pagina 2): testo a sinistra (di serie `{title}`), testo a destra (di serie `{section}`), **Logo** al centro (su tutte le pagine, compresa la prima).

**Piè di pagina**: posizione del numero di pagina (sinistra, centro, destra, nessuno) e suo formato (di serie `{page} / {pages}`; esempi cliccabili come `Pagina {page} di {pages}`), immagine e sua posizione, testi a sinistra, al centro e a destra.

Sotto ogni testo, **Risultato:** mostra come apparirà. Una posizione occupata dal numero di pagina o dall'immagine non può contenere un testo: il campo è grigio. Se una configurazione scritta a mano crea una sovrapposizione, il pannello la mostra in rosso e blocca anteprima e PDF finché non viene corretta.

**Segnaposto**, utilizzabili in qualsiasi testo di intestazione e piè di pagina, anche più di uno nello stesso testo:

| Segnaposto | Sostituito da |
| --- | --- |
| `{title}` | Titolo |
| `{subtitle}` | Sottotitolo |
| `{author}` | Autore |
| `{version}` | Versione |
| `{date}` | Data del documento (campo **Data** della pagina Documento) |
| `{section}` | Capitolo corrente (il titolo di primo livello in corso); vuoto quando ripeterebbe il titolo |
| `{page}` | Numero della pagina |
| `{pages}` | Pagine totali |

### Avvisi

Marcatori che spengono gli avvisi e regole markdownlint del progetto. Vedi [Avvisi e formattazione](avvisi.md#regole-del-progetto).

## Carta intestata: logo e immagine nel piè di pagina

Il modo più semplice: creare una cartella `bindmd` nella radice del progetto e metterci dentro

- `header.svg` (oppure `.png`, `.jpg`): il logo al centro dell'intestazione;
- `footer.svg` (oppure `.png`, `.jpg`): l'immagine del piè di pagina.

Vengono usati in automatico quando i campi **Logo** e **Immagine** sono vuoti. In alternativa quei campi accettano un percorso relativo al file di configurazione, un percorso assoluto o di rete.

La fascia dell'intestazione cresce con il logo fino al 10% dell'altezza del foglio (29,7 mm in A4 verticale); un logo più grande viene ridotto. La stessa regola vale per l'immagine del piè di pagina. Il margine del testo aumenta quando serve, così il testo non finisce mai sotto intestazione o piè di pagina.

## Anteprima di stampa e salvataggio

- **Anteprima di stampa** genera il PDF completo e lo mostra sopra la finestra, con contatore di pagina e zoom (Ctrl+rotella, Ctrl++ / Ctrl+- / Ctrl+0). **Salva PDF…** salva esattamente quel PDF senza rigenerarlo; **Esc** o **Chiudi** tornano al pannello.
- **Genera PDF…** chiede dove salvare (nella cartella del PDF, con il nome proposto), mostra l'avanzamento e termina con **Apri** e **Mostra nella cartella**.

I file aperti con modifiche non salvate vengono prima salvati o scartati (la solita finestra), perché il PDF si genera dai file su disco. Se un file del progetto contiene ancora dei segni di conflitto, BindMD chiede conferma (**Genera comunque**), perché verrebbero stampate tutte e due le versioni (vedi [Editor e anteprima](editor.md#file-modificati-da-altri-programmi)). Se il PDF è aperto in un altro programma, BindMD lo segnala: basta chiudere il lettore e riprovare.

## Salvare le impostazioni di stampa

In basso a sinistra nel pannello:

- **Salva impostazioni** scrive le impostazioni nella configurazione del progetto. La prima volta BindMD chiede dove: `bindmd.yaml` nella radice, oppure un blocco in testa al file principale. Un file singolo usa sempre il proprio blocco.
- **Tutte le impostazioni** (predefinita) scrive tutte le chiavi, anche quelle ai valori predefiniti, così il PDF viene uguale su qualsiasi computer. **Solo quelle diverse dall'app** scrive solo i valori cambiati e toglie gli altri.
- Sotto compare la fonte in uso ("Salvate in: bindmd.yaml"), con **Sposta in README.md** / **Sposta in bindmd.yaml** per spostare le impostazioni da un posto all'altro, commenti compresi.
- I commenti scritti accanto a ogni chiave seguono la lingua del documento; quelli che BindMD aveva scritto nell'altra lingua vengono tradotti, quelli scritti a mano restano come sono.
- I file aperti toccati dal salvataggio prendono il nuovo testo come una modifica normale: **Ctrl+Z** nell'editor riporta il testo di prima ("Impostazioni di stampa").

## Impostazioni di un altro progetto

**Usa le impostazioni di un altro progetto…**, in alto nel pannello, prende le impostazioni di stampa di un altro progetto, così più documenti possono avere lo stesso aspetto (carta intestata, margini, intestazione e piè di pagina). Accetta il `bindmd.yaml` della cartella di un progetto, un altro file `.yaml`, oppure un file `.md` con un blocco `<!--bindmd`.

I valori riempiono il pannello, con i percorsi di logo e immagini adattati al progetto corrente; titolo, sottotitolo, autore, versione, data, nome del PDF e file restano quelli del documento corrente. Non viene scritto nulla: il pannello mostra "da …, non salvate", e le impostazioni arrivano nel progetto corrente solo con **Salva impostazioni**. L'altro progetto non viene mai modificato.

Chiudendo il pannello con modifiche non salvate (Esc, clic fuori, ×) viene chiesta conferma. Tutti i dettagli sulla configurazione sono in [Configurazione](configurazione.md).

---

Indietro: [Editor e anteprima](editor.md) · Avanti: [Configurazione](configurazione.md)
