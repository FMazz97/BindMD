# Avvisi e formattazione

[← Torna al README](../../README-it.md) · [English](../en/warnings.md)

BindMD controlla i documenti mentre vengono scritti e segnala ciò che nel PDF verrebbe male. La maggior parte degli avvisi si corregge con un clic.

## Tipi di avviso

| Fonte | Esempi | Attivo di serie |
| --- | --- | --- |
| Link e immagini | Link a un file inesistente, `#ancora` senza un titolo corrispondente, immagine mancante, link a un file del progetto che non va nel PDF (solo informazione) | Sì |
| Sezioni comprimibili | Riga vuota mancante dopo `<summary>` o dopo `</details>`, `<details>` mai chiuso | Sempre |
| Configurazione | Chiave sconosciuta, valore non valido, logo non trovato, blocco `<!--bindmd` non in testa al file, fonti non allineate, sovrapposizioni nel piè di pagina | Sempre |
| Conflitti | Segni di conflitto `<<<<<<<` `=======` `>>>>>>>` rimasti dopo l'unione con le modifiche di un altro programma | Sempre |
| markdownlint | Regole di stile del Markdown: righe vuote attorno a titoli ed elenchi, segni degli elenchi, spazi e così via | No |

Indirizzi web e di posta, codice e commenti non vengono controllati come link. I `.txt` non passano mai da markdownlint, perché un testo semplice non segue le sue regole.

Le sovrapposizioni nel piè di pagina sono **errori**: bloccano l'anteprima di stampa e il PDF finché non vengono corrette. Anche i conflitti compaiono in rosso: non bloccano, ma salvare il file o generare il PDF chiede conferma (vedi [Editor e anteprima](editor.md#file-modificati-da-altri-programmi)).

## Dove compaiono gli avvisi

- **Pannello avvisi** in fondo alla finestra, per il progetto del file attivo. Gli avvisi sono in ordine di stampa: prima quelli generali, poi file per file, riga per riga. Un clic su file e riga apre il file in quel punto.
- **Nell'editor**: una sottolineatura ondulata e un pallino a margine. Passando col mouse compare il messaggio con gli stessi pulsanti del pannello. Il file aperto viene controllato 600 ms dopo l'ultima modifica, anche prima del salvataggio.

## Correggi e Spegni

| Pulsante | Cosa fa |
| --- | --- |
| **Correggi** | Applica alla riga la correzione suggerita dall'avviso. Compare solo se esiste una correzione automatica |
| **Spegni** | Spegne la regola markdownlint **solo attorno a quel blocco** (paragrafo, elenco, tabella, sezione comprimibile), scrivendo una coppia di marcatori prima e dopo |

I due segni di uno stesso corsivo o grassetto (regole MD049, MD050) sono un solo avviso e si correggono insieme: `*testo*` diventa `_testo_` con un clic.

Una sezione comprimibile conta come un blocco solo, e lo stesso vale per un gruppo di citazioni o avvisi separati solo da righe vuote: i marcatori vanno prima del primo e dopo l'ultimo (utile per MD028, la regola sulle righe vuote tra citazioni).

**Spegni** non disattiva mai una regola per tutto il progetto. Se attorno al blocco ci sono già dei marcatori, la regola si aggiunge a quelli.

Esempio di ciò che scrive **Spegni** per la regola MD033:

```markdown
<!-- markdownlint-disable MD033 -->
<p align="center"><img src="logo.png" width="200"></p>
<!-- markdownlint-enable MD033 -->
```

## Correggi tutto

**Correggi tutto…**, accanto al numero degli avvisi, apre un riepilogo dei tipi di avviso correggibili trovati nei file, ognuno con il numero di avvisi e di file. Si scelgono i tipi e si fa clic su **Correggi**: vengono corretti in tutti i file.

- I file su disco vengono salvati; i file aperti con modifiche non salvate vengono cambiati solo nell'editor (Ctrl+Z annulla).
- Le correzioni che cambiano parole, link o codice (regole MD026, MD038, MD044, MD051, MD053) sono segnate **cambia il testo** e non sono selezionate di serie: conviene controllarle prima di sceglierle.

## Formattazione automatica

**Formatta** nella barra di formattazione, oppure **Alt+Shift+F**, riordina l'intero documento:

- righe vuote attorno a titoli, elenchi, blocchi di codice e tabelle, niente righe vuote doppie, una riga vuota in fondo;
- niente spazi a fine riga; uno spazio dopo `#` e dopo i segni degli elenchi;
- tabelle nella forma `| a | b |` / `| --- | --- |`;
- elenchi con `-`, corsivo con `_`, grassetto con `**`;
- marcatori che spengono gli avvisi riscritti nella forma scelta.

Non applica mai le correzioni che cambierebbero parole o link (MD026, MD044, MD051, MD053) e non tocca le tabulazioni nei blocchi di codice né le zone tra i marcatori degli avvisi. Vengono sostituite solo le righe che cambiano, quindi annulla e posizione del cursore restano com'erano.

## Marcatori che spengono gli avvisi

Queste forme vengono sempre riconosciute tutte:

```markdown
<!-- markdownlint-disable MD033 -->  …  <!-- markdownlint-enable MD033 -->
<!--START_no_lint MD033-->          …  <!--STOP_no_lint MD033-->
```

e, se impostati, i marcatori personalizzati del progetto (`lint.start` / `lint.stop`). Senza nomi di regole agiscono su tutte. I marcatori scritti dentro il codice sono testo, non marcatori. Essendo commenti HTML, non compaiono mai nel PDF.

Quale forma **scrivono** **Spegni** e la barra di formattazione è una scelta:

- in **Impostazioni › Controlli › Regole…**: **Commenti di markdownlint** (predefinita, letta anche da markdownlint in VS Code) o **Marcatori BindMD**;
- per progetto, nel pannello Stampa, pagina **Avvisi**: **Come nelle impostazioni dell'app** (predefinita), le due forme qui sopra, oppure **Marcatori del progetto**.

## Regole markdownlint

markdownlint è spento di serie: si accende in **Impostazioni › Controlli › Controlli del Markdown (markdownlint)**. **Regole…** elenca tutte le regole con la loro descrizione, per accenderle o spegnerle una per una; **Ripristina predefiniti** torna allo stato iniziale.

Spente di serie: MD013 (lunghezza della riga: le righe vanno a capo da sole), MD033 (HTML nel testo, necessario per immagini con misure e sezioni comprimibili) e MD051 (ancore dei link: le controlla BindMD stesso, anche tra file diversi).

### Regole del progetto

Le regole si possono impostare anche per un solo progetto: pannello Stampa, pagina **Avvisi**, oppure **Avvisi del progetto…** nell'intestazione del pannello avvisi. Una regola cambiata lì viene scritta in `lint.rules` e porta l'etichetta **progetto**.

Ordine di precedenza, dal più forte:

1. `lint.rules` nella configurazione di BindMD;
2. `.markdownlint.json` o `.markdownlint.yaml` nel progetto;
3. la pagina **Regole…** delle impostazioni dell'app;
4. i valori predefiniti di BindMD.

---

Indietro: [Configurazione](configurazione.md) · Avanti: [Impostazioni dell'app](impostazioni.md)
