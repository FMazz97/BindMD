# Risoluzione dei problemi

[← Torna al README](../../README-it.md) · [English](../en/troubleshooting.md)

## Installazione e avvio

**Windows mostra "PC protetto da Windows".**
L'installer non è ancora firmato. Fare clic su **Ulteriori informazioni**, poi su **Esegui comunque**.

**`bindmd` non viene riconosciuto nel terminale.**
Aprire un nuovo terminale: il PATH viene letto all'avvio del terminale. Se non basta, reinstallare con **Aggiungi BindMD al PATH** spuntato.

**BindMD non compare come app predefinita per i `.md`.**
Windows richiede di sceglierlo una volta a mano: clic destro su un file `.md` › **Apri con** › **BindMD** › **Sempre**. La pagina si raggiunge anche da **Impostazioni › PDF e sistema › App predefinite di Windows**.

**Nel menu del tasto destro manca "Apri con BindMD".**
Su Windows 11 si trova sotto **Mostra altre opzioni** (oppure Shift+clic destro). Altrimenti reinstallare con l'opzione spuntata.

## PDF

**"Impossibile scrivere … il file è aperto in un altro programma".**
Il PDF con lo stesso nome è aperto in un lettore. Chiuderlo e generare di nuovo.

**I pulsanti di anteprima e PDF sono disattivati, con messaggi in rosso.**
Il piè di pagina ha una sovrapposizione (numero di pagina, immagine e un testo nella stessa posizione). Va corretta nella pagina **Intestazione e piè di pagina** del pannello Stampa.

**Un file manca dal PDF.**
Controllare la pagina **File e ordine di stampa**: potrebbe essere senza spunta, oppure escluso da un pattern in `exclude`. I `.txt` e i file nelle cartelle nascoste non sono inclusi di serie. Nell'albero, i file che non vanno nel PDF sono in corsivo grigio.

**Titolo, versione o autore non sono quelli attesi.**
Sotto ogni campo vuoto, il pannello Stampa indica da dove arriva il valore automatico (primo titolo, nome della cartella, tag Git…). Scrivendo un valore nel campo lo si sostituisce. La versione viene dall'ultimo tag Git **raggiungibile dal commit corrente**: un tag su un altro branch non viene visto.

**Il logo o l'immagine del piè di pagina non compaiono.**
Verificare che il file esista (se manca compare un avviso) e che il percorso sia relativo al file di configurazione. I file automatici devono stare in una cartella chiamata esattamente `bindmd` nella radice del progetto.

**Dentro una sezione comprimibile compaiono asterischi o simboli grezzi.**
Manca una riga vuota dopo `<summary>…</summary>` o dopo `</details>`. BindMD lo segnala; basta fare clic su **Correggi**.

**Un'immagine con misure o didascalia compare come codice su GitHub.**
GitHub accetta l'HTML scritto dalla finestra delle immagini, ma solo su righe proprie con una riga vuota prima e dopo: conviene lasciarlo scrivere alla finestra, oppure premere **Formatta**.

## Editor e anteprima

**"Anteprima non disponibile" o Pandoc non trovato.**
Nell'app installata non dovrebbe succedere: reinstallare. Dai sorgenti, eseguire `npm run fetch-resources`.

**Un'immagine si vede nell'editor ma non nell'anteprima.**
L'anteprima mostra solo i file dentro la cartella aperta. Usare la finestra delle immagini: propone di copiare l'immagine accanto al documento.

**Un file è cambiato sul disco mentre era aperto.**
**Carica dal disco** prende la versione sul disco, **Mantieni le mie modifiche** tiene il testo dell'editor (salvandolo si sovrascrive la versione sul disco).

**Troppi avvisi.**
markdownlint è facoltativo: si spegne in **Impostazioni › Controlli**, oppure si spengono singole regole con **Regole…**. Per eliminarne la maggior parte in un colpo solo ci sono **Formatta** (Alt+Shift+F) e **Correggi tutto…**.

## Impostazioni e dati

**Ripartire con le impostazioni pulite.**
Chiudere BindMD e cancellare `%APPDATA%\BindMD\settings.json`.

**Altro.**
Aprire una segnalazione su [GitHub](https://github.com/FMazz97/BindMD/issues), indicando la versione di BindMD (in fondo alla finestra Impostazioni), cosa è stato fatto e cosa è successo.

---

Indietro: [Riga di comando](riga-di-comando.md) · Avanti: [Sviluppo](sviluppo.md)
