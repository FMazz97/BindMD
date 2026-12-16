# Configurazione

[← Torna al README](../../README-it.md) · [English](../en/configuration.md)

Le impostazioni di stampa di un progetto (titolo, copertina, intestazione, formato della pagina…) sono salvate in YAML semplice, quindi viaggiano con i documenti e danno lo stesso PDF su qualsiasi computer. Le scrive in automatico il pannello Stampa; questa pagina serve a chi vuole leggerle o modificarle a mano.

Senza alcuna configurazione BindMD usa i valori predefiniti: una configurazione serve solo per cambiare qualcosa.

## Dove stanno le impostazioni

| Dove | Ideale per |
| --- | --- |
| `bindmd.yaml` nella radice del progetto | Progetti con più file e molte impostazioni. Formato standard, colorato e controllato dagli editor; i documenti restano intatti |
| Un blocco `<!--bindmd … -->` in testa a un file `.md` | Documenti singoli, e chi preferisce non avere file in più. Il blocco viaggia con il documento e non compare mai né in anteprima né nel PDF |

Entrambi usano esattamente le stesse chiavi, quindi il contenuto si copia dall'uno all'altro così com'è. Lo spostamento lo fa anche il pannello Stampa: **Sposta in bindmd.yaml** / **Sposta in README.md**.

### Il blocco in un file `.md`

```markdown
<!--bindmd
# Impostazioni di stampa BindMD (formato YAML): non compaiono in anteprima né in stampa. Il blocco termina alla riga di chiusura del commento.
title: Nota tecnica XYZ     # titolo in copertina, nell'intestazione e nel nome del PDF
cover: false                # copertina
toc: false                  # indice
-->

# Nota tecnica XYZ

Testo del documento…
```

Regole:

- `<!--bindmd` deve essere la **prima riga non vuota** del file, altrimenti il blocco viene ignorato (e un avviso lo segnala);
- la chiusura `-->` deve stare da sola sulla sua riga;
- i valori non possono contenere `-->`, che chiuderebbe il commento in anticipo.

Su GitHub il blocco è invisibile, perché è un commento HTML.

### Quando le fonti sono più di una

In un progetto le impostazioni possono arrivare da più posti. Dalla fonte più forte:

1. `bindmd.yaml` nella radice;
2. il blocco del file principale: il primo che ha un blocco tra `README.md`, `LEGGIMI.md`, `index.md`, `indice.md`;
3. i blocchi degli altri file, nell'ordine di stampa;
4. i valori predefiniti.

Ogni impostazione viene presa dalla fonte più forte che la contiene; le mappe come `header` si uniscono chiave per chiave. Un valore scritto vuoto (`logo: ""`) conta come presente, una chiave senza valore (`logo:`) no.

Quando le fonti non coincidono, il pannello avvisi lo segnala e propone **Allinea**: il risultato dell'unione viene scritto in tutte, cambiando solo i valori diversi e lasciando com'erano commenti, virgolette e ordine delle chiavi.

Un file aperto come file singolo usa solo il proprio blocco. Una configurazione indicata da riga di comando con `--config` sostituisce tutte le fonti e non viene mai scritta.

## Modifiche a mano

