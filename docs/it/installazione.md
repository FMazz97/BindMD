# Installazione

[← Torna al README](../../README-it.md) · [English](../en/installation.md)

## Requisiti

- Windows 10 o 11 a 64 bit.
- Qualche centinaio di MB liberi su disco: l'installer pesa circa 170 MB e il solo Pandoc, una volta estratto, supera i 200 MB.
- Nient'altro: Pandoc, i font e il motore che produce il PDF sono nel pacchetto. Node.js e Git **non** servono.

Una versione per Linux è prevista; nel frattempo su Linux BindMD si può avviare dai sorgenti (vedi [Sviluppo](sviluppo.md)).

## Download

Il link diretto scarica sempre l'ultima versione: **[BindMD-Setup.exe](https://github.com/FMazz97/BindMD/releases/latest/download/BindMD-Setup.exe)**.

In alternativa:

1. Aprire la [pagina delle release](https://github.com/FMazz97/BindMD/releases).
2. Nell'ultima release, scorrere oltre le note fino agli allegati (**Assets**) e scaricare `BindMD-Setup.exe`. Gli altri file elencati lì servono agli aggiornamenti automatici e non vanno scaricati. La versione non è nel nome del file: si vede nella finestra dell'installer e nelle proprietà del file.

Gli altri due file della release (`.blockmap` e `latest.yml`) servono agli aggiornamenti automatici: per installare non servono.

## L'installer

L'installazione è per utente: avviene nel profilo dell'utente e non chiede mai i permessi di amministratore. I testi dell'installer seguono la lingua di Windows (italiano o inglese).

### Avviso SmartScreen

L'installer non ha ancora una firma digitale, quindi al primo avvio Windows può mostrare **"PC protetto da Windows"**. Per proseguire: **Ulteriori informazioni**, poi **Esegui comunque**. La firma è prevista in una release successiva.

### Cartella di installazione

Quella proposta va bene quasi sempre; si può cambiare nella seconda pagina.

### Opzioni di integrazione con Windows

Una pagina apposita propone quattro opzioni, divise in due gruppi.

| Opzione | Predefinita | Cosa fa |
| --- | --- | --- |
| Registra BindMD nel menu "Apri con" per i file Markdown (.md) | Sì | BindMD compare in **Apri con** per i file `.md` e `.markdown` |
| Registra BindMD nel menu "Apri con" per i file di testo (.txt) | No | Lo stesso per i `.txt`. Spenta di serie, così il Blocco note resta la scelta abituale |
| Aggiungi "Apri con BindMD" al menu contestuale di file (.md, .txt) e cartelle | Sì | Voce del tasto destro su file `.md`/`.txt`, sulle cartelle e sullo sfondo di una cartella. Su Windows 11 si trova sotto **Mostra altre opzioni** |
| Aggiungi BindMD al PATH (per l'uso da terminale) | Sì | Abilita il comando `bindmd` in ogni nuovo terminale (vedi [Riga di comando](riga-di-comando.md)) |

Reinstallando o aggiornando, la pagina ripropone le scelte fatte la volta precedente.

### BindMD già installato

Quando l'installer trova BindMD già installato, salta le domande su utenti e cartella e si apre con una pagina che dice cosa succederà:

| Versione installata | Pagina | Pulsante nella pagina delle opzioni |
| --- | --- | --- |
| Più vecchia dell'installer | **Aggiornamento** alla nuova versione | **Aggiorna** |
| La stessa | **Riparazione**: i file vengono installati di nuovo | **Ripara** |
| Più recente dell'installer | Avviso: la versione più recente viene sostituita con quella più vecchia; le opzioni aggiunte nelle versioni successive possono perdersi | **Installa comunque** |

In tutti i casi le impostazioni e le scelte di integrazione con Windows restano.

### BindMD come app predefinita per i `.md`

Windows non permette a un programma di impostarsi da solo come predefinito. Basta farlo una volta:

1. Clic destro su un qualsiasi file `.md`, **Apri con › Scegli un'altra app**.
2. Selezionare **BindMD** e scegliere **Sempre** (o **Usa sempre questa app**).

La stessa pagina di Windows si raggiunge da BindMD: **Impostazioni › PDF e sistema › App predefinite di Windows › Apri…**.

## Aggiornamenti automatici

Con **Controlla gli aggiornamenti automaticamente** attivo (impostazione predefinita), BindMD cerca una nuova release a ogni avvio e la scarica in background. A download finito, un messaggio propone:

- **Riavvia ora**: BindMD si chiude come al solito (chiedendo dei file non salvati), una piccola finestra dell'installer mostra l'avanzamento, senza domande, e a installazione finita BindMD si riapre;
- **Più tardi**: l'aggiornamento viene installato in silenzio alla chiusura di BindMD, che poi non si riapre da solo.

Le opzioni di integrazione con Windows scelte all'installazione restano valide dopo gli aggiornamenti.

Per aggiornare a mano basta scaricare e avviare il nuovo installer: riconosce la versione installata (vedi [BindMD già installato](#bindmd-già-installato)) e mantiene le impostazioni.

## Disinstallazione

Da Windows: **Impostazioni › App › App installate › BindMD › Disinstalla**. La prima pagina elenca cosa viene tolto: il programma, le voci di "Apri con", il menu del tasto destro e il comando `bindmd` dal PATH. Documenti e progetti non vengono mai toccati.

La casella **Elimina anche le preferenze di BindMD (impostazioni, file recenti, regole)**, non spuntata di serie, toglie anche `%APPDATA%\BindMD`. Senza spunta le preferenze restano, così una nuova installazione riparte con le stesse impostazioni.

## Dove BindMD tiene i suoi dati

| Cosa | Dove |
| --- | --- |
| Programma | La cartella scelta nell'installer |
| Impostazioni dell'app e file recenti | `%APPDATA%\BindMD\settings.json` |
| File temporanei dell'esportazione | Cartella temporanea di sistema, tolti automaticamente |
| Impostazioni del progetto | Solo dove richiesto: `bindmd.yaml` o un blocco dentro un file `.md` (vedi [Configurazione](configurazione.md)) |

---

Avanti: [Primi passi](primi-passi.md)
