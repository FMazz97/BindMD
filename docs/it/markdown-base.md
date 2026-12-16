# Markdown di base

[← Torna al README](../../README-it.md) · [English](../en/markdown-basics.md)

Il Markdown è un modo di scrivere documenti formattati usando testo semplice: pochi simboli (`#`, `*`, `-`, `>`, …) indicano titoli, grassetti, elenchi e così via. Il file resta leggibile così com'è e si apre con qualsiasi programma; strumenti come BindMD, GitHub o VS Code lo mostrano formattato.

BindMD segue il **GitHub Flavored Markdown** (GFM), il dialetto più diffuso. Tutto quello che c'è in questa pagina si può scrivere anche con la barra di formattazione sopra l'editor: accanto a ogni elemento è indicato il pulsante. Scrivere a mano o premere i pulsanti dà lo stesso risultato.

## Paragrafi e a capo

Un paragrafo è un blocco di testo. Per iniziarne uno nuovo si lascia **una riga vuota**.

```markdown
Questo è il primo paragrafo.
Continua qui: un singolo a capo non inizia un nuovo paragrafo.

Questo è il secondo paragrafo.
```

Le righe lunghe non vanno spezzate a mano: editor, anteprima e PDF le mandano a capo da soli.

## Titoli

Le righe che iniziano con `#` sono titoli; il numero di `#` indica il livello (da 1 a 6). Dopo i `#` serve uno spazio.

```markdown
# Titolo del capitolo
## Sezione
### Sottosezione
```

I titoli sono l'ossatura del PDF: da loro nascono l'indice, i segnalibri del PDF e il nome del capitolo nell'intestazione. Un titolo di primo livello (`#`) inizia un capitolo su una pagina nuova.

## Grassetto, corsivo, codice

| Scritto | Risultato | Pulsante / scorciatoia |
| --- | --- | --- |
| `**grassetto**` | **grassetto** | **B**, Ctrl+B |
| `_corsivo_` | _corsivo_ | _I_, Ctrl+I |
| `**_entrambi_**` | **_entrambi_** | B e poi I |
| `` `codice` `` | `codice` | Codice |
| `~~barrato~~` | ~~barrato~~ | ~~S~~ |

