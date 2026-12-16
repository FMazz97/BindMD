# Primi passi

[← Torna al README](../../README-it.md) · [English](../en/getting-started.md)

Questa pagina descrive la finestra principale, la differenza tra file singolo e progetto e come arrivare al primo PDF.

## Aprire o creare qualcosa

All'avvio BindMD mostra la schermata iniziale con **Apri file**, **Apri cartella**, **Nuovo file**, **Nuovo progetto** e gli ultimi 10 file e cartelle aperti.

- **Nuovo file** chiede nome e posizione (proposta: `Nuovo documento.md` in Documenti), crea il file con il titolo `# nome` e lo apre come file singolo.
- **Nuovo progetto** chiede nome e posizione di una cartella (proposta: `Nuovo progetto` in Documenti), la crea con un `README.md` che contiene `# nome` e la apre come progetto. Le impostazioni di stampa si aggiungono poi dal pannello Stampa.

Un file o una cartella esistenti si aprono in diversi modi:

- **Apri file** (Ctrl+O): un file `.md` o `.txt`; la freccina accanto al pulsante elenca i file recenti;
- **Apri cartella** (Ctrl+Shift+O): una cartella con file Markdown; la sua freccina elenca le cartelle recenti;
- trascinando file o cartelle sulla finestra;
- da Windows: doppio clic (se BindMD è l'app predefinita), **Apri con › BindMD** o la voce del tasto destro **Apri con BindMD**;
- da terminale: `bindmd <cartella o file>`.

Ciò che si apre viene **aggiunto** a quanto è già aperto: più progetti e file possono restare aperti insieme, ciascuno con la sua sezione nella barra laterale. Riaprire la stessa cosa la rilegge soltanto.

BindMD funziona come istanza unica: un file aperto da Windows mentre BindMD è già avviato arriva nella finestra già aperta.

## La finestra principale

![Finestra principale di BindMD, con le aree numerate](../images/main-window-it.svg)

| # | Area | A cosa serve |
| --- | --- | --- |
| 1 | Barra degli strumenti | **Apri file** e **Apri cartella**, ognuno con l'elenco dei recenti; **Salva** (scheda attiva, come Ctrl+S) con un menu per salvare un intero progetto o tutti i file aperti; **Annulla** / **Rifai** con l'elenco delle azioni; a destra **Stampa…** (Ctrl+P) e **Impostazioni** (Ctrl+,) |
| 2 | Barra laterale: riepilogo del progetto | Per ogni progetto o file aperto: tipo, titolo, versione, file nel PDF, provenienza delle impostazioni; con più sezioni aperte, una barretta blu segna quella del file attivo |
| 3 | Albero dei file | File e cartelle del progetto; una stampante barrata segna i documenti esclusi dal PDF |
| 4 | Schede | Una per ogni file aperto; un pallino segnala le modifiche non salvate |
| 5 | Barra di formattazione | Pulsanti che scrivono il Markdown (vedi [Editor e anteprima](editor.md)) |
| 6 | Editor | Il testo del file, con i colori del Markdown |
| 7 | Anteprima live | Il documento come apparirà nel PDF, aggiornato mentre si scrive |
| 8 | Pannello avvisi | Link mancanti, problemi di configurazione, regole markdownlint facoltative (vedi [Avvisi e formattazione](avvisi.md)) |

Editor e anteprima sono separati da una barra che si può trascinare; trascinandola fino in fondo si nasconde uno dei due lati, come con le frecce all'estrema sinistra della barra di formattazione e in alto a destra nell'anteprima. Un doppio clic sulla barra li riporta a metà.

## File singolo o progetto

BindMD lavora in due modi.

| | File singolo | Progetto |
| --- | --- | --- |
| Cos'è | Un file `.md` o `.txt` | Una cartella con uno o più file `.md`, anche in sottocartelle |
| Albero | Solo quel file | Tutta la cartella |
| PDF | Quel file | Tutti i `.md` della cartella, nell'ordine di stampa, in un unico documento |
| Impostazioni | Un blocco `<!--bindmd` in testa al file | `bindmd.yaml` nella cartella, oppure blocchi nei file |

Un file aperto da solo si apre come file singolo, con due eccezioni che aprono direttamente tutta la cartella come progetto:

- la cartella contiene `bindmd.yaml`;
- il file è un **file principale** (`README.md`, `LEGGIMI.md`, `index.md` o `indice.md`) e inizia con un blocco `<!--bindmd`.

Il pulsante **Apri la cartella come progetto**, in cima all'albero di un file singolo, passa al progetto in qualsiasi momento. Per il percorso inverso: clic destro su una scheda, **Apri come file singolo**.

### Quali file finiscono nel PDF di un progetto

Se l'ordine non è stato impostato a mano, BindMD prende:

1. per primo il file principale della radice (`README.md`, poi `LEGGIMI.md`, `index.md`, `indice.md`), poi gli altri `.md` della radice;
2. poi ogni sottocartella con la stessa regola: prima i file principali, poi i file, poi le sottocartelle;
3. in ordine naturale (`2-...` prima di `10-...`), senza distinzione tra maiuscole e minuscole;
4. escludendo le cartelle nascoste (come `.git`) e `node_modules`.

I `.txt` non vengono inclusi in automatico, ma si possono aggiungere per nome. Nell'albero i documenti esclusi dal PDF hanno una stampante barrata in fondo alla riga.

Ordine ed esclusioni si cambiano trascinando nel pannello Stampa (vedi [Esportazione in PDF](esportazione-pdf.md#file-e-ordine-di-stampa)).

## Il primo PDF

1. Aprire un file o una cartella.
2. Premere **Ctrl+P** (o fare clic su **Stampa…**). Lo stesso pannello si apre con un doppio clic sul riepilogo del progetto nella barra laterale.
3. Nella pagina **Documento**, controllare il titolo. Se è vuoto, BindMD usa il primo `# titolo` del file principale (o del file), altrimenti il nome della cartella.
4. Se serve, regolare copertina, indice, formato della pagina, intestazione e piè di pagina.
5. **Anteprima di stampa** mostra il PDF completo; **Genera PDF…** lo salva direttamente.
6. Scegliere dove salvarlo. Il nome proposto è `<Titolo>_<Versione>.pdf`.

Una finestra di avanzamento mostra le cinque fasi (conversione dei file, impaginazione, numeri di pagina dell'indice, stampa finale, intestazione e piè di pagina). Alla fine il PDF si apre nel lettore predefinito; si può disattivare nelle impostazioni.

Le impostazioni di stampa valgono anche se non vengono salvate. Per ritrovarle la volta successiva, fare clic su **Salva impostazioni** nel pannello: la prima volta BindMD chiede se scriverle in `bindmd.yaml` o in un blocco in testa al file principale (vedi [Configurazione](configurazione.md)).

## Chiudere

- **Ctrl+W** chiude la scheda attiva, il clic centrale chiude qualsiasi scheda.
- La **×** nel riepilogo del progetto (o **Ctrl+Q**) chiude il progetto del file attivo.
- Se ci sono modifiche non salvate, una finestra elenca i file raggruppati per progetto e cartella, ognuno con la sua casella: **Salva selezionati**, **Non salvare** o **Annulla**.

---

Indietro: [Installazione](installazione.md) · Avanti: [Markdown di base](markdown-base.md)
