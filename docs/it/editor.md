# Editor e anteprima

[← Torna al README](../../README-it.md) · [English](../en/editor.md)

## Albero dei file

La barra laterale ha una sezione per ogni progetto o file aperto: in alto un riepilogo (resta visibile mentre l'albero scorre), sotto l'albero. Con più sezioni, una barretta blu segna quella del file attivo.

**Cosa si apre.** `.md`, `.txt`, le immagini utilizzabili nei documenti (`.png`, `.jpg`, `.jpeg`, `.svg`, `.gif`, `.webp`) e i file YAML (`.yaml`, `.yml`). Gli altri file sono nascosti; **Impostazioni › Albero dei file** può mostrarli in grigio (non si aprono). Le cartelle senza nulla che BindMD sappia aprire compaiono in grigio.

**Mouse e tastiera.**

| Azione | Risultato |
| --- | --- |
| Clic su un file | Lo apre in una scheda, la tastiera resta nell'albero |
| Doppio clic o Invio | Lo apre e porta la tastiera nell'editor |
| Frecce | Spostamento nell'albero; destra/sinistra aprono e chiudono le cartelle |
| F2 | Rinomina il file o la cartella selezionati |
| Mouse su una cartella | Pulsanti **Nuovo file**, **Nuova cartella**, **Rinomina** |
| Mouse sul riepilogo del progetto | **Nuovo file in radice**, **Nuova cartella in radice**, **×** per chiudere |
| Doppio clic sul riepilogo | Apre il pannello Stampa sulla pagina Documento |
| Clic destro | Nuovo file, Nuova cartella, Rinomina, Elimina (nel cestino), Mostra nella cartella, Espandi tutto, Comprimi tutto |

Un nuovo file può essere solo `.md`, `.txt` o `.yaml`/`.yml`; senza estensione viene aggiunto `.md`. Nessuna operazione può uscire dalla cartella aperta.

**File modificati fuori da BindMD.** Albero e impostazioni si aggiornano da soli. Un file aperto senza modifiche viene ricaricato; un file con modifiche non salvate mostra un messaggio con **Carica dal disco** o **Mantieni le mie modifiche**. Un file eliminato da fuori resta aperto e segnato come modificato, così lo si può salvare di nuovo.

## Schede

- Un pallino sulla scheda (e nel titolo della finestra) segnala le modifiche non salvate.
- **Ctrl+Tab** / **Ctrl+Shift+Tab**: scheda successiva / precedente. **Ctrl+W** o clic centrale: chiusura.
- Le schede si trascinano per cambiarne l'ordine; la rotella del mouse sulla barra delle schede la fa scorrere.
- Clic destro: **Chiudi**, **Chiudi le altre**, **Chiudi tutto**, **Apri come file singolo** (per i file di un progetto).
- Due schede con lo stesso nome mostrano, in grigio, il progetto o la cartella di appartenenza.

Le **immagini** si aprono in una scheda di sola visualizzazione. Gli **SVG** si aprono come testo nell'editor, con il disegno in anteprima aggiornato mentre si scrive, su una scacchiera che mostra le parti trasparenti. I file **YAML** si aprono a tutta larghezza, con i colori e senza anteprima.

## Salvataggio

- **Ctrl+S** o **Salva** salvano la scheda attiva.
- **Impostazioni › Editor e anteprima › Salvataggio automatico** salva un secondo dopo l'ultima modifica (spento di serie).
- Il fine riga (LF o CRLF) e il BOM di ogni file restano com'erano.
- Ogni file ha la sua cronologia: **Ctrl+Z** annulla, **Ctrl+Y** o **Ctrl+Shift+Z** rifanno.

## Barra di formattazione

I pulsanti scrivono Markdown nell'editor; non prendono il focus della tastiera, quindi la selezione resta. Con l'editor stretto, il rientro e **Formatta** passano su una seconda riga.

| Pulsante | Cosa fa |
| --- | --- |
| **B** / _I_ | Grassetto `**…**` / corsivo `_…_` attorno alla selezione; senza selezione, la coppia con il cursore in mezzo; li toglie se ci sono già |
| Codice | `` `…` `` attorno alla selezione, oppure la coppia con il cursore in mezzo |
| Blocco di codice | Un blocco con il linguaggio scelto da un menu (`~~~` se la selezione contiene già ` ``` `); dentro un blocco esistente, ne cambia il linguaggio |
| Aa | tutto minuscolo, TUTTO MAIUSCOLO, Prima iniziale maiuscola, Iniziali Maiuscole; sulla selezione o sulla parola al cursore |
| Citazione o avviso | Citazione `>`, oppure avviso Nota / Suggerimento / Importante / Avvertenza / Attenzione; dentro un avviso, ne cambia il tipo |
| Tabella | Inserisce una tabella a due colonne (vedi sotto) |
| Immagine… | Apre la finestra delle immagini (vedi sotto) |
| Elenco puntato / numerato / di attività | Trasforma le righe selezionate in quell'elenco, o di nuovo in righe semplici |
| Sezione comprimibile | Mette le righe selezionate dentro `<details>` con un titolo |
| Riduci / Aumenta rientro | Come Shift+Tab / Tab, su tutte le righe selezionate |
| Formatta | Riordina l'intero documento (Alt+Shift+F, vedi [Avvisi e formattazione](avvisi.md#formattazione-automatica)) |

**Scrivere attorno a una selezione.** Con del testo selezionato, `*` `_` `` ` `` `[` `(` `{` `"` `<` vengono scritti prima e dopo invece di sostituirlo. Senza selezione, `(` `[` `{` `"` `<` scrivono anche il segno di chiusura; Backspace subito dopo li toglie entrambi. L'apostrofo non viene raddoppiato, perché in italiano è frequente.

### Tabelle

Il pulsante **Tabella** inserisce la riga dei titoli, la riga di separazione e una riga, con il cursore nel primo titolo. Le celle vuote mostrano un suggerimento in grigio ("Titolo 1", "Testo") che sparisce al primo carattere.

| Tasto | Dentro una tabella |
| --- | --- |
| Tab / Shift+Tab | Cella successiva / precedente, con il testo selezionato per scriverci sopra; Tab nell'ultima cella aggiunge una riga |
| Invio | Nuova riga vuota sotto |
| Invio su una riga vuota | Esce dalla tabella |
| Spazio dopo l'ultima `\|` della riga dei titoli | Aggiunge una colonna a tutte le righe |

### Immagini

Il pulsante **Immagine…** apre una finestra; con il cursore su un'immagine esistente la modifica, con i valori già compilati.

| Campo | Significato |
| --- | --- |
| File | **Sfoglia…** parte dalla cartella del documento e scrive un percorso relativo; va bene anche un indirizzo web (`https://…`) |
| Testo alternativo (alt) | Descrive l'immagine; compare al suo posto se manca |
| Didascalia | Testo piccolo e grigio sotto l'immagine, in anteprima e nel PDF |
| Posizione | Sinistra, Centro, Destra |
| Larghezza / Altezza | In px, oppure larghezza in % del testo; vuote = dimensione originale, ridotta se più larga della pagina; con una sola misura le proporzioni restano |

La finestra mostra le dimensioni originali dell'immagine e il testo esatto che scriverà. Senza misure, didascalia e allineamento scrive Markdown semplice (`![alt](file)`); altrimenti l'HTML che capisce anche GitHub.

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

**Nascondere un lato.** I due piccoli pulsanti a freccia in cima alla barra di separazione nascondono l'editor o l'anteprima; lo stesso succede trascinando la barra oltre la larghezza minima. Il lato nascosto diventa una barra sottile: un clic lo riapre. I `.txt` partono con l'anteprima nascosta.

## Cerca e sostituisci

**Ctrl+F** apre il pannello di ricerca, **Ctrl+H** lo apre con il cursore sul campo di sostituzione. Opzioni: maiuscole/minuscole, parola intera, espressione regolare; pulsanti per sostituire e sostituire tutto.

## Link nell'editor

Passando col mouse su un link compare "Apri il link (Ctrl + clic)". **Ctrl+clic** apre i file del progetto in una scheda (al titolo dopo `#`) e gli indirizzi web nel browser. Le righe lunghe vanno a capo sotto il proprio testo, mantenendo rientro, `>` e segni degli elenchi.

## Dimensione del carattere dell'editor

Nell'editor Ctrl+rotella e Ctrl++ / Ctrl+- cambiano la dimensione del carattere da 10 a 24 px; Ctrl+0 torna a 13 px. La dimensione viene ricordata e si imposta anche in **Impostazioni › Generale**.

---

Indietro: [Markdown di base](markdown-base.md) · Avanti: [Esportazione in PDF](esportazione-pdf.md)