Digitando `*` o `_` si ottiene la coppia con il cursore in mezzo (`*|*`), un secondo segno la trasforma in grassetto (`**|**`); `~` dà subito `~~|~~`. Con del testo selezionato, gli stessi segni racchiudono la selezione invece di sostituirla. I dettagli sono in [Editor e anteprima](editor.md#barra-di-formattazione).

## Elenchi

```markdown
- Voce puntata
- Altra voce
  - Sotto-voce (rientrata di due spazi, o con Tab)

1. Primo passo
2. Secondo passo
3. Terzo passo
```

Pulsanti: **Elenco puntato**, **Elenco numerato**. Agiscono sulle righe selezionate oppure, con il solo cursore su una voce, su tutto l'elenco, a ogni livello, e trasformano un tipo di elenco nell'altro (vedi [Editor e anteprima](editor.md#barra-di-formattazione)). **Tab** e **Shift+Tab** aumentano e riducono il rientro.

### Elenchi di attività

```markdown
- [ ] Da fare
- [x] Fatto
- [-] Fatto in parte

1. [ ] Anche le attività numerate
2. [x] Con le stesse caselle
```

Pulsante: **Elenco di attività**, con un menu per attività puntate o numerate. In anteprima le caselle sono cliccabili: il testo cambia da solo. Quando una voce ha delle sotto-voci, spuntarla spunta anche quelle; la voce superiore diventa `[x]` quando tutte le sotto-voci sono fatte, `[ ]` quando non lo è nessuna e `[-]` negli altri casi.

La stessa regola vale scrivendo nell'editor: aggiungendo, togliendo, spuntando o rientrando una voce (Invio, incolla, Tab, Shift+Tab) si aggiornano le voci sopra di lei, così una voce fatta che riceve una sotto-voce da fare diventa `[-]`. **Ctrl+Z** annulla la modifica e l'aggiornamento insieme. Invio in una voce di attività, puntata o numerata, inizia la voce successiva con una casella vuota; su una voce vuota esce dall'elenco.

> [!NOTE]
> `[-]` è un'estensione di BindMD: GitHub e gli altri visualizzatori la mostrano come testo.

## Link

```markdown
[BindMD su GitHub](https://github.com/FMazz97/BindMD)
[Capitolo sull'installazione](02-installazione.md)
[Una sezione di questo file](#elenchi)
[Una sezione di un altro file](02-installazione.md#requisiti)
```

Il testo tra parentesi quadre è quello che si vede, l'indirizzo tra parentesi tonde è dove porta. I link verso altri file del progetto e verso i loro titoli funzionano anche nel PDF, dove saltano alla pagina giusta.

L'indirizzo dopo `#` è il titolo in minuscolo, con gli spazi trasformati in `-` e la punteggiatura tolta: `## Uso quotidiano` diventa `#uso-quotidiano`. BindMD avvisa quando un link punta a un file o a un titolo che non esiste.

Nell'editor, **Ctrl+clic** su un link lo apre.

## Immagini

```markdown
![Descrizione dell'immagine](immagini/schema.png)
```

Il testo tra parentesi quadre è il **testo alternativo**: descrive l'immagine a chi non può vederla e compare se l'immagine manca. Il percorso è relativo al documento. Un percorso con spazi va tra `<` e `>`: `![Schema](<immagini/mio schema.png>)` (la finestra **Immagine…** lo scrive così).

Per dimensioni, allineamento e didascalia conviene il pulsante **Immagine…**: apre una finestra e scrive il codice giusto, HTML compreso quando serve. Vedi [Editor e anteprima](editor.md#immagini).

## Tabelle

```markdown
| Nome    | Ruolo        | Sede   |
| ------- | ------------ | :----: |
| Anna    | Grafica      | Milano |
| Marco   | Sviluppatore | Roma   |
```

La seconda riga separa i titoli dalle righe; i `:` indicano l'allineamento (`:---` a sinistra, `:---:` al centro, `---:` a destra). Non serve allineare le colonne a mano: ci pensa **Formatta** (Alt+Shift+F).

Il pulsante **Tabella** apre un menu: **Nuova tabella** inserisce una tabella pronta, le altre voci impostano l'allineamento della colonna del cursore. Anche la compilazione è facile: **Tab** passa alla cella successiva, **Invio** aggiunge una riga, uno spazio dopo l'ultima `|` dei titoli aggiunge una colonna. Vedi [Editor e anteprima](editor.md#tabelle).

## Citazioni e avvisi

Si scrivono così:

```markdown
> Una frase citata.

> [!NOTE]
> Un'informazione utile.

> [!TIP]
> Un suggerimento.

> [!IMPORTANT]
> Qualcosa da non perdere.

> [!WARNING]
> Serve attenzione.

> [!CAUTION]
> Rischio di danni o di perdita di dati.
```

Risultato:

<!-- markdownlint-disable MD028 -->

> Una frase citata.

> [!NOTE]
> Un'informazione utile.

> [!TIP]
> Un suggerimento.

> [!IMPORTANT]
> Qualcosa da non perdere.

> [!WARNING]
> Serve attenzione.

> [!CAUTION]
> Rischio di danni o di perdita di dati.

<!-- markdownlint-enable MD028 -->

Gli avvisi compaiono come riquadri colorati, in BindMD come su GitHub. Una riga vuota separa due citazioni o due avvisi consecutivi; senza, diventerebbero un unico blocco. In BindMD il titolo predefinito segue la lingua del documento (Nota, Suggerimento, Importante, Avvertenza, Attenzione), mentre GitHub lo mostra sempre in inglese.

Dopo il marcatore si può scrivere un titolo personalizzato, che sostituisce quello predefinito:

```markdown
> [!TIP] Scorciatoia
> Ctrl+P apre il pannello Stampa.
```

Il titolo personalizzato è un'estensione di BindMD: altri visualizzatori, GitHub compreso, potrebbero non mostrarlo come avviso.

Pulsante: **Citazione o avviso**. Con il cursore dentro un avviso esistente, scegliendo un altro tipo lo si cambia.

> [!NOTE]
> I commenti `markdownlint-disable MD028` / `markdownlint-enable MD028` attorno al risultato spengono l'avviso di markdownlint MD028, che segnala citazioni consecutive separate da una riga vuota. Nei propri documenti l'avviso compare solo con markdownlint acceso, e il pulsante **Spegni** scrive questi stessi commenti.

## Blocchi di codice

````markdown
```python
def saluta():
    print("Ciao")
```
````

Tre apici inversi aprono e chiudono il blocco; la parola dopo quelli di apertura è il linguaggio e decide i colori. Pandoc riconosce circa 200 linguaggi, e vengono capiti anche i nomi alternativi più comuni come `shell`, `ps1`, `jsonc`, `tsx` o `arduino`. Per testo semplice senza colori si usa `text`.

Pulsante: **Blocco di codice**, con il menu dei linguaggi. Con il cursore dentro un blocco esistente ne cambia il linguaggio.

> [!TIP]
> La tastiera italiana non ha il tasto dell'apice inverso: su Windows si ottiene tenendo premuto **Alt** e digitando **96** sul tastierino numerico (la tilde `~` con **Alt+126**). In BindMD basta una volta: un solo apice dà già la coppia, e una sola tilde dà `~~|~~` per il barrato. I suggerimenti dei pulsanti **Barrato** e **Codice** ricordano questi codici, e i pulsanti stessi evitano del tutto il problema: **Codice** inserisce la coppia di apici con il cursore in mezzo (o racchiude la selezione), **Blocco di codice** scrive l'intero blocco con il linguaggio scelto.

## Linea orizzontale

```markdown
---
```

Tre trattini su una riga da soli, con una riga vuota sopra.

## Sezioni comprimibili

```markdown
<details>
<summary>Fare clic per aprire</summary>

Contenuto nascosto, con **Markdown** all'interno.

</details>
```

In anteprima la sezione si apre e si chiude; nel PDF è sempre stampata aperta. Le righe vuote attorno al contenuto sono necessarie; BindMD avvisa quando mancano e le aggiunge con **Correggi**. Pulsante: **Sezione comprimibile**.

## Commenti e testo escluso dal PDF

```markdown
<!-- Un commento: visibile solo nell'editor -->

<!--START_no_print_zone-->
Note per gli autori: nel file, ma non nel PDF.
<!--STOP_no_print_zone-->
```

I commenti HTML non compaiono mai né in anteprima né nel PDF. Il testo tra i due marcatori qui sopra resta nel file ma non compare in anteprima e nel PDF; i nomi dei marcatori si possono cambiare nel pannello Stampa.

## Emoji e caratteri speciali

Le emoji si possono digitare o incollare direttamente (🙂 ✅ ⚠️) e vengono stampate a colori. Per mostrare un carattere che il Markdown interpreterebbe, basta metterci davanti una barra rovesciata: `\*non corsivo\*`.

## Le aggiunte di BindMD

BindMD aggiunge qualcosa al Markdown standard e al comportamento abituale di un editor. I file restano Markdown valido: gli altri visualizzatori mostrano queste aggiunte come testo semplice oppure le ignorano.

### Oltre il Markdown standard

| Aggiunta | Come si scrive | Note |
| --- | --- | --- |
| Titolo personalizzato negli avvisi | `> [!TIP] Scorciatoia` | Il titolo sostituisce "Suggerimento"; senza, il titolo predefinito segue la lingua del documento |
| Attività fatta in parte | `- [-] Voce` | Mostrata come casella con un trattino; altrove compare il testo `[-]` |
| Elenco di attività numerato | `1. [ ] Voce` | Mostrato con numero e casella in anteprima e nel PDF, come su GitHub |
| Attività ad albero | Sotto-voci sotto un'attività | Spuntando una voce si spuntano le sotto-voci; la voce superiore diventa `[x]`, `[ ]` o `[-]` in base a loro |
| Caselle cliccabili | Clic nell'anteprima | Il testo nell'editor cambia da solo |
| Zone escluse dal PDF | `<!--START_no_print_zone-->` … `<!--STOP_no_print_zone-->` | I nomi dei marcatori si cambiano per progetto |
| Immagine con misure, allineamento e didascalia | Pulsante **Immagine…** | Scritta in HTML compatibile anche con GitHub; la didascalia viene stampata sotto l'immagine |
| Sezioni comprimibili in stampa | `<details>` | Nel PDF sono sempre stampate aperte |
| Link tra file | `[testo](altro.md#titolo)` | Nel PDF portano alla pagina giusta |
| Nomi alternativi dei linguaggi | ` ```shell `, ` ```ps1 `, ` ```arduino ` … | Ricondotti al linguaggio che Pandoc conosce, per i colori |
| Impostazioni di stampa dentro un file | Blocco `<!--bindmd … -->` | Invisibile in anteprima, nel PDF e su GitHub (vedi [Configurazione](configurazione.md)) |

### Comodità di scrittura

| Cosa | Come funziona |
| --- | --- |
| Pulsanti **B**, _I_, ~~S~~, Codice (Ctrl+B, Ctrl+I) | Con una selezione la racchiudono. Senza selezione inseriscono la coppia (`****`, `__`, ` `` `) con il cursore in mezzo. Premuti di nuovo su un testo già formattato, tolgono la formattazione |
| Digitare `*` `_` `` ` `` `~` `[` `(` `{` `"` `'` `<` su una selezione | La racchiude invece di sostituirla; `*` due volte dà il grassetto, `[` e poi `(` preparano un link |
| Digitare `*` `_` `~` `(` `[` `{` `<` senza selezione | Scrive la coppia con il cursore in mezzo: `*\|*`, poi `**\|**` per il grassetto; `~` dà `~~\|~~`. Backspace in una coppia vuota la toglie |
| Digitare `"` `'` `` ` `` senza selezione | Scrive la coppia solo dopo uno spazio o la punteggiatura, mai subito dopo una lettera: l'apostrofo di "l'anno" resta da solo |
| Elenchi di attività mentre si scrive | Le voci superiori seguono le sotto-voci (`[x]`, `[ ]`, `[-]`); Invio continua le caselle, anche negli elenchi numerati |
| Pulsante Blocco di codice | Linguaggio scelto da un menu; usa `~~~` quando la selezione contiene già ` ``` `; dentro un blocco esistente ne cambia il linguaggio |
| Citazione o avviso | Dentro un avviso esistente ne cambia il tipo sul posto |
| Elenchi | I pulsanti convertono tutto l'elenco del cursore, a ogni livello, tra puntato, numerato e di attività (puntate o numerate), mantenendo le spunte; premuti di nuovo riportano a righe semplici |
| Allineamento delle tabelle | Menu **Tabella**: colonna del cursore senza allineamento, a sinistra, al centro o a destra |
| Aa (maiuscole/minuscole) | Rispetta gli apostrofi: "l'anno" diventa "L'anno", non "L'Anno" |
| Tabelle | Tab / Shift+Tab tra le celle, Invio per una nuova riga, spazio dopo l'ultima `\|` per una nuova colonna |
| Ctrl+clic | Apre i link: i file del progetto al titolo indicato, gli indirizzi web nel browser |
| Formatta (Alt+Shift+F) | Sistema in un colpo solo righe vuote, spazi, tabelle e segni degli elenchi |

## Per continuare

- [Editor e anteprima](editor.md): tutto quello che l'editor fa per aiutare.
- [Avvisi e formattazione](avvisi.md): come BindMD segnala gli errori e li corregge.
- [Guida di GitHub al Markdown](https://docs.github.com/it/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax), per approfondire la sintassi.

---

Indietro: [Primi passi](primi-passi.md) · Avanti: [Editor e anteprima](editor.md)