Quando BindMD scrive una configurazione, ogni chiave riceve un commento nella lingua del documento (`lang`, oppure la lingua dell'app se è vuota); i commenti che BindMD aveva scritto nell'altra lingua vengono tradotti, quelli scritti a mano restano come sono. Chiavi sconosciute e valori non validi non bloccano mai il PDF: diventano avvisi e al loro posto si usa il valore predefinito.

`bindmd.yaml` si apre nell'editor di BindMD con i colori YAML; le modifiche vengono lette appena il file viene salvato.

## Riferimento

Tutte le chiavi sono facoltative. Sono indicati i valori predefiniti.

### Documento

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `title` | `""` | Titolo. Vuoto = primo `# titolo` del file principale (o del file), altrimenti il nome della cartella |
| `subtitle` | `""` | Sottotitolo in copertina; vuoto = non mostrato |
| `author` | `""` | Autore in copertina; più autori separati da `;`. Vuoto = dall'ultimo tag Git (se `authorFromGit`), altrimenti non mostrato |
| `authorFromGit` | `true` | Usa l'autore dell'ultimo tag Git quando `author` è vuoto |
| `authorFromGitAll` | `false` | Con `authorFromGit`: tutti gli autori dei commit da quel tag indietro, in ordine alfabetico, separati da `;` |
| `version` | `""` | Versione. Vuoto = ultimo tag Git (se `versionFromGit`) |
| `versionFromGit` | `true` | Usa l'ultimo tag Git quando `version` è vuota |
| `date` | `""` | Data del documento, testo libero scritto così com'è (`2026-12-15`, `Dicembre 2026`). Vuota = automatica (`dateAuto`) |
| `dateAuto` | `true` | Con `date` vuota: oggi, oppure con `dateFromTag` il giorno dell'ultimo tag Git, come `AAAA-MM-GG`. `false` = nessuna data |
| `dateFromTag` | `false` | Con `dateAuto`: il giorno dell'ultimo tag Git (oggi senza tag) invece di oggi |
| `showDate` | `true` | Data in copertina (`{date}` in intestazione e piè di pagina funziona comunque) |
| `lang` | `""` | `it` o `en`: attributo `lang`, titoli predefiniti dell'indice e degli avvisi. Vuoto = lingua dell'app |
| `output` | `""` | Nome proposto per il PDF. Vuoto = `<Titolo>_<Versione>.pdf` |
| `outputDir` | `""` | Cartella del PDF, relativa alla radice. Vuoto = radice |
| `outputUnderscore` | `false` | `true` = spazi del nome del PDF sostituiti da `_` |

### Struttura

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `cover` | `true` | Copertina |
| `toc` | `true` | Indice |
| `tocTitle` | `""` | Titolo dell'indice. Vuoto = "Indice" / "Table of Contents" secondo `lang` |
| `tocDepth` | `3` | Livelli di titolo nell'indice (1–6) |
| `files` | `[]` | File inclusi, in ordine. Accetta `*` e `**`. Vuoto = ordine predefinito |
| `exclude` | `[]` | File o cartelle esclusi, pattern nello stile di `.gitignore` |
| `excludeZone.start` | `START_no_print_zone` | Marcatore che apre una zona esclusa dal PDF |
| `excludeZone.stop` | `STOP_no_print_zone` | Marcatore che la chiude |

### Pagina

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `page.size` | `A4` | `A3`, `A4`, `A5`, `Letter`, `Legal` |
| `page.orientation` | `portrait` | `portrait` (verticale) o `landscape` (orizzontale) |
| `page.margins.top` / `bottom` | `18mm` | Margini; unità `mm`, `cm`, `in`, `pt` |
| `page.margins.left` / `right` | `16mm` | |

### Intestazione e piè di pagina

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `header.left` | `"{title}"` | Testo a sinistra, dalla pagina 2 |
| `header.right` | `"{section}"` | Testo a destra, dalla pagina 2 |
| `header.logo` | `""` | Immagine al centro, su tutte le pagine. Vuoto = `bindmd/header.svg/.png/.jpg` se esiste |
| `footer.pageNumber` | `center` | `left`, `center`, `right`, `off` |
| `footer.pageFormat` | `"{page} / {pages}"` | Formato del numero di pagina |
| `footer.left` / `center` / `right` | `""` | Testi |
| `footer.image` | `""` | Immagine. Vuoto = `bindmd/footer.svg/.png/.jpg` se esiste |
| `footer.imagePosition` | `left` | `left`, `center`, `right` |

Segnaposto: `{title}`, `{subtitle}`, `{author}`, `{version}`, `{date}`, `{section}`, `{page}`, `{pages}` (vedi [Esportazione in PDF](esportazione-pdf.md#intestazione-e-piè-di-pagina)).

I percorsi delle immagini sono relativi al file che li contiene; sono accettati anche percorsi assoluti e di rete.

Numero di pagina, immagine e testi non possono condividere una posizione del piè di pagina: una sovrapposizione è un errore che blocca l'esportazione finché non viene corretta.

### Codice

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `code.colors` | `true` | `false` = tutto il codice in un solo colore scuro |

### Avvisi

| Chiave | Predefinito | Significato |
| --- | --- | --- |
| `lint.rules` | `{}` | Regole markdownlint accese o spente per questo progetto, stesso formato di `.markdownlint.json` (per esempio `MD013: false`) |
| `lint.markers` | `""` | Marcatori scritti da **Spegni**: `markdownlint`, `bindmd`, `custom`. Vuoto = impostazione dell'app |
| `lint.start` | `START_no_lint` | Marcatore di inizio personalizzato (usato con `custom`) |
| `lint.stop` | `STOP_no_lint` | Marcatore di fine personalizzato |

Vedi [Avvisi e formattazione](avvisi.md).

## Esempi

Una relazione con la carta intestata aziendale, senza copertina, numeri di pagina a destra:

```yaml
title: Relazione trimestrale
subtitle: III trimestre 2026
cover: false
header:
  left: "{title} · {version}"
  right: "{section}"
  logo: bindmd/logo.svg
footer:
  pageNumber: right
  pageFormat: "Pagina {page} di {pages}"
  left: "Uso interno"
```

Un manuale con i capitoli in un ordine stabilito e le bozze escluse:

```yaml
title: Manuale utente
tocDepth: 2
files:
  - README.md
  - capitoli/**/*.md
  - appendici/*.md
exclude:
  - bozze/
outputDir: pdf
```

## Nome del file PDF

I caratteri non ammessi da Windows o da altri file system (`\ / : * ? " < > |` e i caratteri di controllo) diventano `_`; più spazi di fila diventano uno (o `_` con `outputUnderscore`); punti e spazi all'inizio e alla fine vengono tolti; ai nomi riservati di Windows come `CON` o `NUL` viene messo un `_` davanti. Vale anche per un nome scritto in `output`, di cui si tiene solo il nome del file (`.pdf` aggiunto se manca).

Esempio: titolo `Guida: parte 1/2`, versione `1.0` → `Guida_parte 1_2_1.0.pdf`.

---

Indietro: [Esportazione in PDF](esportazione-pdf.md) · Avanti: [Avvisi e formattazione](avvisi.md)
