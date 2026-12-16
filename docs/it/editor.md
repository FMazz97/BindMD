# Editor e anteprima

[← Torna al README](../../README-it.md) · [English](../en/editor.md)

## Albero dei file

La barra laterale ha una sezione per ogni progetto o file aperto: in alto un riepilogo (resta visibile mentre l'albero scorre), sotto l'albero. Con più sezioni, una barretta blu segna quella del file attivo.

**Cosa si apre.** `.md`, `.txt`, le immagini utilizzabili nei documenti (`.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.webp`) e i file YAML (`.yaml`, `.yml`). Gli altri file sono nascosti; **Impostazioni › Albero dei file** può mostrarli in grigio (non si aprono). Le cartelle senza nulla che BindMD sappia aprire compaiono in grigio.

**Cosa va nel PDF.** I documenti esclusi dal PDF hanno in fondo alla riga una stampante barrata, sempre visibile; quelli nel PDF mostrano la stampante solo al passaggio del mouse e sulla riga selezionata. È solo un segno: i file del PDF si scelgono nel pannello Stampa (vedi [Esportazione in PDF](esportazione-pdf.md#file-e-ordine-di-stampa)). `bindmd.yaml` e `.markdownlint.yaml` hanno l'icona dell'ingranaggio.

**Mouse e tastiera.**

| Azione | Risultato |
| --- | --- |
| Clic su un file | Lo apre in una scheda, la tastiera resta nell'albero |
| Doppio clic o Invio | Lo apre e porta la tastiera nell'editor |
| Frecce | Spostamento nell'albero; destra/sinistra aprono e chiudono le cartelle |
| F2 | Rinomina il file o la cartella selezionati |
| Tasto Menu o Shift+F10 | Apre il menu contestuale della riga selezionata |
| Mouse su una cartella, o cartella selezionata mentre l'albero ha la tastiera | Pulsanti **Nuovo file**, **Nuova cartella**, **Rinomina** (solo **Rinomina** su un file) |
| Mouse sul riepilogo del progetto | **Nuovo file in radice**, **Nuova cartella in radice**, **×** per chiudere |
| Doppio clic sul riepilogo | Apre il pannello Stampa sulla pagina Documento |
| Clic destro | Nuovo file, Nuova cartella, Rinomina, Elimina (nel cestino), Mostra nella cartella, Espandi tutto, Comprimi tutto |

Un nuovo file può essere solo `.md`, `.txt` o `.yaml`/`.yml`; senza estensione viene aggiunto `.md`. Nessuna operazione può uscire dalla cartella aperta. Quando una finestra si chiude (rinomina, conferma, impostazioni…), la tastiera torna dov'era, così frecce e F2 continuano a funzionare nell'albero.

**Larghezza dell'albero.** La barra tra albero ed editor si trascina, ma non oltre la larghezza del pulsante **Apri la cartella come progetto**. Le righe del riepilogo del progetto troppo lunghe (più fonti di impostazioni, nomi di file lunghi) finiscono con "…": passandoci sopra con il mouse compaiono per intero.

Albero e impostazioni si aggiornano da soli quando i file cambiano sul disco; cosa succede ai file aperti è descritto in [File modificati da altri programmi](#file-modificati-da-altri-programmi).

## Schede

- Un pallino sulla scheda (e nel titolo della finestra) segnala le modifiche non salvate.
- **Ctrl+Tab** / **Ctrl+Shift+Tab**: scheda successiva / precedente. **Ctrl+W** o clic centrale: chiusura.
- Le schede si trascinano per cambiarne l'ordine; la rotella del mouse sulla barra delle schede la fa scorrere.
- Clic destro: **Chiudi**, **Chiudi le altre**, **Chiudi tutto**, **Apri come file singolo** (per i file di un progetto).
- Due schede con lo stesso nome mostrano, in grigio, il progetto o la cartella di appartenenza.

Le **immagini** si aprono in una scheda di sola visualizzazione. Gli **SVG** si aprono come testo nell'editor, con il disegno in anteprima aggiornato mentre si scrive, su una scacchiera che mostra le parti trasparenti. I file **YAML** si aprono a tutta larghezza, con i colori e senza anteprima.

## Salvataggio

- **Ctrl+S** o **Salva** salvano la scheda attiva.
- La freccina accanto a **Salva**, attiva quando un file aperto ha modifiche, salva più file insieme: **Progetto “…”** (i file modificati del progetto del file attivo; **File singolo “…”** per un file aperto da solo) oppure **Tutti i file aperti**, ognuno con quanti file verrebbero salvati. Scendendo nel menu restano evidenziate anche le voci sopra; l'ultima riga dice quanti file verranno salvati.
- **Impostazioni › Editor e anteprima › Salvataggio automatico** salva un secondo dopo l'ultima modifica (spento di serie).
- Il fine riga (LF o CRLF) e il BOM di ogni file restano com'erano.

## Annulla e rifai

Ogni file ha la sua cronologia: **Ctrl+Z** o **Annulla** annullano, **Ctrl+Y**, **Ctrl+Shift+Z** o **Rifai** rifanno.

Le freccine accanto ad **Annulla** e **Rifai** elencano le azioni con un nome, la prossima in alto: "Digitazione “…”" con il testo scritto, "A capo", "Incolla “…”", "Taglia", "Eliminazione", "Aumenta rientro", "Sostituzione", "Avviso corretto", "Casella spuntata in anteprima", "Formatta documento", il nome del pulsante di formattazione usato ("Grassetto", "Tabella", "Allineamento colonna"…), e "Caricato dal disco", "Unione con il disco" o "Impostazioni di stampa" per le modifiche che arrivano da fuori dall'editor. Scendendo nel menu restano evidenziate la voce sotto il mouse e tutte quelle sopra, che vengono annullate insieme; l'ultima riga dice quante ("Annulla 3 azioni").

La scrittura senza pause conta come un'azione sola. La cronologia tiene circa le ultime 100 azioni di ogni file e si perde chiudendo la scheda.

## File modificati da altri programmi

BindMD osserva le cartelle aperte, quindi si accorge subito delle modifiche fatte da altri programmi (un altro editor, una cartella sincronizzata, Git).

**File senza modifiche non salvate.** Viene ricaricato senza domande, ma non in silenzio: un messaggio arancione dice che il file è stato modificato da un altro programma ed elenca le righe arrivate, con **Mostra** per andare alla prima. Quelle righe restano evidenziate in giallo finché non si scrive nel file; passandoci sopra con il mouse si legge quando sono cambiate. Vengono sostituite solo le righe diverse, quindi cursore e scorrimento restano dove sono, e **Ctrl+Z** torna al testo di prima ("Caricato dal disco").

**File con modifiche non salvate.** Un messaggio chiede cosa fare; è arancione quando le due versioni si possono unire, rosso quando l'unione lascerebbe dei conflitti:

| Scelta | Risultato |
| --- | --- |
| **Unisci** | Le modifiche sul disco e quelle nell'editor toccano righe diverse: si tengono tutte e due, come fa Git. Il file resta da salvare; **Ctrl+Z** annulla l'unione |
| **Unisci segnando i conflitti (N)** | Come **Unisci**, ma dove tutti e due hanno cambiato le stesse righe scrive entrambe le versioni tra i segni di conflitto (vedi sotto) |
| **Carica dal disco** | Vince la versione sul disco: le modifiche nell'editor si perdono |
| **Mantieni le mie modifiche** | Vince l'editor: salvando si sovrascrive la versione sul disco |
| **Salva con nome…** | Salva il testo dell'editor in un altro file (proposto: `nome (mie modifiche).md`, accanto all'originale) e carica qui la versione sul disco: si tengono tutte e due |

Finché non si sceglie, quel file non viene salvato in automatico, così la versione dell'altro programma non viene mai sovrascritta senza una decisione. Con il **Salvataggio automatico** acceso e modifiche che si uniscono senza conflitti, BindMD unisce, salva e lo segnala con un messaggio arancione, senza chiedere.

**Segni di conflitto.** Un conflitto si presenta così:

```text
<<<<<<< Mie modifiche
le righe come scritte in BindMD
=======
le righe come scritte dall'altro programma
>>>>>>> Versione sul disco
```

Nell'editor le righe dei segni sono grigie, quelle dell'editor verdi e quelle del disco blu. Basta tenere le righe giuste e cancellare i segni. Ogni conflitto rimasto è un avviso rosso; **Salva** e **Ctrl+S** chiedono conferma (**Salva comunque**) finché restano dei segni, e **Genera PDF…** fa lo stesso se un file del progetto ne contiene ancora, perché nella stampa finirebbero tutte e due le versioni.

Un file eliminato da fuori resta aperto e segnato come modificato, così lo si può salvare di nuovo. Le impostazioni scritte da BindMD stesso (**Salva impostazioni**, **Sposta in…**, **Allinea**) non contano come modifiche esterne: i file aperti prendono il nuovo testo come una modifica normale, che **Ctrl+Z** annulla.

## Messaggi

I messaggi compaiono in basso a destra; il colore dice quanto sono importanti. Quelli blu (informazioni) e verdi (operazione riuscita: PDF generato, impostazioni salvate) spariscono da soli dopo qualche secondo. Quelli arancioni (avvisi, come un file modificato da un altro programma) e rossi (errori, conflitti da risolvere) restano finché non si fa clic su **Chiudi** o su un altro pulsante. Un messaggio nuovo sullo stesso argomento sostituisce il vecchio.

## Barra di formattazione

I pulsanti scrivono Markdown nell'editor; non prendono il focus della tastiera, quindi la selezione resta. Tutti i pulsanti hanno la stessa larghezza. Quando l'editor si stringe, il rientro e **Formatta** passano su una seconda riga, poi anche i pulsanti degli elenchi; la seconda riga parte sotto **B**. La prima riga, da **B** a **Sezione comprimibile**, non va mai a capo e fissa la larghezza minima dell'editor.

La freccia all'estrema sinistra della barra nasconde l'editor (vedi [Nascondere un lato](#anteprima-live)).

| Pulsante | Cosa fa |
| --- | --- |
| **B** / _I_ / ~~S~~ | Grassetto `**…**` / corsivo `_…_` / barrato `~~…~~` attorno alla selezione; senza selezione, la coppia con il cursore in mezzo; li toglie se ci sono già |
| Codice | `` `…` `` attorno alla selezione, oppure la coppia con il cursore in mezzo |
| Blocco di codice | Un blocco con il linguaggio scelto da un menu (`~~~` se la selezione contiene già ` ``` `); dentro un blocco esistente, ne cambia il linguaggio |
| Aa | tutto minuscolo, TUTTO MAIUSCOLO, Prima iniziale maiuscola, Iniziali Maiuscole; sulla selezione o sulla parola al cursore |
| Citazione o avviso | Citazione `>`, oppure avviso Nota / Suggerimento / Importante / Avvertenza / Attenzione; dentro un avviso, ne cambia il tipo |
| Tabella | Menu: **Nuova tabella** (due colonne, vedi sotto) e allineamento della colonna del cursore |
| Immagine… | Apre la finestra delle immagini (vedi sotto) |
| Sezione comprimibile | Mette le righe selezionate dentro `<details>` con un titolo |
| Elenco puntato / numerato | Converte l'elenco in quel tipo (vedi sotto) |
| Elenco di attività | Menu: **Puntato** (`- [ ]`) o **Numerato** (`1. [ ]`); converte l'elenco come gli altri pulsanti degli elenchi |
| Riduci / Aumenta rientro | Come Shift+Tab / Tab, su tutte le righe selezionate |
| Formatta | Riordina l'intero documento (Alt+Shift+F, vedi [Avvisi e formattazione](avvisi.md#formattazione-automatica)) |

**Pulsanti degli elenchi.** Agiscono sulle righe selezionate oppure, con il solo cursore su una voce, su tutto l'elenco in cui si trova. Tutte le voci, a ogni livello, prendono il nuovo segno; la numerazione riparte da 1 a ogni livello; le caselle mantengono il loro stato tra attività puntate e numerate; le sotto-voci si spostano con la loro voce, così restano annidate; le righe semplici diventano voci. Se il blocco è già tutto di quel tipo, i segni vengono tolti e le righe restano dove sono.

**Scrivere attorno a una selezione.** Con del testo selezionato, `*` `_` `` ` `` `~` `[` `(` `{` `"` `'` `<` vengono scritti prima e dopo invece di sostituirlo; la selezione resta, così `*` due volte dà il grassetto.

**Coppie mentre si scrive.** Senza selezione i segni vengono scritti in coppia, con il cursore in mezzo:

- `(` `[` `{` `<` sempre; `"` `'` `` ` `` solo dove possono aprire, cioè dopo uno spazio, un segno di punteggiatura o a inizio riga, mai subito dopo una lettera, così l'apostrofo di "l'anno" o "po'" resta da solo;
- anche `*` e `_`: `*` dà `*|*`, un secondo `*` dà `**|**` (grassetto); lo stesso con `_`;
- `~` dà subito `~~|~~` (barrato), perché il Markdown barra solo `~~testo~~`.

Digitando il segno di chiusura dopo il testo si passa sopra quello già scritto, così `**Nota:**` si scrive di seguito. In una coppia vuota Backspace la toglie e lo spazio toglie il segno di chiusura, così `*` seguito da uno spazio resta una voce di elenco e `2 * 3` resta com'è. Tre backtick o tre tilde a inizio riga danno ancora un blocco di codice. Nessuna coppia subito dopo o prima di una lettera o una cifra (`nome_file`, `2*3`), né dentro il codice.

Su Windows, con una tastiera senza i tasti `~` o `` ` `` (come quella italiana), i suggerimenti di **Barrato** e **Codice** indicano anche il codice Alt per scriverli con il tastierino numerico.

### Tabelle

**Tabella › Nuova tabella** inserisce la riga dei titoli, la riga di separazione e una riga, con il cursore nel primo titolo. Le celle vuote mostrano un suggerimento in grigio ("Titolo 1", "Testo") che sparisce al primo carattere.

| Tasto | Dentro una tabella |
| --- | --- |
| Tab / Shift+Tab | Cella successiva / precedente, con il testo selezionato per scriverci sopra; Tab nell'ultima cella aggiunge una riga |
| Invio | Nuova riga vuota sotto |
| Invio su una riga vuota | Esce dalla tabella |
| Spazio dopo l'ultima `\|` della riga dei titoli | Aggiunge una colonna a tutte le righe |

Le altre voci del menu **Tabella** impostano l'allineamento della colonna dove si trova il cursore, nella riga di separazione: **Colonna senza allineamento** `---`, **Colonna allineata a sinistra** `:---`, **Colonna centrata** `:---:`, **Colonna allineata a destra** `---:`. Fuori da una tabella sono disattivate.

### Immagini

Il pulsante **Immagine…** apre una finestra; con il cursore su un'immagine esistente la modifica, con i valori già compilati.

| Campo | Significato |
| --- | --- |
| File | **Sfoglia…** parte dalla cartella del documento e scrive un percorso relativo; va bene anche un indirizzo web (`https://…`) |
| Testo alternativo (alt) | Descrive l'immagine; compare al suo posto se manca |
| Didascalia | Testo piccolo e grigio sotto l'immagine, in anteprima e nel PDF |
| Posizione | Sinistra, Centro, Destra |
| Larghezza / Altezza | In px, oppure larghezza in % del testo; vuote = dimensione originale, ridotta se più larga della pagina; con una sola misura le proporzioni restano |

La finestra mostra le dimensioni originali dell'immagine e il testo esatto che scriverà. Senza misure, didascalia e allineamento scrive Markdown semplice (`![alt](file)`, con il percorso tra `<…>` se contiene spazi o parentesi: `![alt](<mia immagine.png>)`); altrimenti l'HTML che capisce anche GitHub.

Un'immagine fuori dalla cartella del progetto non si vede in anteprima e non viaggerebbe insieme ai documenti: la finestra lo dice e propone di copiarla accanto al documento (mai sopra un file esistente).

## Anteprima live

L'anteprima converte il file attivo con lo stesso convertitore e lo stesso foglio di stile del PDF, 300 ms dopo l'ultimo tasto, anche prima del salvataggio. La sua colonna di testo è larga quanto il testo della pagina PDF, quindi le righe vanno a capo sulle stesse parole.

- **Zoom**: automatico di serie (50–125%, secondo lo spazio). I pulsanti −/+ vanno dal 50% al 200%; un clic sulla percentuale torna all'automatico. Funzionano anche Ctrl+rotella, Ctrl++ / Ctrl+- e Ctrl+0.
- **Scorrimento sincronizzato**: la riga a un quarto dall'alto dell'editor corrisponde allo stesso punto dell'anteprima, e viceversa. Si può spegnere nelle impostazioni.
- Le **caselle delle attività** sono cliccabili e cambiano il testo.
- I **link** verso altri file del progetto li aprono in una scheda, al titolo indicato dopo `#`.
- Le **sezioni comprimibili** si aprono e si chiudono.
- Clic destro sul testo selezionato nell'anteprima: **Copia**.

L'anteprima segue il tema chiaro o scuro; il PDF è sempre chiaro. Le zone escluse dal PDF non vengono mostrate.

**Nascondere un lato.** La freccia all'estrema sinistra della barra di formattazione nasconde l'editor; la freccia in alto a destra nell'anteprima, dopo lo zoom, nasconde l'anteprima. Lo stesso succede trascinando la barra di separazione oltre la larghezza minima. Il lato nascosto diventa una barra sottile: un clic lo riapre. Il punto di lettura resta: i due lati tornano sullo stesso punto del documento, e scorrendo l'anteprima mentre l'editor è nascosto si sposta il punto in cui l'editor si riaprirà. I `.txt` partono con l'anteprima nascosta.

## Cerca e sostituisci

**Ctrl+F** apre il pannello di ricerca, **Ctrl+H** lo apre con il cursore sul campo di sostituzione. Opzioni: maiuscole/minuscole, parola intera, espressione regolare; pulsanti per sostituire e sostituire tutto.

## Link nell'editor

Passando col mouse su un link compare "Apri il link (Ctrl + clic)". **Ctrl+clic** apre i file del progetto in una scheda (al titolo dopo `#`) e gli indirizzi web nel browser. Le righe lunghe vanno a capo sotto il proprio testo, mantenendo rientro, `>` e segni degli elenchi.

## Dimensione del carattere dell'editor

Nell'editor Ctrl+rotella e Ctrl++ / Ctrl+- cambiano la dimensione del carattere da 10 a 24 px; Ctrl+0 torna a 13 px. La dimensione viene ricordata e si imposta anche in **Impostazioni › Generale**.

---

Indietro: [Markdown di base](markdown-base.md) · Avanti: [Esportazione in PDF](esportazione-pdf.md)
