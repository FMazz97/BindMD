# Primi passi

[← Torna al README](../../README-it.md) · [English](../en/getting-started.md)

Questa pagina descrive la finestra principale, la differenza tra file singolo e progetto e come arrivare al primo PDF.

## Aprire qualcosa

All'avvio BindMD mostra la schermata iniziale con gli ultimi 10 file e cartelle aperti. Un file o una cartella si aprono in diversi modi:

- **Apri file** (Ctrl+O): un file `.md` o `.txt`;
- **Apri cartella** (Ctrl+Shift+O): una cartella con file Markdown;
- trascinando file o cartelle sulla finestra;
- da Windows: doppio clic (se BindMD è l'app predefinita), **Apri con › BindMD** o la voce del tasto destro **Apri con BindMD**;
- da terminale: `bindmd <cartella o file>`.

Ciò che si apre viene **aggiunto** a quanto è già aperto: più progetti e file possono restare aperti insieme, ciascuno con la sua sezione nella barra laterale. Riaprire la stessa cosa la rilegge soltanto.

BindMD funziona come istanza unica: un file aperto da Windows mentre BindMD è già avviato arriva nella finestra già aperta.

## La finestra principale

```text
┌───────────────────────────────────────────────────────────────────────┐
│ Apri file · Apri cartella · Salva · Annulla · Rifai     Stampa… · ⚙   │  barra degli strumenti
├──────────────┬───────────────────────────────┬────────────────────────┤
│ Progetto     │ README.md × │ 01-intro.md ×   │                        │  schede
│ La mia guida ├───────────────────────────────┤                        │
│ 1.2.0 · 4 f. │ B I <> {} Aa ❝ ⊞ 🖼 • 1. ☐ …   │    Anteprima live      │  barra di formattazione
│──────────────│                               │                        │
│ ▾ capitoli   │        Editor                 │                        │
│   01-intro.md│                               │                        │
│   02-uso.md  │                               │                        │
├──────────────┴───────────────────────────────┴────────────────────────┤
│ Avvisi (2)   02-uso.md  14  Spazi dentro il codice    [Correggi] [Spegni]│  pannello avvisi
└───────────────────────────────────────────────────────────────────────┘
```

| Area | A cosa serve |
| --- | --- |
| Barra degli strumenti | Apertura, **Salva** (solo la scheda attiva, come Ctrl+S), **Annulla** / **Rifai**; a destra **Stampa…** (Ctrl+P) e **Impostazioni** (Ctrl+,) |
| Barra laterale | Per ogni progetto o file aperto: un riepilogo (tipo, titolo, versione, file nel PDF, provenienza delle impostazioni) e l'albero dei file |
| Schede | Una per ogni file aperto; un pallino segnala le modifiche non salvate |
| Barra di formattazione | Pulsanti che scrivono il Markdown (vedi [Editor e anteprima](editor.md)) |
| Editor | Il testo del file, con i colori del Markdown |
| Anteprima | Il documento come apparirà nel PDF, aggiornato mentre si scrive |
| Pannello avvisi | Link mancanti, problemi di configurazione, regole markdownlint facoltative (vedi [Avvisi e formattazione](avvisi.md)) |

Editor e anteprima sono separati da una barra che si può trascinare; trascinandola fino in fondo si nasconde uno dei due lati. Un doppio clic sulla barra li riporta a metà.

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

I `.txt` non vengono inclusi in automatico, ma si possono aggiungere per nome. Nell'albero i `.md` non inclusi nel PDF compaiono in corsivo grigio.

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
