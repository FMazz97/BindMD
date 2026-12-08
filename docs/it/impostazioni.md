# Impostazioni dell'app

[← Torna al README](../../README-it.md) · [English](../en/settings.md)

**Impostazioni** (icona dell'ingranaggio, oppure **Ctrl+,**) contiene le preferenze di BindMD stesso. Valgono per tutti i progetti e sono salvate in `%APPDATA%\BindMD\settings.json`, insieme all'elenco dei file recenti.

Le impostazioni che cambiano il PDF di un progetto (titolo, copertina, margini…) non stanno qui: appartengono al progetto e si impostano nel pannello Stampa (vedi [Esportazione in PDF](esportazione-pdf.md)).

## Generale

| Impostazione | Predefinito | Note |
| --- | --- | --- |
| Lingua | Di sistema | Italiano o inglese; con una lingua di sistema diversa da queste due, inglese. È anche la lingua predefinita dei nuovi PDF |
| Tema | Di sistema | Di sistema, Chiaro o Scuro, per tutta l'interfaccia e l'anteprima. Il PDF è sempre chiaro |
| Carattere dell'editor | 13 px | Da 10 a 24 px; anche con Ctrl+rotella nell'editor |

## Editor e anteprima

| Impostazione | Predefinito | Note |
| --- | --- | --- |
| Salvataggio automatico | Spento | Salva un secondo dopo l'ultima modifica |
| Scorrimento sincronizzato tra editor e anteprima | Acceso | |
| Colori del codice nell'anteprima | Acceso | Spento = codice in un solo colore nell'anteprima (il PDF segue `code.colors` del progetto) |

## Controlli

| Impostazione | Predefinito | Note |
| --- | --- | --- |
| Controlli del Markdown (markdownlint) | Spento | Con **Regole…**: forma dei marcatori e ogni regola accesa o spenta |
| Avvisi su link e immagini | Acceso | File, immagini e titoli mancanti |

Vedi [Avvisi e formattazione](avvisi.md).

## Albero dei file

| Impostazione | Predefinito | Note |
| --- | --- | --- |
| Mostra nell'albero i file non supportati | Spento | Compaiono in grigio e non si aprono |
| Apri nell'albero anche le cartelle senza file supportati | Spento | Le rende espandibili, sempre in grigio |

## PDF e sistema

| Impostazione | Predefinito | Note |
| --- | --- | --- |
| Apri il PDF dopo averlo generato | Acceso | Nel lettore PDF predefinito |
| Controlla gli aggiornamenti automaticamente | Acceso | Vedi [Installazione](installazione.md#aggiornamenti-automatici) |
| App predefinite di Windows › Apri… | | Apre la pagina di Windows dove scegliere BindMD per i file `.md` |

In fondo: la versione installata e **Guida**, un collegamento a questa documentazione su GitHub nella lingua dell'interfaccia.

## Impostazioni e nuove versioni

Gli aggiornamenti mantengono i valori già scelti. Quando una nuova versione aggiunge un'impostazione, questa parte dal suo valore predefinito.

Per ripartire da zero: chiudere BindMD e cancellare `%APPDATA%\BindMD\settings.json`.

---

Indietro: [Avvisi e formattazione](avvisi.md) · Avanti: [Scorciatoie da tastiera](scorciatoie.md)
